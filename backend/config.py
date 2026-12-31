"""Backend configuration loaded from backend/.env via python-dotenv."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

MIN_CHARS = 15
MAX_CHARS = 5000
MAX_FOLLOWUP_CHARS = 2500
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def get_gemini_api_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def get_gemini_model() -> str:
    model = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip()
    return model or DEFAULT_GEMINI_MODEL


def get_allowed_origins() -> list[str]:
    raw = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").strip()
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return origins or ["http://localhost:5173"]


def get_rate_limit_per_minute() -> int:
    raw = os.getenv("RATE_LIMIT_PER_MINUTE", "15").strip()
    try:
        value = int(raw)
        return max(1, value)
    except ValueError:
        return 15


def get_request_timeout_seconds() -> float:
    raw = os.getenv("REQUEST_TIMEOUT_SECONDS", "25").strip()
    try:
        value = float(raw)
        return max(2.0, value)
    except ValueError:
        return 25.0
