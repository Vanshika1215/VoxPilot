# VoxPilot on Render

## Hosting prerequisite

**Confirm sandbox support before using Render for browser automation.** [Playwright's Docker guidance](https://playwright.dev/python/docs/docker) describes the non-root user and Linux namespace permissions needed for Chromium sandboxing. The [Render Docker guide](https://render.com/docs/docker) and [Blueprint reference](https://render.com/docs/blueprint-spec) do not document a way to supply a custom seccomp profile. Confirm user namespace support and independent outbound network restrictions with Render. If the runtime blocks sandboxed Chromium or cannot enforce the required network isolation, use a host that provides them. Keep sandboxing enabled.

The image runs as UID 10001. Before listening, the service validates settings, launches the same sandboxed browser manager used for commands, checks a blank page and closes it. A failed probe stops startup. A successful launch alone cannot establish kernel isolation or firewall coverage.

## Dashboard settings

Use one **Web Service** for the React UI, FastAPI and WebSocket. The repository root contains [render.yaml](render.yaml) for a Blueprint or use the equivalent settings below. Creating a service or applying a Blueprint can start an initial deployment even with automatic deploys off.

| Setting | Value |
| --- | --- |
| Source | Git repository and reviewed branch containing the secured source |
| Name | voxpilot-secured, or an available unique name |
| Region | Choose an available region appropriate for users and data policy |
| Runtime | Docker |
| Root Directory | Leave blank for repository root |
| Dockerfile Path | ./Dockerfile |
| Docker Build Context Directory | . |
| Build Command | Leave blank. Docker executes the image build |
| Pre-Deploy Command | Leave blank |
| Docker Command | Leave blank to use python -m app.render |
| Health Check Path | /health |
| Instance Type | Standard, a paid starting choice with unverified capacity |
| Instances | 1, manual scaling, autoscaling disabled |
| Auto-Deploy | Off |
| Persistent disk | None |

Render routes public HTTP and WebSocket traffic to [one service port](https://render.com/docs/web-services#port-binding). The Docker entry point binds 0.0.0.0 on PORT using one Uvicorn worker. Local python -m app.main remains on loopback. Keep single-instance operation because history, rates, approvals, sockets and browsers reside in memory. Restarts discard them. Forwarded IP headers are ignored to avoid trusting client-controlled values, so users behind a common proxy may share the IP limit.

## Environment

| Name | Setting |
| --- | --- |
| FRONTEND_ORIGIN | Required. Exact HTTPS origin shown by Render or your custom domain, e.g. https://voxpilot-secured.onrender.com only if assigned. No path, port or trailing slash. Use one canonical origin. |
| VOXPILOT_TOKEN_HASHES | Required private value. Space-separated lowercase SHA-256 digests generated below. |
| WEB_CONCURRENCY | 1 |
| BROWSER_HEADLESS | true |
| PORT | Leave Render's injected value in place, normally 10000 |
| GROQ_API_KEY | Optional secret for hosted planning, summaries and Whisper. Omit for offline fallback. |
| GROQ_MODEL | Optional, defaults to llama-3.3-70b-versatile |
| GROQ_STT_MODEL | Optional, defaults to whisper-large-v3 |
| VOXPILOT_HOSTS | Optional replacement list of exact approved public HTTPS hostnames separated by spaces. Omit to retain defaults. |
| BROWSER_SLOW_MO | Optional, defaults to 0 |
| MAX_STEPS | Optional, defaults to 20 |
| STEP_TIMEOUT_MS | Optional, defaults to 15000 |

Use the dashboard for the two Blueprint inputs marked sync false. Confirm the assigned hostname before signing in. If Render assigns a suffix, update FRONTEND_ORIGIN to match and restart. Keep secrets out of Git, command arguments, Vite variables and build logs. The Dockerfile declares no secret build arguments.

The image sets PLAYWRIGHT_BROWSERS_PATH internally. Leave VITE_API_BASE and VITE_BACKEND_URL unset on Render. The build sets an empty API base. The browser uses the page origin for /api and /health and the same host over [WSS](https://render.com/docs/websocket) for /ws. Authentication uses the first socket frame. No separate socket host setting is required.

## Personal access setup

From a private Windows desktop with Python 3.12 and Tk installed, run this command from the repository root.

```powershell
.\.venv\Scripts\python.exe backend/issue_token.py
```

The local window generates 32 random bytes per run. Reveal the masked fields privately, store the personal token in the user's password manager and put only its digest in VOXPILOT_TOKEN_HASHES. Repeat for each user. Preserve existing digests when adding users. The utility writes no files, makes no network calls and prints neither value. It masks again after 20 seconds and closes after three minutes. Avoid clipboard history and screen sharing. Clear any manually copied values. Tokens persist until removed from the server configuration and the process is restarted.

## Build and start

The [Dockerfile](Dockerfile) runs the following commands in separate clean stages. Frontend dependencies come from package-lock.json. Only the newly built /release output enters /srv/public. The build context excludes local environment files, dist, verification builds, tests and virtual environments.

```sh
# Node 22 stage in /ui
npm ci --no-audit --no-fund
VITE_API_BASE="" npm run build -- --outDir /release
# Python 3.12 stage in /srv
pip install --no-cache-dir -r requirements.txt
python -m playwright install --with-deps chromium
# Runtime as the unprivileged user
python -m app.render
```

For an image build on a Docker host, use `docker build -t voxpilot:local .` from the repository root. The image build needs package and browser downloads. See [README](README.md) for local verification without deployment.

## Verification and release checks

- The Windows run passed 33 pytest cases including the original 31, with one dependency deprecation warning. Vite production build and loopback Uvicorn/Chromium smoke passed, including static assets, API access denial, authenticated WebSocket and confirmation cancellation.
- Docker and Podman were unavailable locally. The image, Render schema acceptance, Linux sandbox, TLS routing, egress firewall, real providers and hosting capacity remain unverified. The Blueprint was parsed locally. No push or deployment occurred.
- Before enabling real use, confirm the assigned HTTPS origin, health response, anonymous API rejection, socket authentication, two-user isolation and network policy in the target environment. Keep sensitive request data out of logs. No broad Git staging is needed. Existing tracked frontend/dist changes are unrelated to the release image.
