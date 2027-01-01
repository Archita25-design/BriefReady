# BriefReady

**Evidence-first project briefs for freelancers and small web teams.**

Paste a client's informal project request and get an editable brief where every `Confirmed` item is backed by an exact verbatim quote verified in code. Vague, hedged, negated, or question wording stays `Unclear`, missing decisions come from a website-project checklist, and AI ideas never enter the brief without user approval.

> Built by **Team Nexora** (Archita Chidrawar, Pranay Zunzunwala, Aditya Chidrawar).

## Live Links
- **Frontend (Vercel):** https://brief-ready-gold.vercel.app
- **Backend API (Render):** https://briefready-2nxg.onrender.com
- **Health check:** https://briefready-2nxg.onrender.com/health

## Key Features

### Phase 1 — Understand, Clarify, Draft
1. **Paste box & privacy guard:** Live character limit (`5,000`), offline **Try sample** button (strictly paired with its own bakery sample text), AI-processing notice, and reminder to remove personal details before pasting.
2. **Evidence Gate:** Every `Confirmed` quote is verified verbatim in the request (character spans computed in code). Vague, hedged, negated, and question wording is forced to `Unclear`; invented quotes are rejected.
3. **Website-project checklist:** Missing decisions come strictly from `backend/checklist.json`, with owners assigned deterministically in code.
4. **Side-by-side quote highlighting:** Original request beside `Confirmed` / `Unclear` / `Missing` tabs (safe React JSX rendering, never `dangerouslySetInnerHTML`).
5. **Editable brief & deliverables:** Open fields show `To be confirmed`; user edits show `Entered by you`; AI suggestions are optional and added only by click.
6. **Prioritised client questions:** Ranked with **Why we ask**, **Not sure**, and **You decide** (including plain wording for hedged payment requests).
7. **Copy & export:** Copy brief, questions, full summary, or export `.txt`.

### Phase 2 — Decide, Protect, Sign Off
8. **Visual Choice Previews (4 decisions):** Ordering (`Enquiry form` vs. `Cart and checkout`), Payment (`Pay online` vs. `Pay on collection / delivery`), Website layout (`One scrolling page` vs. `Several pages`), and Updates after launch (`I edit it myself` vs. `Builder makes changes`), each with **Something else** and **Not sure**. Saved picks show **`Confirmed by client choice`** and keep `Client said:` and `Client choice:` on separate lines.
9. **Scope Guard:** Paste a later client message to classify **`Already agreed`**, **`New work`**, or **`Contradiction`** with verbatim evidence. Nothing changes without explicit approval; editable short labels replace explanations; questions stay `(to be confirmed)` by default and never overwrite confirmed preview choices; approved contradictions/choice switches replace in place and preserve earlier/later history with honest origin labels (`Updated from follow-up` vs. `Entered by you`).
10. **Will / Will Not List:** Built automatically from approved items only (excludes `"To be confirmed"` items and shows only the latest approved version of replaced items).
11. **Proof of Done Checklist:** Concrete sign-off checks with an explicit `Owner` for each approved inclusion (excludes `"To be confirmed"` and `"Will not include"` items).

## Architecture

```text
React + Vite + Tailwind CSS (frontend/)
   ├── RequestForm.jsx        (input, Try sample, char limit, AI notice, Start over)
   ├── EvidenceView.jsx       (side-by-side quote highlights, Confirmed/Unclear/Missing)
   ├── BriefEditor.jsx        (editable brief fields & deliverables with origin labels)
   ├── QuestionsPanel.jsx     (ranked questions, Why we ask, Not sure, You decide)
   ├── PreviewChoices.jsx     (4 visual choice previews: ordering, payment, layout, updates)
   ├── ScopeGuardPanel.jsx    (follow-up comparison, conflict warnings, approve flow)
   ├── WillList.jsx           (approved Will / Will Not boundary list)
   ├── ProofOfDonePanel.jsx   (sign-off checks with owners for approved inclusions)
   └── ExportBar.jsx          (copy buttons & .txt export)
        │  POST /api/analyze  |  POST /api/scope-guard  |  GET /health
        ▼
FastAPI + Pydantic (backend/main.py)
   ├── input_guard.py         (empty / short / too-long / gibberish / non-English)
   ├── gemini_service.py      (google-genai SDK, structured JSON, retry once)
   ├── evidence_gate.py       (verbatim spans, category owners, suggestion isolation)
   ├── vague_rules.py         (vague, hedged, negated, and question-wording rules)
   ├── question_builder.py    (prioritised questions + hedged payment wording)
   ├── scope_guard.py         (follow-up quote & agreed-ID checks, question detection)
   └── checklist.json         (website-project checklist & deterministic default owners)
        ▼
Browser localStorage (no database, no accounts)
```

