# VoxPilot — Architecture & Phased Development Plan

> Status: Proposal (no application code yet). Derived from the product vision in the project brief.

## 1. Product summary

VoxPilot is a voice-first browser automation assistant supporting English, Hindi, and Hinglish. The core loop:

```
Mic → Speech-to-Text → Intent understanding (Groq LLM) → Action plan →
Playwright execution → Result → Text + Voice response
```

It is **not** a chatbot; its primary value is actually performing browser tasks with safety gates for sensitive actions.

## 2. Recommended tech stack

| Layer | Choice | Rationale |
|---|---|---|
| Backend | Python 3.11+ + FastAPI (async) | Already available; async fits Playwright + Groq streaming |
| LLM / STT | Groq (`groq` SDK) | `whisper-large-v3` for multilingual STT; `llama-3.3-70b` (or mixtral) for intent/planning |
| Browser automation | Playwright (async API) | Robust, headless/headed toggle, persistent context |
| Frontend | Vite + React + Tailwind (or plain HTML for MVP) | Modern assistant UI; Web Audio/MediaRecorder for mic capture |
| TTS | Browser `speechSynthesis` (primary) + optional server gTTS | Free, multilingual, no extra infra; gTTS as fallback |
| State/logs | In-memory + SQLite (later) | Conversation history, action logs, confirmations |
| Config | `.env` (GROQ_API_KEY, etc.) | Secrets never committed |

## 3. High-level architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Frontend (React)                                           │
│  Mic control · Live transcript · Assistant reply ·          │
│  Task panel · Conversation history · Confirm dialogs         │
└──────────────┬──────────────────────────────▲───────────────┘
               │ WS/HTTP (audio + commands)   │ events/logs
┌──────────────▼──────────────────────────────┴───────────────┐
│  FastAPI backend                                            │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐  │
│  │ STT svc  │→ │ Planner  │→ │ Executor │→ │ Responder  │  │
│  │ (Whisper)│  │ (Groq    │  │(Playwrt) │  │ (TTS text) │  │
│  │          │  │  LLM)    │  │ + safety │  │            │  │
│  └──────────┘  └──────────┘  └──────────┘  └────────────┘  │
│  Shared: Session state · Action log · Confirmation gate      │
└──────────────┬──────────────────────────────▲───────────────┘
               │
               ▼
        Playwright browser (headed by default for trust)
