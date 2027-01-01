# Changes from Proposal & Known Bugs

Tracks deliberate differences between [docs/proposal.pdf](docs/proposal.pdf) and the shipped product, bugs resolved during testing, and remaining known limitations.

## Milestones
- **Phase 1 target:** 6:00 PM IST on 1 January 2027 — **met early** and tagged `phase1-live` on 31 December 2026.
- **Release history:**
  - `phase1-live` (`b79d4aa`) — Phase 1 deployed and verified (backend, frontend, mobile).
  - `final` (`a890c7a`) — Phase 1 + Phase 2 features (initially 2 previews: ordering & payment) deployed and verified live.
  - `final-v2` (`2364c21`) — Data-driven exclusion tracking across Will / Will Not, Proof of Done, and `.txt` export.
  - `final-v3` (`b47b850`) — Expanded to 4 choice previews (ordering, payment, website layout, updates after launch), fixed 3 root causes, and reached **24/24** test cases passed.

## Differences from Proposal

| Area | Proposal (`docs/proposal.pdf`) | Built Implementation | Reason |
| --- | --- | --- | --- |
| Choice previews | 4 decisions | **4 decisions** (expanded from 2 → 4: ordering, payment, website layout, updates after launch) | Initially shipped 2 in Phase 2 (`final`), then added the remaining 2 reusing `PreviewChoices.jsx`. |
| Version history, reply drafts, content tracker, readiness status | Listed across Agree & Protect stages | **Deferred to `ROADMAP.md`** | A finished small product beats a large half-built one. |
| Accounts & integrations | Not required for MVP | **Excluded** (`localStorage` only, Gemini API only) | Keeps privacy simple and avoids database/auth overhead. |
| Gemini model | "Gemini API" | **`gemini-3.5-flash-lite`** via `google-genai` SDK | `gemini-2.5-flash` was deprecated on 1 Dec 2026 (auto-routed to `gemini-3.5-flash-lite`); configurable via `GEMINI_MODEL`. |
| Offline cached sample | Not specified in detail | Included in both `/api/sample` and frontend `src/data/sample.js` | Keeps the sample working when Render free tier is asleep/down, and strictly pairs it with its own bakery sample text. |
| Personal-details notice | "anonymised text only on the free AI tier" | Prominent banner above paste boxes telling users to remove names, phone numbers, and other personal details before pasting | Makes privacy expectations unmistakable before sending text to Gemini. |

