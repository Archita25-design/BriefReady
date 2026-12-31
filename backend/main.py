"""BriefReady FastAPI application (entry point: backend/main.py, app object: app)."""

from __future__ import annotations

import logging
import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import (
    MAX_CHARS,
    MAX_FOLLOWUP_CHARS,
    MIN_CHARS,
    get_allowed_origins,
    get_gemini_api_key,
    get_gemini_model,
    get_rate_limit_per_minute,
)
from evidence_gate import run_evidence_gate
from gemini_service import AIServiceError, extract_with_gemini
from input_guard import validate_request_text
from question_builder import build_questions
from sample_data import get_sample_response
from schemas import AnalyzeRequest, AnalyzeResponse, ScopeGuardRequest, ScopeGuardResponse
from scope_guard import compare_scope_with_gemini, verify_scope_findings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("briefready.api")

app = FastAPI(
    title="BriefReady API",
    version="0.1.0",
    description="Evidence-first project brief analyser for freelancers and small teams.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


# Simple in-memory sliding-window rate limiter per client IP.
class _SlidingWindowRateLimiter:
    def __init__(self, window_seconds: int = 60) -> None:
        self._window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, client_key: str, limit: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self._window
        with self._lock:
            dq = self._hits[client_key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(self._window - (now - dq[0])) + 1)
                return False, retry_after
            dq.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = _SlidingWindowRateLimiter(window_seconds=60)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.get("/health")
def health() -> dict[str, object]:
    api_key = get_gemini_api_key()
    return {
        "status": "ok",
        "model": get_gemini_model(),
        "ai_configured": bool(api_key and api_key != "your_gemini_api_key_here"),
        "limits": {
            "min_chars": MIN_CHARS,
            "max_chars": MAX_CHARS,
            "rate_limit_per_minute": get_rate_limit_per_minute(),
        },
    }


@app.get("/api/sample", response_model=AnalyzeResponse)
def sample_analysis() -> AnalyzeResponse:
    return get_sample_response()


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_request(payload: AnalyzeRequest, request: Request) -> AnalyzeResponse | JSONResponse:
    ip = _client_ip(request)
    limit = get_rate_limit_per_minute()
    allowed, retry_after = rate_limiter.check(ip, limit)
    if not allowed:
        logger.warning("rate_limit_exceeded limit=%d", limit)
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after)},
            content={
                "error_code": "rate_limited",
                "message": (
                    f"Too many requests. Please wait about {retry_after} seconds before trying again."
                ),
            },
        )

    validation_error = validate_request_text(payload.text)
    if validation_error is not None:
        logger.info("input_rejected code=%s length=%d", validation_error.code, len(payload.text or ""))
        return JSONResponse(
            status_code=400,
            content={
                "error_code": validation_error.code,
                "message": validation_error.message,
            },
        )

    cleaned_text = payload.text.strip()
    # Intentionally never log cleaned_text (user privacy).
    logger.info("analyze_started char_len=%d", len(cleaned_text))

    try:
        extraction, model_used = extract_with_gemini(cleaned_text)
    except AIServiceError as exc:
        logger.warning("analyze_ai_failed code=%s", exc.code)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error_code": exc.code,
                "message": exc.user_message,
                "can_use_sample": True,
            },
        )

    gated = run_evidence_gate(cleaned_text, extraction)
    questions = build_questions(gated["unclear"], gated["missing"])

    warnings: list[str] = []
    if gated["rejected_quotes"]:
        warnings.append(
            f"{len(gated['rejected_quotes'])} AI item(s) were rejected because their quotes were not found verbatim in your request."
        )

    return AnalyzeResponse(
        is_sample=False,
        label=None,
        model=model_used,
        original_text=cleaned_text,
        confirmed=gated["confirmed"],
        unclear=gated["unclear"],
        missing=gated["missing"],
        suggestions=gated["suggestions"],
        rejected_quotes=gated["rejected_quotes"],
        questions=questions,
        brief_fields=gated["brief_fields"],
        deliverables=gated["deliverables"],
        warnings=warnings,
    )


@app.post("/api/scope-guard", response_model=ScopeGuardResponse)
def scope_guard_check(payload: ScopeGuardRequest, request: Request) -> ScopeGuardResponse | JSONResponse:
    ip = _client_ip(request)
    limit = get_rate_limit_per_minute()
    allowed, retry_after = rate_limiter.check(ip, limit)
    if not allowed:
        logger.warning("rate_limit_exceeded endpoint=scope_guard limit=%d", limit)
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after)},
            content={
                "error_code": "rate_limited",
                "message": (
                    f"Too many requests. Please wait about {retry_after} seconds before trying again."
                ),
            },
        )

    validation_error = validate_request_text(
        payload.followup_text,
        max_chars=MAX_FOLLOWUP_CHARS,
        min_chars=MIN_CHARS,
    )
    if validation_error is not None:
        logger.info(
            "scope_input_rejected code=%s length=%d",
            validation_error.code,
            len(payload.followup_text or ""),
        )
        return JSONResponse(
            status_code=400,
            content={
                "error_code": validation_error.code,
                "message": validation_error.message,
            },
        )

    cleaned_followup = payload.followup_text.strip()
    # Intentionally never log cleaned_followup (user privacy).
    logger.info(
        "scope_guard_started char_len=%d agreed_count=%d",
        len(cleaned_followup),
        len(payload.agreed_items),
    )

    try:
        output, model_used = compare_scope_with_gemini(cleaned_followup, payload.agreed_items)
    except AIServiceError as exc:
        logger.warning("scope_guard_failed code=%s", exc.code)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error_code": exc.code,
                "message": exc.user_message,
                "can_use_sample": True,
            },
        )

    findings, rejected, warnings = verify_scope_findings(
        cleaned_followup, payload.agreed_items, output
    )

    return ScopeGuardResponse(
        followup_text=cleaned_followup,
        findings=findings,
        rejected=rejected,
        warnings=warnings,
        model=model_used,
    )