```

### 3.1 Key components

- **Audio capture (frontend):** MediaRecorder → webm/opus chunks → POST/WS to `/transcribe`.
- **STT service:** Groq Whisper; language hint `auto` (handles hi/en/Hinglish). Returns text + detected language.
- **Planner (Groq LLM):** System prompt defines an action schema (JSON). LLM returns `{intent, steps:[{action, args}], needs_confirmation, reply}`. Use tool/function calling or strict JSON mode.
- **Action schema (v1):**
  - `open_url(url)`, `new_tab(url)`, `search(query, engine)`, `click(selector)`, `type(selector, text)`,
  - `extract_text(scope)` → for summarization, `scroll(direction)`, `wait(ms)`, `go_back()`, `close_tab()`.
- **Executor (Playwright):** Sequential step runner with per-step logging, timeouts, retries, screenshot on failure. Honors `needs_confirmation` by pausing and emitting a confirm event.
- **Safety gate:** Sensitive actions (submit, purchase, send, delete, apply, login credential entry) require explicit user confirmation before execution; abort on deny.
- **Responder:** Summarizes outcome; frontend speaks via `speechSynthesis` (lang chosen from STT language).

### 3.2 Data flow (single command)

1. User presses mic → records → stops.
2. Frontend sends audio blob to `/api/transcribe` → text.
3. Text shown in live transcript; sent to `/api/plan`.
4. Planner returns plan + reply; frontend shows reply + task panel steps.
5. If `needs_confirmation`, show dialog; wait for user decision.
6. Executor runs steps, streaming status events over WebSocket.
7. Final summary returned; spoken via TTS; logged to history.

## 4. Safety & privacy

- Confirm before: purchases, form submits, sending messages, deleting, job applications, credential entry.
- Never auto-apply to jobs or send messages (per vision).
- Browser runs headed by default so user sees actions.
- No credentials stored in code; `.env` only.
- Audio/transcripts kept local/session-scoped; no third-party telemetry.

## 5. Phased development plan

### Phase 0 — Foundations (1–2 days)
- Create repo layout: `backend/`, `frontend/`, `docs/`.
- `.env.example`, requirements, README, gitignore.
- Verify Groq API key + Playwright install (`playwright install chromium`).
- Smoke test: Groq chat + Whisper transcription on a sample audio file.

### Phase 1 — Text-only assistant loop (2–3 days)
- FastAPI endpoints: `/chat` (text → Groq reply), `/transcribe` (audio → text).
- Planner returns structured JSON plan (no execution yet).
- Minimal frontend: text box + transcript + reply.
- **Exit criteria:** type/speak a command in EN/HI/Hinglish → get a sane plan JSON.

### Phase 2 — Browser control primitives (3–4 days)
- Playwright controller: open_url, new_tab, search, extract_text, scroll, wait, go_back.
- Step runner with logging + timeouts + error recovery.
- `/execute` endpoint runs a plan; streams step status.
- **Exit criteria:** plan from Phase 1 drives a real browser (e.g., "Google par Python internships search karo").

### Phase 3 — End-to-end voice pipeline (2–3 days)
- Frontend mic recording → transcribe → plan → execute → TTS reply.
- Animated mic/listening indicators; live transcript; task panel.
- **Exit criteria:** full voice command performs a browser task and speaks result.

### Phase 4 — Safety & confirmation (1–2 days)
- Sensitive-action classifier + confirmation dialog.
- Abort/resume semantics; audit log of confirmations.
- **Exit criteria:** dangerous steps pause and require explicit approval.

### Phase 5 — UX polish & history (2–3 days)
- Conversation history persistence (SQLite).
- Multi-step task progress, cancel, retry.
- Webpage summarization feature ("Is website ka summary batao").
- Responsive layout, dark/light theme.

### Phase 6 — Hardening (2–3 days)
- Error recovery (selector fallbacks, retries, user-facing errors).
- Tests: unit (planner parsing), integration (executor against a local test page).
- Performance: streaming STT, partial results.
- Documentation + demo script.

### Phase 7 — Packaging (optional)
- Single-command dev startup, Docker, optional desktop wrapper.

## 6. Proposed repo layout

```
VoxPilot/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app
│   │   ├── config.py          # env/settings
│   │   ├── stt.py             # Groq Whisper
│   │   ├── planner.py         # Groq LLM → action plan
│   │   ├── executor.py        # Playwright step runner
│   │   ├── browser.py         # Playwright lifecycle
│   │   ├── safety.py          # sensitive-action gate
│   │   ├── models.py          # pydantic schemas
│   │   └── history.py         # SQLite persistence
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/        # MicButton, Transcript, TaskPanel, History, ConfirmDialog
│   │   ├── hooks/             # useMic, useWebSocket
│   │   └── api/
│   └── package.json
├── docs/
│   └── ARCHITECTURE.md
└── README.md
```

## 7. Open decisions (need your input)

1. Frontend stack: React+Vite (recommended) vs. plain HTML/JS for faster MVP?
2. Browser mode default: headed (visible, trust) vs. headless (faster)?
3. TTS: browser-only (recommended) vs. server-side gTTS for consistent voices?
4. Hosting target: local-only (recommended for v1) vs. cloud-deployable?
5. Should conversation history persist across sessions (SQLite) from Phase 5, or stay in-memory for v1?

## 8. Next step

On approval, start with **Phase 0 + Phase 1** only: scaffold repo, verify Groq/Playwright, build text loop with structured planning. No browser execution until Phase 2.