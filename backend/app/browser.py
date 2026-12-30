import os
import asyncio
from .network import guard, tunnel
from playwright.async_api import Browser, BrowserContext, Page, Playwright, async_playwright
from .config import BROWSER_HEADLESS, BROWSER_SLOW_MO
from .models import TabInfo


class BrowserManager:
    """Manages a persistent Playwright Chromium browser, context, and tabs."""

    def __init__(self) -> None:
        self.proxy = None
        self.pw: Playwright | None = None
        self.browser: Browser | None = None
        self.context: BrowserContext | None = None
        self.page: Page | None = None

    def is_running(self) -> bool:
        return bool(self.browser and self.browser.is_connected())

    async def start(self) -> None:
        if self.is_running() and self.context:
            return
        await self.stop()
        self.pw = await async_playwright().start()
        self.proxy = await asyncio.start_server(tunnel, "127.0.0.1", 0, limit=8192)
        port = self.proxy.sockets[0].getsockname()[1]
        self.browser = await self.pw.chromium.launch(
            headless=BROWSER_HEADLESS,
            slow_mo=BROWSER_SLOW_MO,
            chromium_sandbox=True,
            env={k: v for k, v in os.environ.items() if k.upper() in {
                "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "HOME",
                "USERPROFILE", "LOCALAPPDATA", "APPDATA", "DISPLAY", "LANG", "XAUTHORITY"
            }},
            proxy={"server": f"http://127.0.0.1:{port}", "bypass": "<-loopback>"},
            args=["--disable-quic", "--disable-background-networking",
                  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
                  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
        )
        self.context = await self.browser.new_context(
            service_workers="block", accept_downloads=False,
            viewport={"width": 1280, "height": 800},
            locale="en-IN",
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/128.0.0.0 Safari/537.36"
            ),
        )
        await self.context.route("**/*", guard)
        self.page = await self.context.new_page()

    async def stop(self) -> None:
        try:
            if self.context:
                await self.context.close()
        except Exception:
            pass
        try:
            if self.browser:
                await self.browser.close()
        except Exception:
            pass
        try:
            if self.pw:
                await self.pw.stop()
        except Exception:
            pass
        if self.proxy:
            self.proxy.close()
            await self.proxy.wait_closed()
            self.proxy = None
        self.page = None
        self.context = None
        self.browser = None
        self.pw = None

    async def ensure(self) -> Page:
        if not self.is_running() or not self.context:
            await self.start()
        assert self.context is not None
        open_pages = [p for p in self.context.pages if not p.is_closed()]
        if self.page and not self.page.is_closed():
            return self.page
        if open_pages:
            self.page = open_pages[-1]
            return self.page
        self.page = await self.context.new_page()
        return self.page

    async def new_tab(self, url: str | None = None, timeout_ms: int = 15000) -> Page:
        await self.ensure()
        assert self.context is not None
        if len(self.context.pages) >= 12:
            raise ValueError("Tab limit")
        np = await self.context.new_page()
        self.page = np
        if url:
            await np.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
        return np

    async def get_tabs(self) -> list[TabInfo]:
        if not self.is_running() or not self.context:
            return []
        tabs: list[TabInfo] = []
        open_pages = [p for p in self.context.pages if not p.is_closed()]
        for idx, p in enumerate(open_pages):
            try:
                title = await p.title()
            except Exception:
                title = ""
            tabs.append(
                TabInfo(
                    index=idx,
                    title=title or "New Tab",
                    url=p.url or "about:blank",
                    active=(p == self.page),
                )
            )
        return tabs

    async def switch_tab(self, index: int) -> Page:
        await self.ensure()
        assert self.context is not None
        open_pages = [p for p in self.context.pages if not p.is_closed()]
        if not open_pages:
            self.page = await self.context.new_page()
            return self.page
        if index < 0 or index >= len(open_pages):
            raise IndexError(f"Tab index {index + 1} out of range (open tabs: {len(open_pages)}).")
        self.page = open_pages[index]
        await self.page.bring_to_front()
        return self.page

    async def close_tab(self, index: int | None = None) -> list[TabInfo]:
        if not self.is_running() or not self.context:
            return []
        open_pages = [p for p in self.context.pages if not p.is_closed()]
        if not open_pages:
            return []

        target: Page | None = None
        if index is not None:
            if index < 0 or index >= len(open_pages):
                raise IndexError(f"Tab index {index + 1} out of range.")
            target = open_pages[index]
        else:
            target = self.page if (self.page and not self.page.is_closed()) else open_pages[-1]

        await target.close()
        remaining = [p for p in self.context.pages if not p.is_closed()]
        self.page = remaining[-1] if remaining else None
        if self.page:
            try:
                await self.page.bring_to_front()
            except Exception:
                pass
        return await self.get_tabs()
