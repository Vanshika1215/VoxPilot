# VoxPilot

VoxPilot turns English, Hindi and Hinglish voice or text commands into Playwright browser actions. React shows the generated steps, live WebSocket updates, tabs, results and a per-user history. FastAPI supports Groq planning, Whisper transcription and summaries. Without a Groq key, use the multilingual fallback planner, extractive summaries and browser speech recognition where available.

## Local setup on Windows

Use Python 3.12 and Node.js with npm. From the repository root, run these commands in PowerShell. Keep an existing backend/.env and merge settings from the example manually.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m playwright install chromium
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
.\.venv\Scripts\python.exe backend/issue_token.py
```

Run the generator privately once per user. Give each user only their personal token over a secure channel. Store only the space-separated server digests in VOXPILOT_TOKEN_HASHES. Empty configuration denies access. Restart the server after adding or removing a digest. Set FRONTEND_ORIGIN to exactly http://localhost:5173 for local use. Check existing overrides before starting.

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m app.main
```

In another terminal from the repository root, run the frontend.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Visit http://localhost:5173 and enter the personal token. Vite proxies /api, /health and /ws to 127.0.0.1 on port 8000. Reloading drops the in-memory token. Close the automated browser and clear history separately before leaving a shared machine.

Try “Google kholo”, “YouTube par Java tutorials search karo” or “Is webpage ka summary batao”. Review the exact action arguments before confirming.

## API and data handling

- Send an Authorization header with Bearer followed by the personal token. GET /health supports anonymous liveness checks. Connect to /ws from the configured origin and send the token as the first text frame within five seconds.
- POST /api/command accepts text and optional language (auto, en, hi, hinglish). Sensitive commands return awaiting_confirmation. POST /api/plan previews a plan without execution.
- POST /api/execute takes only plan_id and a strict confirmed boolean. Use the ID from the returned plan and send true only after review. Each user has up to 20 pending plans with a two-minute lifetime. Execution consumes the plan.
- POST /api/transcribe takes multipart file and language. GET /api/tabs lists tabs. POST /api/tabs/switch and /api/tabs/close use zero-based indices. POST /api/browser/launch and /api/browser/close manage Chromium. GET and DELETE /api/history read and clear up to 50 records.
- Commands, microphone recordings and extracted page text may reach Groq when configured. Browser speech recognition may use a vendor service. Avoid entering secrets or confidential data. History includes commands and URLs until cleared, evicted or restarted.

## Configuration and deployment

For single-service Docker settings, see [Render deployment](RENDER_DEPLOYMENT.md). The loopback instructions below apply to a self-managed reverse proxy.

Use backend/.env.example as the settings reference. GROQ_API_KEY enables hosted features. GROQ_MODEL and GROQ_STT_MODEL select models. PORT, BROWSER_HEADLESS, BROWSER_SLOW_MO, MAX_STEPS and STEP_TIMEOUT_MS control runtime behavior. VOXPILOT_HOSTS replaces the built-in list in backend/app/network.py with space-separated exact hostnames. Include only trusted public HTTPS hosts and necessary assets. Sites using additional domains may load partially.

Build with npm ci and npm run build in frontend in a clean checkout. Serve the fresh dist output on HTTPS. Proxy /api, /health and /ws to one backend worker, preserving WebSocket upgrades and Origin. Set FRONTEND_ORIGIN to the exact public origin without a trailing slash. Use VITE_API_BASE only for an explicit trusted API origin. All VITE_ values are public. Keep backend/.env and the repository outside the static root.

Run the backend as an unprivileged user with Chromium sandbox support. Restrict outbound traffic independently at the network layer, blocking private networks, metadata services and unsupported protocols. Enforce upload, connection and rate limits at the reverse proxy and redact authorization headers, WebSocket data and bodies. Keep the backend bound to loopback behind the proxy. State is process-local. Restarting discards all sessions, plans and history.

## Offline verification

Run from the repository root after installing dependencies. Use the separate build directory to preserve existing dist artifacts.

```powershell
Set-Location frontend
npm run build -- --outDir .verify-build
Set-Location ../backend
..\.venv\Scripts\python.exe -m pytest -q
$env:PYTHONPATH=(Get-Location).Path
..\.venv\Scripts\python.exe tests/smoke_ui.py
```

See [Render deployment](RENDER_DEPLOYMENT.md) for verification scope and hosting limitations.

## Author

**Vanshika Verma** · B.Tech Computer Science & Engineering

[GitHub](https://github.com/Vanshika1215) · [LinkedIn](https://www.linkedin.com/in/vanshikaverma1251/)
