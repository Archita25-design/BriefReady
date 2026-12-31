"""Unit and mocked API tests for Phase 2 Scope Guard.

No real Gemini API key is required.
"""

from __future__ import annotations

import json
import pytest
from fastapi.testclient import TestClient

import main as api_main
import scope_guard

client = TestClient(api_main.app)

AGREED_ITEMS = [
    {
        "id": "core_features",
        "label": "Core Features & Ordering",
        "category": "core_features",
        "text": "Allow customers to place cake orders on the website",
        "origin": "confirmed",
        "evidence_quote": "Customers should be able to order cakes",
        "owner": "Both",
    },
    {
        "id": "content_media",
        "label": "Content, Copy & Photos",
        "category": "content_media",
        "text": "Client will supply photos for the website",
        "origin": "confirmed",
        "evidence_quote": "I'll send photos",
        "owner": "Client",
    },
]

FOLLOWUP = "Customers order cakes, right? Can we also pay online? I won't send photos."


@pytest.fixture(autouse=True)
def reset_state(monkeypatch: pytest.MonkeyPatch):
    api_main.rate_limiter.reset()
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key-for-scope-guard")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "15")
    yield
    api_main.rate_limiter.reset()


def test_scope_guard_classifies_all_three_types_with_verified_evidence(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "findings": [
            {
                "classification": "already_agreed",
                "followup_quote": "Customers order cakes, right?",
                "matched_agreed_id": "core_features",
                "category": "core_features",
                "proposed_item": "Cake ordering",
                "summary": "Matches agreed cake ordering feature.",
            },
            {
                "classification": "new_work",
                "followup_quote": "Can we also pay online?",
                "matched_agreed_id": "",
                "category": "payment",
                "proposed_item": "Online payment",
                "summary": "Online payment was not agreed in the brief.",
            },
            {
                "classification": "contradiction",
                "followup_quote": "I won't send photos.",
                "matched_agreed_id": "content_media",
                "category": "content_media",
                "proposed_item": "Client will not send photos",
                "summary": "Reverses the earlier agreement to supply photos.",
            },
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))

    res = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["findings"]) == 3
    assert len(body["rejected"]) == 0

    by_cls = {f["classification"]: f for f in body["findings"]}
    assert by_cls["already_agreed"]["classification_label"] == "Already agreed"
    assert by_cls["already_agreed"]["matched_agreed_id"] == "core_features"
    assert by_cls["already_agreed"]["evidence_verified"] is True

    assert by_cls["new_work"]["classification_label"] == "New work"
    assert by_cls["new_work"]["owner"] == "Client"  # deterministic from checklist.json
    assert by_cls["new_work"]["proposed_item"] == "Online payment"
    assert by_cls["new_work"]["is_question"] is True

    assert by_cls["contradiction"]["classification_label"] == "Contradiction"
    assert by_cls["contradiction"]["matched_agreed_id"] == "content_media"
    assert by_cls["contradiction"]["matched_agreed_text"] == "Client will supply photos for the website"
    assert by_cls["contradiction"]["proposed_item"] == "Client will not send photos"
    assert by_cls["contradiction"]["is_question"] is False

    for f in body["findings"]:
        sp = f["followup_spans"][0]
        assert FOLLOWUP[sp["start"]:sp["end"]] == f["followup_quote"]


def test_scope_guard_rejects_invented_followup_quote(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "findings": [
            {
                "classification": "new_work",
                "followup_quote": "Please build an iOS app too",
                "matched_agreed_id": "",
                "category": "core_features",
                "summary": "Invented quote.",
            }
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))

    res = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["findings"]) == 0
    assert len(body["rejected"]) == 1
    assert "not found verbatim" in body["rejected"][0]["reason"]
    assert len(body["warnings"]) == 1


def test_scope_guard_downgrades_unverified_agreed_id(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "findings": [
            {
                "classification": "already_agreed",
                "followup_quote": "Can we also pay online?",
                "matched_agreed_id": "nonexistent_id",
                "category": "payment",
                "summary": "Claimed already agreed without real item.",
            }
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))

    res = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["findings"]) == 1
    finding = body["findings"][0]
    assert finding["classification"] == "new_work"
    assert finding["evidence_verified"] is False
    assert finding["matched_agreed_id"] is None
    assert len(body["warnings"]) >= 1


