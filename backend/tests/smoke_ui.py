"""Run after building frontend/.verify-build. Only loopback traffic is allowed."""
import hashlib
import os
from pathlib import Path
import secrets
import socket
import threading
import time

import uvicorn
from playwright.sync_api import sync_playwright


def main():
    token = secrets.token_hex(32)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{sock.getsockname()[1]}"
        os.environ.update(FRONTEND_ORIGIN=origin, GROQ_API_KEY="", BROWSER_HEADLESS="true",
                          VOXPILOT_TOKEN_HASHES=hashlib.sha256(token.encode()).hexdigest())
        from app.render import site, check_browser
        import asyncio
        asyncio.run(check_browser())
        build = Path(__file__).resolve().parents[2] / "frontend" / ".verify-build"
        local_site = site(build)
        server = uvicorn.Server(uvicorn.Config(local_site, ws_max_size=1024, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            with sync_playwright() as pw:
                browser = pw.chromium.launch(args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
                                                   "--disable-background-networking"])
                page = browser.new_page()
                page.set_default_timeout(8000)
                page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin+"/") else r.abort())
                assert page.goto(origin).status == 200
                assert page.request.get(origin + "/api/history").status == 401
                assert page.request.get(origin + "/.env").status == 401
                assert page.request.get(origin + "/health").status == 200
                page.fill("#access", token)
                page.click("button")
                page.wait_for_selector('[title="WebSocket live"]', state="attached")
                page.fill("input[placeholder]", "Delete my account")
                page.press("input[placeholder]", "Enter")
                page.get_by_role("dialog").wait_for()
                page.keyboard.press("Escape")
                page.get_by_role("dialog").wait_for(state="hidden")
                browser.close()
                print("Uvicorn, UI login, WebSocket, confirmation and cancellation passed")
        finally:
            server.should_exit = True
            thread.join(5)


if __name__ == "__main__":
    main()
