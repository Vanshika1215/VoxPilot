"""Public Docker entry point. Local app.main stays on loopback."""
import asyncio
import os
import re
from pathlib import Path

import uvicorn
from starlette.staticfiles import StaticFiles
from starlette.exceptions import HTTPException
from starlette.responses import Response

from .browser import BrowserManager
from .config import BROWSER_HEADLESS, FRONTEND_ORIGIN, PORT
from .main import app


def validate_settings():
    if not re.fullmatch(r"https://[a-z0-9-]+(?:\.[a-z0-9-]+)+", FRONTEND_ORIGIN):
        raise RuntimeError("Set FRONTEND_ORIGIN to the exact public HTTPS origin")
    hashes = os.getenv("VOXPILOT_TOKEN_HASHES", "").split()
    if not hashes or not all(re.fullmatch("[0-9a-f]{64}", value) for value in hashes):
        raise RuntimeError("Invalid VOXPILOT_TOKEN_HASHES configuration")
    if not BROWSER_HEADLESS or os.getenv("WEB_CONCURRENCY", "1") != "1":
        raise RuntimeError("Require headless Chromium and one worker")
    if not 1024 <= PORT <= 65535:
        raise RuntimeError("Invalid service port")


async def check_browser():
    browser = BrowserManager()
    try:
        async with asyncio.timeout(40):
            await browser.start()
            await browser.page.title()
    except Exception:
        raise RuntimeError("Sandboxed Chromium startup failed. Check host permissions and dependencies.") from None
    finally:
        await browser.stop()


def site(directory):
    if not (directory / "index.html").is_file() or not (directory / "assets").is_dir():
        raise RuntimeError("Missing production UI")
    static = StaticFiles(directory=directory, html=True)

    async def serve(scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not (path == "/" or path.startswith("/assets/")):
            return await app(scope, receive, send)

        async def secure_send(message):
            if message["type"] == "http.response.start":
                message["headers"].extend([
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"no-referrer"),
                    (b"content-security-policy", b"script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'self' " + FRONTEND_ORIGIN.replace("http", "ws", 1).encode("ascii")),
                ])
            await send(message)

        try:
            await static(scope, receive, secure_send)
        except HTTPException as exc:
            await Response(status_code=exc.status_code)(scope, receive, secure_send)

    return serve


if __name__ == "__main__":
    validate_settings()
    application = site(Path(__file__).resolve().parents[1] / "public")
    asyncio.run(check_browser())
    uvicorn.run(application, host="0.0.0.0", port=PORT, workers=1, ws_max_size=1024,
                access_log=False, proxy_headers=False, timeout_keep_alive=5)
