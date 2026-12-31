"""API integration tests with Gemini mocked.

Covers: /health, /api/sample, happy path, bad input, timeout + retry once,
timeout recovery on retry, quota error + retry once, bad JSON + retry once,
and rate limiting. No real Gemini API key is required.
"""

from __future__ import annotations

import json
import pytest
from fastapi.testclient import TestClient

import gemini_service
import main as api_main
from sample_data import SAMPLE_REQUEST_TEXT

client = TestClient(api_main.app)


@pytest.fixture(autouse=True)
def reset_state(monkeypatch: pytest.MonkeyPatch):
    api_main.rate_limiter.reset()
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key-for-unit-tests")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "15")
    yield
    api_main.rate_limiter.reset()


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["model"] == "gemini-3.5-flash-lite"
    assert body["ai_configured"] is True


def test_sample_endpoint_labelled_sample_result():
    res = client.get("/api/sample")
    assert res.status_code == 200
    body = res.json()
    assert body["is_sample"] is True
    assert body["label"] == "Sample result"
    assert body["original_text"] == SAMPLE_REQUEST_TEXT
    assert len(body["confirmed"]) == 3
    assert len(body["unclear"]) == 2


def test_analyze_success_with_mocked_gemini_and_gate_enforcement(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "items": [
            {
                "category": "project_goal",
                "quote": "website for my bakery",
                "interpretation": "Bakery website",
                "owner": "Builder",
                "status_hint": "confirmed",
                "uncertainty_reason": "",
                "is_suggestion": False,
            },
            {
                "category": "design_style",
                "quote": "modern",
                "interpretation": "Modern style",
                "owner": "Client",
                "status_hint": "confirmed",  # Gate must downgrade to unclear
                "uncertainty_reason": "",
                "is_suggestion": False,
            },
            {
                "category": "payment",
                "quote": "accept Stripe and UPI",  # Invented quote -> must be rejected
                "interpretation": "Online payments",
                "owner": "Builder",
                "status_hint": "confirmed",
                "uncertainty_reason": "",
                "is_suggestion": False,
            },
        ],
        "suggestions": [
            {
                "category": "pages_structure",
                "title": "Add FAQ page",
                "detail": "Answer common pickup questions.",
                "why_suggested": "Saves client messages.",
                "owner": "Both",
            }
        ],
    }

    def fake_call(client_text: str, api_key: str, model: str, timeout_seconds: float) -> str:
        return json.dumps(payload)

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", fake_call)

    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 200
    body = res.json()
    assert body["is_sample"] is False
    assert [i["quote"] for i in body["confirmed"]] == ["website for my bakery"]
    assert [i["quote"] for i in body["unclear"]] == ["modern"]
    assert len(body["rejected_quotes"]) == 1
    assert body["rejected_quotes"][0]["quote"] == "accept Stripe and UPI"
    assert len(body["suggestions"]) == 1
    assert len(body["warnings"]) == 1


def test_analyze_rejects_bad_input_without_calling_gemini(monkeypatch: pytest.MonkeyPatch):
    called = False

    def fail_if_called(*args, **kwargs):
        nonlocal called
        called = True
        raise AssertionError("Gemini must not be called for invalid input")

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", fail_if_called)

    for bad_text, expected_code in [
        ("", "empty"),
        ("Too short", "too_short"),
        ("asdfghjkl qwertyuiop zxcvbnm asdfghjkl", "gibberish"),
        ("Necesito un sitio web moderno para mi panadería y clientes.", "non_english"),
        ("Need a bakery website with cakes. " * 200, "too_long"),
    ]:
        res = client.post("/api/analyze", json={"text": bad_text})
        assert res.status_code == 400
        assert res.json()["error_code"] == expected_code

    assert called is False


def test_analyze_retries_once_on_timeout_then_returns_error(monkeypatch: pytest.MonkeyPatch):
    attempts = {"count": 0}

    def always_timeout(*args, **kwargs):
        attempts["count"] += 1
        raise TimeoutError("timed out")

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", always_timeout)

    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 504
    body = res.json()
    assert body["error_code"] == "timeout"
    assert body["can_use_sample"] is True
    assert attempts["count"] == 2  # initial try + exactly 1 retry


def test_analyze_retries_once_on_timeout_and_succeeds(monkeypatch: pytest.MonkeyPatch):
    attempts = {"count": 0}

    def timeout_then_ok(*args, **kwargs):
        attempts["count"] += 1
        if attempts["count"] == 1:
            raise TimeoutError("temporary timeout")
        return json.dumps({
            "items": [
                {
                    "category": "project_goal",
                    "quote": "website for my bakery",
                    "interpretation": "Bakery website",
                    "owner": "Builder",
                    "status_hint": "confirmed",
                    "uncertainty_reason": "",
                    "is_suggestion": False,
                }
            ],
            "suggestions": [],
        })

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", timeout_then_ok)

    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 200
    assert attempts["count"] == 2
    assert len(res.json()["confirmed"]) == 1


def test_analyze_retries_once_on_quota_error(monkeypatch: pytest.MonkeyPatch):
    attempts = {"count": 0}

    def quota_error(*args, **kwargs):
        attempts["count"] += 1
        raise RuntimeError("429 RESOURCE_EXHAUSTED: quota exceeded")

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", quota_error)

    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 429
    body = res.json()
    assert body["error_code"] == "quota_exceeded"
    assert body["can_use_sample"] is True
    assert attempts["count"] == 2


def test_analyze_retries_once_on_bad_json(monkeypatch: pytest.MonkeyPatch):
    attempts = {"count": 0}

    def bad_json(*args, **kwargs):
        attempts["count"] += 1
        return "{not valid json at all"

    monkeypatch.setattr(gemini_service, "_call_gemini_raw", bad_json)

    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 502
    body = res.json()
    assert body["error_code"] == "invalid_response"
    assert body["can_use_sample"] is True
    assert attempts["count"] == 2


def test_analyze_rate_limit(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "2")
    monkeypatch.setattr(
        gemini_service,
        "_call_gemini_raw",
        lambda *args, **kwargs: json.dumps({"items": [], "suggestions": []}),
    )

    assert client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT}).status_code == 200
    assert client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT}).status_code == 200
    blocked = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert blocked.status_code == 429
    assert blocked.json()["error_code"] == "rate_limited"
    assert "Retry-After" in blocked.headers


def test_analyze_missing_api_key_returns_503_without_retry(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    res = client.post("/api/analyze", json={"text": SAMPLE_REQUEST_TEXT})
    assert res.status_code == 503
    assert res.json()["error_code"] == "missing_api_key"
    assert res.json()["can_use_sample"] is True
