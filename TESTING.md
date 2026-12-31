# Testing Results — BriefReady

This document records **only real tests and checks actually executed** in this repository or reported after live testing.

## 1. Automated Backend Suite (`pytest`)
- **Command:** `.\backend\venv\Scripts\pytest.exe backend/tests -q`
- **Python version:** `3.11.9`
- **API key required:** No (Gemini calls are mocked in `test_api.py` and `test_scope_guard.py`).
- **Final run result:** **`76 passed in 2.06s`** (includes trailing-period boundary, multi-digit/currency estimates, and removal-contradiction vs. inclusion regression tests).

### Coverage
- **Evidence Gate & wording rules (`backend/tests/test_evidence_gate.py`):**
  - Verbatim quote matching with character spans computed in code, multiple occurrences, case-insensitive fallback preserving original casing
  - Invented and paraphrased quotes rejected into `rejected_quotes`
  - AI suggestions strictly isolated from `confirmed`, `brief_fields`, and `deliverables`
  - Missing items derived from `backend/checklist.json`
  - Vague, hedged, negated, and question wording flagged `unclear`; clear statements stay `confirmed`
  - Immediate surrounding-context checks catching negation, hedge, and trailing `?` outside a short quote without letting unrelated vague adjectives poison clear core facts
  - Deterministic category owners overriding AI owners (`"clean"` → `Client`, `"soon"` → `Both`, matching brief/deliverables/suggestions)
  - Plain hedged payment question (`"Do you want online payment in the first version, later, or not at all?"`) only for hedged payment wording (not negated, pure-question, or missing payment)
  - Input guard rejecting empty, short, too-long (`> 5,000` chars), gibberish, and non-English input
- **Extraction API (`backend/tests/test_api.py`, Gemini mocked):**
  - `GET /health`, `GET /api/sample` (`"Sample result"`)
  - Happy path with gate enforcement, bad input returning `400` without calling Gemini
  - Timeout → retry once → `504`, timeout recovery on retry → `200`, quota error → retry once → `429`, bad JSON → retry once → `502`, missing key → `503` without retry, rate limit → `429` with `Retry-After`
- **Scope Guard API (`backend/tests/test_scope_guard.py`, Gemini mocked):**
  - `already_agreed`, `new_work`, and `contradiction` verified with verbatim `followup_spans`
  - Invented follow-up quotes rejected into `rejected`
  - Unverified `matched_agreed_id` downgraded safely with warning (`evidence_verified: false`)
  - `proposed_item` short label returned (with category fallback if empty), `is_question` detected deterministically in code, and `is_exclusion` detected from follow-up negation independent of label wording (tested with `"Remove cake ordering feature"`)
  - Bad input rejected with `400` without calling Gemini
  - Timeout / bad JSON retry once, and per-IP rate limiting respected

## 2. Automated Frontend Unit Tests (`node --test`)
- **Command:** `cd frontend; node --test src/utils/exportText.test.mjs src/utils/scopeGuardHelpers.test.mjs src/utils/willListHelpers.test.mjs src/utils/proofOfDoneHelpers.test.mjs`
- **Node version:** `v24.22.1`
- **Final run result:** **`23 pass, 0 fail`** (`260.92ms`) — includes Part A preview tests and removal-contradiction vs. `"Customers can cancel bookings"` inclusion test.

### Coverage
- **`exportText.test.mjs` (5):** Separate `Client said:` / `Client choice:` without `Evidence:` line; choice without earlier quote; contradiction `Client said earlier:` / `Client said later:` with `[Updated from follow-up]`; Will / Will Not list approved-only export; Proof of Done export with owners and exclusions.
- **`scopeGuardHelpers.test.mjs` (8):** Editing follow-up text unconditionally clears results/decisions; short proposed labels in sample; question kept `(to be confirmed)` by default; contradiction uses edited short label; empty `proposed_item` fallback; contradiction replaces matched deliverable in place with history and `scope_change` vs. `user` origin; unconfirmed question blocked from overwriting confirmed preview choice; confirmed replacement switches preview choice cleanly with history (never keeps both).
- **`willListHelpers.test.mjs` (5):** Excludes `origin: "open"` and `(to be confirmed)` text from both lists; replaced contradiction shows only latest approved version in `Will not include`; parenthetical notes do not misclassify positive `Will` items; contradiction labelled `"Remove cake ordering feature"` (no negation word in label) routes to `Will not include`, is excluded from Proof of Done, and exports properly using finding data / negated `later_quote` (including legacy fallback); non-negated replacement stays under `Will include`.
- **`proofOfDoneHelpers.test.mjs` (2):** Includes approved `Will` items with explicit owners and excludes `"To be confirmed"` and `"Will not include"` items; empty state when no approved inclusions exist.

