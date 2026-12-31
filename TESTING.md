# Testing Results — BriefReady

This document records **only real test runs and observations** executed in this repository.

## 1. Automated Backend Suite (`pytest`)
- **Command:** `.\backend\venv\Scripts\pytest.exe backend/tests -v`
- **Python version:** `3.11.9`
- **API key required:** No (Gemini calls are mocked in `backend/tests/test_api.py`).
- **Latest result:** **`60 passed in 2.60s`** (includes regression tests for deterministic category owners and hedged payment question wording).

### Coverage Summary
- **Evidence Gate (`backend/tests/test_evidence_gate.py`):**
  - Exact quote verification with character span positions computed in code
  - Invented and paraphrased quotes rejected into `rejected_quotes` (never `confirmed`)
  - Case-insensitive fallback preserving the original text casing
  - Multiple occurrences computing all highlight spans
  - AI suggestions strictly isolated from `confirmed`, `brief_fields`, and `deliverables`
  - Missing items derived strictly from `backend/checklist.json`
  - Sample bakery request (`docs/samples.txt`) passing the gate with 3 confirmed and 2 unclear items
- **Wording rules:**
  - Vague (`modern`, `quickly`, `a clean and simple layout`, `affordable price`, `some pages and stuff`) → `unclear`
  - Hedged (`Maybe...`, `might`, `Not sure...`, `I think we would like...`, `depends`) → `unclear`
  - Negated (`don't want`, `won't`, `No`, `without`, `cannot`) → `unclear`
  - Question (`Can we...?`, `Should we...`, `Do you...?`, `What if...?`) → `unclear`
  - Clear statements (`website for my bakery`, `Customers should be able to order cakes`, `I'll send photos`, `Launch date is 15 January 2027`, `Four pages: Home, Menu, About, Contact`) → `confirmed`
  - Immediate surrounding-context checks catching negation, hedge, and trailing `?` outside a short extracted quote without letting unrelated vague adjectives poison clear core facts
- **Input validation (`input_guard.py`):**
  - Empty / whitespace, too short, too long (`> 5,000` chars)
  - Gibberish (keyboard mash, repeated chars, vowelless text, symbols/digits, nonsense words)
  - Non-English (Hindi/Devanagari, Spanish, French, German, Russian, Hinglish)
  - Valid English requests accepted
- **API integration with Gemini mocked (`backend/tests/test_api.py`):**
  - `GET /health`
  - `GET /api/sample` labelled `"Sample result"`
  - `POST /api/analyze` happy path with gate enforcement
  - Bad input rejected with HTTP `400` without calling Gemini
  - Timeout → retries once → HTTP `504` (`can_use_sample: true`)
  - Timeout once → succeeds on retry → HTTP `200`
  - Quota (`429 RESOURCE_EXHAUSTED`) → retries once → HTTP `429`
  - Bad JSON → retries once → HTTP `502`
  - Per-IP rate limit → HTTP `429` with `Retry-After` header
  - Missing `GEMINI_API_KEY` → HTTP `503` without retry

### Bug Found & Fixed During Testing
- Initially, `"Four pages: Home, Menu, About, Contact"` was flagged as unclear because `"about"` matched the approximate-estimate rule (`"about"`). Fixed in `backend/vague_rules.py` so `about` / `around` / `roughly` / `approx` only trigger when followed by a number, currency symbol, or quantity/time word.

## 2. Live Gemini API Smoke Test
- **Model:** `gemini-3.5-flash-lite` via `google-genai` SDK
- **Input:** Bakery sample from `docs/samples.txt` (`"Need a modern website for my bakery, quickly. Customers should be able to order cakes. I'll send photos."`)
- **Result:**
  - **Confirmed (2):**
    - `"Customers should be able to order cakes."` (spans `46..86`, `core_features`)
    - `"I'll send photos."` (spans `87..104`, `content_media`)
  - **Unclear (2):**
    - `"modern"` (spans `7..13`, `design_style` — vague wording + AI note)
    - `"quickly"` (spans `37..44`, `timeline_deadline` — vague timing + AI note)
  - **Rejected by Evidence Gate (1):**
    - `"Need a website for my bakery"` — rejected because Gemini skipped the word `"modern"` inside the sentence, so the quote was not verbatim. This demonstrated the Evidence Gate working as intended.
  - **Optional AI suggestions (2, isolated):**
    - `Online Checkout Integration` (`payment`)
    - `Terms of Service and Refund Policy` (`legal_policies`)
  - **Missing checklist categories (8):** `project_goal`, `pages_structure`, `payment`, `budget`, `target_audience`, `domain_hosting`, `maintenance_handover`, `legal_policies`
  - **Note:** Prompt Rule 2–3 in `backend/gemini_service.py` was tightened afterwards so Gemini copies contiguous substrings instead of deleting words from the middle of a phrase.

## 3. Frontend Production Build
- **Command:** `cd frontend; npm run build`
- **Node / npm:** `v24.22.1` / `11.19.1`
- **Result:** `✓ 1587 modules transformed.`, `✓ built in 4.16s` (`dist/index.html` 0.82 kB, CSS 25.93 kB, JS 200.64 kB).
- **npm audit (during install):** `found 0 vulnerabilities`.

## 4. Live Deployment Verification
- **Backend health check:** `GET https://briefready-2nxg.onrender.com/health`
  - **Status:** HTTP `200`
  - **Response:** `{"status":"ok","model":"gemini-3.5-flash-lite","ai_configured":true,"limits":{"min_chars":15,"max_chars":5000,"rate_limit_per_minute":15}}`
- **Frontend URL:** `GET https://brief-ready-gold.vercel.app`
  - **Status:** HTTP `200` (`821` bytes HTML response)
- **Manual live test (user-reported):** Phase 1 was tested end-to-end with a salon request, which surfaced two quality issues now fixed:
  1. Unclear `"clean"` and `"soon"` inherited AI-supplied owner `Builder`. Owners are now assigned deterministically in code from `backend/checklist.json` (`get_category_owner`) across `confirmed`, `unclear`, `brief_fields`, `deliverables`, and `suggestions`, so they always match.
  2. Hedged payment wording repeated the whole quote and AI interpretation in the client question. `backend/question_builder.py` now asks plainly: `"Do you want online payment in the first version, later, or not at all?"` only when the payment item is flagged for hedged wording.

## 5. Git Secret Check
- `git check-ignore -v backend/.env` returned `.gitignore:5:backend/.env`.
- `git status --short` confirmed `backend/.env` is not tracked or listed.
