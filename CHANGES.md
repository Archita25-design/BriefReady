# Changes from Proposal & Known Bugs

Tracks deliberate differences between [docs/proposal.pdf](docs/proposal.pdf) and the built product, plus known issues.

## Milestone Target
- **Phase 1 live deadline:** **6:00 PM IST on 1 January 2027.**
- **Contingency rule:** If Phase 1 is not live by the deadline checkpoint, Phase 2 is scoped strictly to previews and Scope Guard (and recorded here).

## Differences from Proposal

| Area | Proposal (`docs/proposal.pdf`) | Built Implementation | Reason |
| --- | --- | --- | --- |
| Choice previews | 4 decisions | **2 decisions** (ordering and payment) | Focused on the two highest-impact, clearest website decisions to finish reliably in 48 hours. |
| Version history, reply drafts, content tracker, readiness status | Listed across Agree & Protect stages | **Deferred to `ROADMAP.md`** | Smaller finished product beats a large half-built one. |
| Accounts & integrations | Not required for MVP | **Excluded** (`localStorage` only, Gemini API only) | Keeps privacy simple and avoids database/auth overhead. |
| Gemini model | "Gemini API" | **`gemini-3.5-flash-lite`** via `google-genai` SDK | `gemini-2.5-flash` was deprecated on 1 Dec 2026 (auto-routed to `gemini-3.5-flash-lite`); configurable via `GEMINI_MODEL`. |
| Cached sample fallback | Not specified in detail | Built into **both** `/api/sample` and frontend `src/data/sample.js` | Ensures the sample works even when the Render free-tier server is asleep or down, and strictly pairs it with its own sample text. |
| Personal-details notice | "anonymised text only on the free AI tier" | Prominent banner above the paste box telling users to remove names, phone numbers, and other personal details before pasting | Makes privacy expectations unmistakable before sending text to Gemini. |

## Known Bugs & Observations
1. **Live prompt quirk (mitigated, monitor on more samples):** On the first live Gemini call for the bakery sample, `gemini-3.5-flash-lite` returned `"Need a website for my bakery"` (dropping `"modern"` from the middle). The Evidence Gate correctly rejected it as non-verbatim. Prompt Rule 2–3 in `backend/gemini_service.py` was tightened afterwards; re-verify after deployment on additional real requests.
2. **In-memory rate limiter:** `backend/main.py` stores per-IP request timestamps in memory, which resets when Render restarts or scales a free-tier dyno. Acceptable for hackathon demo scale.
3. **Render free-tier cold start:** The first API request after idle periods can take ~30–60 seconds while Render wakes up. The UI displays `"Starting server, please wait…"` after 2.5 seconds and fires a lightweight `/health` wake-up ping on page load.
4. **English-only input guard:** Heuristic checks in `backend/input_guard.py` may occasionally misclassify very short technical jargon or mixed-language messages.