## Privacy & Responsible Use
- Pasted requests and follow-up messages are sent to the **Google Gemini API (free tier)** via the FastAPI backend.
- **Remove names, phone numbers, email addresses, street addresses, and other personal details before pasting.**
- The backend **never logs pasted request or follow-up text**, restricts CORS to `FRONTEND_ORIGIN`, and applies per-IP rate limiting.
- Saved workspaces live only in browser `localStorage`; **Start over / delete all** wipes everything locally.

## Environment Variables

Copy `.env.example` values into `backend/.env` (never commit `.env` files):

| Variable | Where | Default | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Backend (`backend/.env` / Render) | _(required)_ | Google AI Studio API key |
| `GEMINI_MODEL` | Backend (`backend/.env` / Render) | `gemini-3.5-flash-lite` | Gemini model ID |
| `FRONTEND_ORIGIN` | Backend (`backend/.env` / Render) | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `RATE_LIMIT_PER_MINUTE` | Backend | `15` | Per-IP sliding-window API limit |
| `REQUEST_TIMEOUT_SECONDS` | Backend | `25` | Per-attempt Gemini request timeout |
| `VITE_API_URL` | Frontend (`frontend/.env` / Vercel) | `http://localhost:8000` | Base URL of the FastAPI server |

## Local Setup, Run & Test Commands

Python is pinned to **`3.11.9`** (`.python-version` and `backend/.python-version`).

### Backend

**Windows (PowerShell):**
```powershell
py -3.11 -m venv backend/venv
.\backend\venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
# Create backend/.env with your GEMINI_API_KEY (see .env.example)
cd backend
.\venv\Scripts\uvicorn.exe main:app --reload --port 8000
```

Run backend tests (no API key needed; Gemini is mocked):
```powershell
.\backend\venv\Scripts\pytest.exe backend/tests -v
```

**macOS / Linux:**
```bash
python3.11 -m venv backend/venv
./backend/venv/bin/python -m pip install -r backend/requirements-dev.txt
# Create backend/.env with your GEMINI_API_KEY (see .env.example)
cd backend
./venv/bin/uvicorn main:app --reload --port 8000
```

Run backend tests (no API key needed; Gemini is mocked):
```bash
./backend/venv/bin/pytest backend/tests -v
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

Run frontend helper/export tests and production build:
```powershell
cd frontend
node --test src/utils/*.test.mjs
npm run build
```

## AI Tools Used
- **Google Gemini API (`gemini-3.5-flash-lite`)** via the official `google-genai` Python SDK for structured extraction (`response_mime_type="application/json"` + Pydantic `response_schema`). Every quote, owner, classification reference, and wording rule is checked in deterministic code before display.
- **AI coding assistance** was used to scaffold and iterate on the repository under team review.

## Release Tags
- `phase1-live` — Phase 1 deployed and verified (backend, frontend, mobile)
- `final` — Complete Phase 1 + Phase 2 release verified live (`a890c7a`)
- `final-v2` — Data-driven exclusion tracking across Will / Will Not, Proof of Done, and export (`2364c21`)
- `final-v3` — 4 choice previews, all 3 root-cause fixes, and 24/24 test cases passed (`b47b850`)