## 3. Frontend Production Build
- **Command:** `cd frontend; npm run build`
- **Result:** `✓ 1594 modules transformed.`, **`✓ built in 4.32s`** (`dist/index.html` 0.82 kB, CSS 29.03 kB, JS 264.64 kB).
- **Dependency audit at install:** `found 0 vulnerabilities`.

## 4. Live API & Deployment Checks
- **Backend health check:** `GET https://briefready-2nxg.onrender.com/health` → **HTTP `200`**
- **Frontend URL:** `GET https://brief-ready-gold.vercel.app` → **HTTP `200`**
- **Live Gemini extraction smoke test (`gemini-3.5-flash-lite` on bakery sample):**
  - Confirmed 2 (`"Customers should be able to order cakes."`, `"I'll send photos."`)
  - Unclear 2 (`"modern"`, `"quickly"`)
  - Rejected 1 (`"Need a website for my bakery"` — Gemini skipped `"modern"`, caught and rejected by Evidence Gate)
  - Isolated 2 optional AI suggestions (`Online Checkout Integration`, `Terms of Service and Refund Policy`)
  - Prompt Rules 2–3 subsequently tightened to copy contiguous substrings only.
- **Live Scope Guard test (`POST https://briefready-2nxg.onrender.com/api/scope-guard`):**
  - Input: `"Please add a photo gallery too. Actually, customers should not order cakes on the website."` (against the 3 confirmed bakery items)
  - Result: **HTTP `200`**, `model: "gemini-3.5-flash-lite"`, `rejected: []`, `warnings: []`:
    - `sg-1` → `New work`, quote `"Please add a photo gallery too."` (`0..31`), `proposed_item: "Photo gallery"`, `owner: "Both"`, `is_question: false`, `evidence_verified: true`
    - `sg-2` → `Contradiction`, quote `"Actually, customers should not order cakes on the website."` (`32..90`), `proposed_item: "No cake ordering"`, `matched_agreed_id: "core_features"`, `owner: "Both"`, `is_question: false`, `evidence_verified: true`
- **Manual live browser checks (user-reported):**
  - Phase 1 verified live including mobile (salon request & bakery sample).
  - Phase 2 verified live step by step: Previews (`phase1-live` → `2b8c9dd`), Scope Guard fixes (`2161344`, `d8701eb`), Will / Will Not (`1b6c782`), choice-conflict protection (`2d92788`), and Proof of Done (`1c88fab`).

## 5. Structured Test Case Run (T01–T24, Post-Fix `81fc2b5`)
See [TESTCASES.md](TESTCASES.md) for the complete case-by-case table, mocked vs. live breakdown, resolved root causes, and manual browser checks.
- **Initial run (before fixes):** Live `8 Passed / 5 Failed`, Mocked `20 Passed / 2 Failed / 2 Blocked`, Combined `17 Passed / 5 Failed / 2 Blocked`.
- **Post-fix re-run (`81fc2b5`):**
  - **Live API run (T01–T10, T18–T20, 10s spacing):** All 13 returned HTTP `200` — **`13 Passed`**, **`0 Failed`**, **`0 Blocked`**.
  - **Mocked / deterministic checks (T01–T15, T17–T23):** **`22 Passed`**, **`0 Failed`**, **`0 Blocked`**.
  - **Manual live-site checks (checked by hand):** **`T16` PASS** (no XSS popup), **`T24` PASS** (Start over clears saved data).
  - **Combined totals (out of 24):** **`24 Passed`**, **`0 Failed`**, **`0 Blocked`**.

## 6. Secrets & Git History Check
- `git log --all --full-history --name-only` checked for any `.env` file → **none found**.
- `git ls-files` matching `.env` → only `.env.example` and `frontend/.env.example`.
- `git grep` & `git log --all -G` for API key patterns (`AIza...`, `ya29...`, `sk-...`) → **`CLEAN_TRACKED`** and **`CLEAN_HISTORY`**.
- `git check-ignore -v backend/.env` → `.gitignore:5:backend/.env`.