def test_scope_guard_rejects_bad_input_without_calling_gemini(monkeypatch: pytest.MonkeyPatch):
    def fail_if_called(*a, **kw):
        raise AssertionError("Gemini must not be called for invalid follow-up input")

    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", fail_if_called)

    for bad, code in [
        ("", "empty"),
        ("Yes okay", "too_short"),
        ("asdfghjkl qwertyuiop zxcvbnm asdfghjkl", "gibberish"),
        ("Necesito un sitio web moderno para mi panadería y clientes.", "non_english"),
        ("Need another feature added to the website. " * 100, "too_long"),
    ]:
        res = client.post(
            "/api/scope-guard",
            json={"followup_text": bad, "agreed_items": AGREED_ITEMS},
        )
        assert res.status_code == 400
        assert res.json()["error_code"] == code


def test_scope_guard_retries_once_on_timeout_and_quota(monkeypatch: pytest.MonkeyPatch):
    attempts = {"count": 0}

    def always_timeout(*a, **kw):
        attempts["count"] += 1
        raise TimeoutError("timed out")

    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", always_timeout)
    res_to = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res_to.status_code == 504
    assert attempts["count"] == 2

    attempts["count"] = 0

    def bad_json(*a, **kw):
        attempts["count"] += 1
        return "{broken"

    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", bad_json)
    res_json = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res_json.status_code == 502
    assert attempts["count"] == 2


def test_scope_guard_respects_rate_limit(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "1")
    monkeypatch.setattr(
        scope_guard,
        "_call_scope_gemini_raw",
        lambda *a, **kw: json.dumps({"findings": []}),
    )
    assert (
        client.post(
            "/api/scope-guard",
            json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
        ).status_code
        == 200
    )
    blocked = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert blocked.status_code == 429
    assert blocked.json()["error_code"] == "rate_limited"


def test_scope_guard_proposed_item_fallback_when_empty(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "findings": [
            {
                "classification": "new_work",
                "followup_quote": "Can we also pay online?",
                "matched_agreed_id": "",
                "category": "payment",
                "proposed_item": "",
                "summary": "Adds an online payment request not currently agreed in the brief.",
            }
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))
    res = client.post(
        "/api/scope-guard",
        json={"followup_text": FOLLOWUP, "agreed_items": AGREED_ITEMS},
    )
    assert res.status_code == 200
    f = res.json()["findings"][0]
    assert f["proposed_item"] == "Payments & Checkout"
    assert f["proposed_item"] != f["summary"]
    assert f["is_question"] is True
    assert f["is_exclusion"] is False


def test_scope_guard_marks_negated_contradiction_as_exclusion_regardless_of_label(
    monkeypatch: pytest.MonkeyPatch,
):
    followup = "Please add a photo gallery too. Actually, customers should not order cakes on the website."
    payload = {
        "findings": [
            {
                "classification": "new_work",
                "followup_quote": "Please add a photo gallery too.",
                "matched_agreed_id": "",
                "category": "pages_structure",
                "proposed_item": "Photo gallery",
                "summary": "Adds a photo gallery page.",
            },
            {
                "classification": "contradiction",
                "followup_quote": "Actually, customers should not order cakes on the website.",
                "matched_agreed_id": "core_features",
                "category": "core_features",
                "proposed_item": "Remove cake ordering feature",
                "summary": "Reverses cake ordering.",
            },
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))

    res = client.post(
        "/api/scope-guard",
        json={"followup_text": followup, "agreed_items": AGREED_ITEMS},
    )
    assert res.status_code == 200
    findings = {f["classification"]: f for f in res.json()["findings"]}
    assert findings["new_work"]["is_exclusion"] is False
    assert findings["contradiction"]["proposed_item"] == "Remove cake ordering feature"
    assert findings["contradiction"]["is_exclusion"] is True


def test_removal_verbs_are_exclusions_only_for_contradictions(monkeypatch: pytest.MonkeyPatch):
    payload = {
        "findings": [
            {
                "classification": "contradiction",
                "followup_quote": "Remove appointment booking.",
                "matched_agreed_id": "core_features",
                "category": "core_features",
                "proposed_item": "Remove appointment booking",
                "summary": "Removes agreed booking feature.",
            },
            {
                "classification": "new_work",
                "followup_quote": "Customers can cancel bookings.",
                "matched_agreed_id": "",
                "category": "core_features",
                "proposed_item": "Customers can cancel bookings",
                "summary": "Adds self-service booking cancellation.",
            },
        ]
    }
    monkeypatch.setattr(scope_guard, "_call_scope_gemini_raw", lambda *a, **kw: json.dumps(payload))

    res = client.post(
        "/api/scope-guard",
        json={
            "followup_text": "Remove appointment booking. Customers can cancel bookings.",
            "agreed_items": AGREED_ITEMS,
        },
    )
    assert res.status_code == 200
    by_quote = {f["followup_quote"]: f for f in res.json()["findings"]}
    assert by_quote["Remove appointment booking."]["is_exclusion"] is True
    assert by_quote["Customers can cancel bookings."]["is_exclusion"] is False
