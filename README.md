# VoxPilot — JARVIS-Inspired Voice Browser Assistant

VoxPilot is a full-stack AI voice-controlled browser automation assistant supporting **English, Hindi, and Hinglish** commands. It interprets natural speech or text commands, builds structured action plans, operates a real Chromium browser via Playwright, and speaks results back aloud.

## Features

- **Multilingual Voice & Text Commands**: English, Hindi, and Hinglish via Browser Web Speech API or Groq Whisper STT (`/api/transcribe`), plus typed command input.
- **AI Command Planning & Local Fallback**: Uses Groq LLM (`llama-3.3-70b-versatile`) when `GROQ_API_KEY` is configured in `backend/.env`, with a built-in multilingual fallback planner & extractive summarizer so core workflows still work offline/without a key.
- **Real Playwright Browser Automation**: Headed Chromium (configurable), multi-tab management, URL navigation, Google/YouTube/GitHub/LinkedIn searches with result extraction, clicking, typing, scrolling, and webpage summarization.
- **Safety Confirmation Gate**: Automatically pauses and prompts for user confirmation before sensitive or irreversible actions (sending emails/messages, submitting forms, applying for jobs, making purchases, deleting data, or entering credentials).
- **JARVIS Dark UI**: React + Vite + Tailwind CSS interface with reactive animated voice orb, live WebSocket step logs, browser context & tab switcher, confirmation modal, command history, and `speechSynthesis` voice output.

## Setup

1. **Backend Python dependencies** (already installed in `.venv` if present):
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   .\.venv\Scripts\playwright.exe install chromium
   ```

2. **Configure Groq API key** (for Groq LLM planning & Whisper STT):
   Edit `backend/.env` (copied from `backend/.env.example`) and set:
   ```env
   GROQ_API_KEY=your_actual_groq_api_key
   ```

3. **Frontend dependencies**:
   ```powershell
   npm --prefix frontend install
   ```

## Running VoxPilot

Open two terminals in the project root:

**Terminal 1 — Backend (FastAPI + Playwright):**
```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Frontend (Vite + React):**
```powershell
npm --prefix frontend run dev
```

Open `http://localhost:5173` in Chrome or Edge.

## Running Tests

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest tests/test_voxpilot.py -p no:cacheprovider -v
```