## Bugs Found & Fixed During Development
1. **`"About"` page tripped estimate regex:** `"Four pages: Home, Menu, About, Contact"` initially flagged `"About"` as vague. Fixed in `backend/vague_rules.py` so approximate-estimate words trigger only before numbers/quantities/currency.
2. **Gemini dropped `"modern"` from the middle of a quote:** Caught and rejected by the Evidence Gate in the first live smoke test; tightened prompt Rules 2–3 in `backend/gemini_service.py` to copy contiguous substrings only.
3. **Unclear items showed AI-supplied owner `Builder`:** Found in live salon test. Fixed via `get_category_owner` in `backend/evidence_gate.py` so owners come strictly from `backend/checklist.json` and match brief fields.
4. **Hedged payment question repeated full quote & interpretation:** Simplified in `backend/question_builder.py` to `"Do you want online payment in the first version, later, or not at all?"` for hedged payment wording only.
5. **Preview choice displayed earlier quote as `Evidence:`:** Fixed in `App.jsx`, `BriefEditor.jsx`, and `exportText.js` to show `Client said:` and `Client choice:` on separate lines.
6. **Scope Guard follow-up box locked / stale results kept:** Removed `disabled={loading}`, added `AbortController`, and unconditionally cleared old results/decisions on edit.
7. **Scope Guard saved comparison explanation sentence & treated questions as confirmed:** Added `proposed_item` and deterministic `is_question`, editable pre-approval label input, and default `(to be confirmed)` checkbox for questions.
8. **Approved contradiction left old Confirmed deliverable beside new one:** Replaced the matched deliverable in place, kept `Client said earlier:` / `Client said later:` history, and used `Updated from follow-up` unless the user edited the text.
9. **Unticking `(to be confirmed)` on conflicting payment/ordering question kept both choices:** Added `findConflictingChoiceDeliverable` warning, blocked unconfirmed questions from overwriting confirmed choices, and replaced conflicting choices in place with `Earlier choice:` history (never keeping both).
10. **Contradiction labelled `"Remove cake ordering feature"` appeared under `Will include`:** Will / Will Not previously checked only regex negation in the editable label wording. Added deterministic `is_exclusion` on backend `ScopeGuardVerifiedFinding` (derived from `followup_quote` negation), stored `is_exclusion` on approved deliverables and brief fields in `applyScopeFindingApproval`, cleared `is_exclusion` on confirmed preview choices, and updated `willListHelpers.js` (`isExclusionItem`) to check `item.is_exclusion` and `isNegatedQuote(item.later_quote)` before falling back to label wording. This keeps Will / Will Not, Proof of Done, and `.txt` export aligned regardless of how the label is edited.
11. **Trailing period bleed in `backend/vague_rules.py` (T02, T05, T08):** When Gemini returned a full sentence ending in `.`, `_immediate_suffix` scanned into the next sentence and pulled `?` or `Maybe` back onto a clear statement. Fixed so `_immediate_suffix` returns `""` when the quote ends with sentence-ending punctuation; added `can you`/`could you` to inline question detection.
12. **Multi-digit & currency approximate estimates missed (T07):** `[$₹€£]?\d\b` matched only single digits (`around 5`), missing `around 15000`, and `_immediate_prefix` lacked approximate-estimate checks when Gemini extracted only the number. Fixed both in `backend/vague_rules.py` (covering multi-digit, commas, decimals, and `Rs`/`Rs.`/`INR`/`₹`/`$`/`€`/`£`).
13. **Removal contradictions (`"Remove appointment booking."`) placed in `Will include` (T20):** Treated `remove`, `drop`, `cancel`, and `delete` as exclusions **only** for `contradiction` findings in `backend/scope_guard.py`, `scopeGuardHelpers.js`, and `willListHelpers.js`, keeping positive statements like `"Customers can cancel bookings"` in `Will include`.

## Known Bugs & Remaining Limitations
1. **In-memory rate limiter:** `backend/main.py` stores per-IP timestamps in memory, so counts reset on Render restart/redeploy. Acceptable for hackathon demo scale.
2. **Render free-tier cold starts:** First API call after idle periods can take ~30–60 seconds while Render wakes up. The UI sends a lightweight `/health` ping on load and displays `"Starting server, please wait…"` after 2.5 seconds.
3. **English-only input guard:** Heuristic checks in `backend/input_guard.py` may occasionally misclassify very short technical jargon or code-mixed (e.g., Hinglish) requests.
4. **Rule-based Will / Will Not & Proof of Done templates:** `willListHelpers.js` and `proofOfDoneHelpers.js` use deterministic phrase/category matching; unusually phrased custom deliverables fall back to generic acceptance checks and should be reviewed by the freelancer before sharing.
5. **No automated browser E2E suite:** Backend logic/API and frontend helper/export logic are unit-tested (`pytest` and `node --test`), while full interactive UI flows were manually verified live.
6. **Single-project local storage:** Only one active brief workspace is persisted in `localStorage` per browser profile; exporting `.txt` is recommended before starting a new project.
7. **No undo after `Start over / delete all`:** Clearing is protected by an inline confirmation, but once confirmed, browser storage is wiped immediately.
8. **Minor quote granularity on short negations (observed in live T10):** On `"We won't need user accounts."`, Gemini occasionally extracts just `"won't"` as the `Unclear` quote rather than the whole clause; the item is still flagged `Unclear` (never mislabelled `Confirmed`), though quote highlighting covers only `"won't"`.
