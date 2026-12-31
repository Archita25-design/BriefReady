# BriefReady

**Evidence-first project briefs for freelancers and small web teams.**

Paste a client's informal project request and get a structured brief where every `Confirmed` item is backed by an exact verbatim quote verified in code. Vague, hedged, negated, or question wording stays `Unclear`, missing decisions come from a website-project checklist, and AI ideas are never added automatically.

> Built by **Team Nexora** (Archita Chidrawar, Pranay Zunzunwala, Aditya Chidrawar).

## Live Links
- **Frontend (Vercel):** https://brief-ready-gold.vercel.app
- **Backend API (Render):** https://briefready-2nxg.onrender.com
- **Health check:** https://briefready-2nxg.onrender.com/health

## Architecture

```text
React + Vite + Tailwind (frontend/)
   │  POST /api/analyze  |  GET /health
   ▼
FastAPI + Pydantic (backend/main.py)
   ├── input_guard.py      (empty / short / too-long / gibberish / non-English checks)
   ├── gemini_service.py   (google-genai SDK, structured JSON, retry once, no text logging)
   ├── evidence_gate.py    (verbatim quote check, span indices, suggestion isolation)
   ├── vague_rules.py      (vague, hedged, negated, and question-wording rules)
   ├── checklist.json      (website-project checklist for missing items)
   └── question_builder.py (prioritised client questions with "Why we ask")
   ▼
Browser localStorage (no database, no accounts)
```

## Privacy & Responsible Use
- Text submitted for analysis is sent to the **Google Gemini API (free tier)** via the backend server.
- **Remove names, phone numbers, email addresses, street addresses, and any other personal details before pasting.**
- The backend **never logs pasted request text** and restricts CORS to `FRONTEND_ORIGIN`.
- Saved briefs remain only in your browser's `localStorage`. Use **Start over / delete all** to clear everything locally.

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

## Local Setup & Run Commands

Python is pinned to **`3.11.9`** (`.python-version` and `backend/.python-version`).

### 1. Backend
```powershell
py -3.11 -m venv backend/venv
.\backend\venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
# Create backend/.env with your GEMINI_API_KEY (see .env.example)
cd backend
.\venv\Scripts\uvicorn.exe main:app --reload --port 8000
```

Run tests (no API key needed):
```powershell
.\backend\venv\Scripts\pytest.exe backend/tests -v
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Build for production:
```powershell
cd frontend
npm run build
```

## AI Tools Used
- **Google Gemini API (`gemini-3.5-flash-lite`)** via the official `google-genai` Python SDK for structured extraction (`response_mime_type="application/json"` + Pydantic `response_schema`), strictly verified by deterministic Python code before anything is labelled `Confirmed`.
- **AI coding assistance** was used to scaffold and iterate on the repository under team review.
