import asyncio
import uuid
from typing import Any, Awaitable, Callable
from urllib.parse import quote_plus
from playwright.async_api import Page

from .browser import bm
from .config import MAX_STEPS, STEP_TIMEOUT_MS
from .models import ExecuteResponse, Plan, SearchResultItem, Step, StepStatus
from .planner import summarize_content
from .safety import evaluate_plan_safety

EventCallback = Callable[[dict[str, Any]], Awaitable[None]]


def _normalize_url(raw: str) -> str:
    url = (raw or "").strip()
    if not url:
        raise ValueError("URL cannot be empty.")
    if not url.startswith(("http://", "https://", "about:", "file://")):
        url = f"https://{url}"
    return url


def _build_search_url(query: str, engine: str) -> str:
    q = quote_plus((query or "").strip())
    eng = (engine or "google").lower().strip()
    mapping = {
        "google": f"https://www.google.com/search?q={q}",
        "youtube": f"https://www.youtube.com/results?search_query={q}",
        "linkedin": f"https://www.linkedin.com/jobs/search/?keywords={q}" if "job" in query.lower() else f"https://www.linkedin.com/search/results/all/?keywords={q}",
        "github": f"https://github.com/search?q={q}",
        "wikipedia": f"https://en.wikipedia.org/w/index.php?search={q}",
        "amazon": f"https://www.amazon.in/s?k={q}",
        "duckduckgo": f"https://duckduckgo.com/?q={q}",
        "bing": f"https://www.bing.com/search?q={q}",
    }
    return mapping.get(eng, mapping["google"])


async def _safe_goto(page: Page, url: str, timeout_ms: int) -> None:
    """Navigate to url cleanly, tolerating slow SPA domcontentloaded if target already committed."""
    from urllib.parse import urlparse
    effective_timeout = max(timeout_ms, 25000)
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=effective_timeout)
    except Exception as exc:
        msg = str(exc)
        if "Timeout" in msg:
            try:
                target_host = urlparse(url).netloc.replace("www.", "").lower()
                current_href = (await page.evaluate("window.location.href") or "").lower()
                if target_host and target_host in current_href:
                    await page.wait_for_selector("body", timeout=4000)
                    return
            except Exception:
                pass
        raise


async def _dismiss_common_banners(page: Page) -> None:
    """Best-effort dismiss cookie consent banners without bypassing security/captchas."""
    for label in ("Accept all", "I agree", "Reject all", "Accept cookies"):
        try:
            btn = page.get_by_role("button", name=label).first
            if await btn.is_visible(timeout=500):
                await btn.click(timeout=1000)
                return
        except Exception:
            pass


async def _extract_search_results(page: Page, engine: str) -> list[SearchResultItem]:
    eng = (engine or "google").lower()
    items: list[SearchResultItem] = []
    try:
        if eng == "youtube":
            await page.wait_for_selector("ytd-video-renderer, a#video-title", timeout=5000)
            await page.wait_for_timeout(800)
            raw = await page.evaluate("""() => {
                const nodes = Array.from(document.querySelectorAll('ytd-video-renderer')).slice(0, 6);
                return nodes.map(n => {
                    const a = n.querySelector('a#video-title');
                    const ch = n.querySelector('#channel-name #text, ytd-channel-name a');
                    return {
                        title: a ? (a.textContent || '').trim() : '',
                        url: a && a.href ? a.href : '',
                        snippet: ch ? ('Channel: ' + (ch.textContent || '').trim()) : ''
                    };
                }).filter(x => x.title);
            }""")
        elif eng == "github":
            await page.wait_for_timeout(1200)
            raw = await page.evaluate("""() => {
                const links = Array.from(document.querySelectorAll('div[data-testid="results-list"] a[href*="/"], .repo-list-item a.v-align-middle')).slice(0, 6);
                return links.map(a => ({
                    title: (a.textContent || '').trim(),
                    url: a.href || '',
                    snippet: ''
                })).filter(x => x.title && x.url.includes('github.com/'));
            }""")
        elif eng == "duckduckgo":
            await page.wait_for_timeout(1000)
            raw = await page.evaluate("""() => {
                const nodes = Array.from(document.querySelectorAll('article[data-testid="result"], .result')).slice(0, 6);
                return nodes.map(n => {
                    const a = n.querySelector('a[data-testid="result-title-a"], a.result__a');
                    const sn = n.querySelector('[data-result="snippet"], .result__snippet');
                    return {
                        title: a ? (a.textContent || '').trim() : '',
                        url: a ? a.href : '',
                        snippet: sn ? (sn.textContent || '').trim() : ''
                    };
                }).filter(x => x.title);
            }""")
        elif eng == "google":
            await page.wait_for_timeout(1000)
            raw = await page.evaluate("""() => {
                const headings = Array.from(document.querySelectorAll('#search h3, #rso h3'));
                const out = [];
                const seen = new Set();
                for (const h3 of headings) {
                    const a = h3.closest('a') || h3.parentElement?.querySelector('a[href^="http"]');
                    const href = a && a.href ? a.href : '';
                    const title = (h3.textContent || '').trim();
                    if (!title || !href.startsWith('http') || seen.has(href)) continue;
                    seen.add(href);
                    const card = h3.closest('div[data-hveid], div.g, div.MjjYud') || h3.parentElement?.parentElement;
                    const sn = card ? card.querySelector('div[data-sncf], .VwiC3b, span.st') : null;
                    out.push({
                        title,
                        url: href,
                        snippet: sn ? (sn.textContent || '').trim() : ''
                    });
                    if (out.length >= 6) break;
                }
                return out;
            }""")
        else:
            await page.wait_for_timeout(1000)
            raw = await page.evaluate("""() => {
                const links = Array.from(document.querySelectorAll('main a[href^="http"], h2 a[href^="http"], h3 a[href^="http"]')).slice(0, 6);
                return links.map(a => ({
                    title: (a.textContent || '').trim(),
                    url: a.href || '',
                    snippet: ''
                })).filter(x => x.title.length > 3);
            }""")
        for r in raw or []:
            items.append(SearchResultItem(title=r.get("title", ""), url=r.get("url", ""), snippet=r.get("snippet", "")))
    except Exception:
        pass
    return items


async def _smart_click(page: Page, selector: str) -> None:
    sel = (selector or "").strip()
    if not sel:
        raise ValueError("Click target selector cannot be empty.")

    # Try CSS selector first if it looks like CSS or matches directly
    try:
        loc = page.locator(sel).first
        if await loc.count() > 0:
            await loc.click(timeout=STEP_TIMEOUT_MS)
            return
    except Exception:
        pass

    # Try role/text strategies for natural-language click targets
    for attempt in (
        lambda: page.get_by_role("button", name=sel).first.click(timeout=4000),
        lambda: page.get_by_role("link", name=sel).first.click(timeout=4000),
        lambda: page.get_by_text(sel, exact=False).first.click(timeout=4000),
    ):
        try:
            await attempt()
            return
        except Exception:
            continue

    raise RuntimeError(f"Could not find clickable element matching '{sel}'.")


async def _smart_type(page: Page, selector: str, text: str, submit: bool = False) -> None:
    sel = (selector or "").strip()
    value = text or ""

    locators = []
    if sel:
        locators.extend([
            lambda: page.locator(sel).first,
            lambda: page.get_by_placeholder(sel).first,
            lambda: page.get_by_label(sel).first,
        ])
    locators.append(lambda: page.locator('input[type="search"], input[name="q"], textarea, input[type="text"]').first)

    for get_loc in locators:
        try:
            loc = get_loc()
            if await loc.count() > 0:
                await loc.fill(value, timeout=STEP_TIMEOUT_MS)
                if submit:
                    await loc.press("Enter")
                return
        except Exception:
            continue

    raise RuntimeError(f"Could not find input field matching '{sel}'.")


async def _extract_readable_text(page: Page, scope: str = "body") -> str:
    try:
        text = await page.evaluate("""(scope) => {
            const preferred = scope && scope !== 'body'
                ? document.querySelector(scope)
                : (document.querySelector('main') || document.querySelector('article') || document.body);
            const target = preferred || document.body;
            return target ? (target.innerText || '') : '';
        }""", scope)
        lines = [ln.strip() for ln in (text or "").splitlines() if ln.strip()]
        return "\n".join(lines)
    except Exception:
        return await page.inner_text("body")


async def _emit(event_cb: EventCallback | None, payload: dict[str, Any]) -> None:
    if event_cb:
        try:
            await event_cb(payload)
        except Exception:
            pass


async def execute_plan(
    plan: Plan,
    confirmed: bool = False,
    task_id: str | None = None,
    event_cb: EventCallback | None = None,
) -> ExecuteResponse:
    """Execute a validated Plan step-by-step using Playwright Chromium."""
    tid = task_id or uuid.uuid4().hex[:10]
    checked_plan = evaluate_plan_safety(plan)

    statuses = [
        StepStatus(
            index=i,
            action=s.action.value,
            description=s.description or s.action.value,
            status="pending",
        )
        for i, s in enumerate(checked_plan.steps[:MAX_STEPS])
    ]

    # Safety gate enforcement
    if checked_plan.needs_confirmation and not confirmed:
        await _emit(event_cb, {"type": "awaiting_confirmation", "task_id": tid, "plan": checked_plan.model_dump()})
        return ExecuteResponse(
            task_id=tid,
            success=False,
            status="awaiting_confirmation",
            summary=checked_plan.confirmation_reason or "Confirmation required before proceeding.",
            spoken_reply=checked_plan.reply,
            language=checked_plan.language,
            steps=statuses,
        )

    # Empty plan (e.g., invalid/clarification command)
    if not checked_plan.steps:
        is_err = checked_plan.intent in ("invalid_command", "unknown_target", "unrecognized_command")
        tabs = await bm.get_tabs()
        page_title = ""
        page_url = ""
        if bm.page and not bm.page.is_closed():
            try:
                page_title = await bm.page.title()
                page_url = bm.page.url
            except Exception:
                pass
        return ExecuteResponse(
            task_id=tid,
            success=not is_err,
            status="no_op",
            summary=checked_plan.reply,
            spoken_reply=checked_plan.reply,
            language=checked_plan.language,
            steps=[],
            page_title=page_title,
            page_url=page_url,
            tabs=tabs,
        )

    await _emit(event_cb, {"type": "task_started", "task_id": tid, "steps": [s.model_dump() for s in statuses]})

    extracted = ""
    search_results: list[SearchResultItem] = []
    page_title = ""
    page_url = ""
    last_error: str | None = None
    summary_text = ""

    for i, step in enumerate(checked_plan.steps[:MAX_STEPS]):
        st = statuses[i]
        st.status = "running"
        await _emit(event_cb, {"type": "step_update", "task_id": tid, "step": st.model_dump()})

        try:
            a = step.action.value
            args = step.args or {}
            page = await bm.ensure()

            if a == "open_url":
                target_url = _normalize_url(str(args.get("url", "")))
                await _safe_goto(page, target_url, STEP_TIMEOUT_MS)
                await _dismiss_common_banners(page)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Opened {page_title or page_url}"

            elif a == "new_tab":
                raw_url = args.get("url")
                target_url = _normalize_url(str(raw_url)) if raw_url else None
                page = await bm.new_tab(target_url, timeout_ms=STEP_TIMEOUT_MS)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Opened new tab: {page_title or page_url}"

            elif a == "switch_tab":
                idx = int(args.get("index", 0))
                page = await bm.switch_tab(idx)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Switched to tab {idx + 1}: {page_title or page_url}"

            elif a == "close_tab":
                idx = args.get("index")
                await bm.close_tab(int(idx) if idx is not None else None)
                if bm.page and not bm.page.is_closed():
                    page_title = await bm.page.title()
                    page_url = bm.page.url
                st.detail = "Closed tab"

            elif a == "list_tabs":
                tabs_now = await bm.get_tabs()
                st.detail = f"{len(tabs_now)} open tab(s)"
                st.data = {"tabs": [t.model_dump() for t in tabs_now]}

            elif a == "search":
                query = str(args.get("query", "")).strip()
                if not query:
                    raise ValueError("Search query cannot be empty.")
                engine = str(args.get("engine", "google")).lower()
                search_url = _build_search_url(query, engine)
                await _safe_goto(page, search_url, STEP_TIMEOUT_MS)
                await _dismiss_common_banners(page)
                page_title = await page.title()
                page_url = page.url

                # Check honestly if Google blocked automated requests
                if "google.com/sorry" in page_url:
                    st.detail = f"Navigated to Google ({page_url}); Google requested human verification."
                else:
                    search_results = await _extract_search_results(page, engine)
                    if search_results:
                        st.detail = f"Found {len(search_results)} results on {engine.title()}"
                        st.data = {"results_count": len(search_results)}
                    else:
                        st.detail = f"Opened {engine.title()} search for '{query}'"

            elif a == "click":
                await _smart_click(page, str(args.get("selector", "")))
                await page.wait_for_timeout(500)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Clicked '{args.get('selector', '')}'"

            elif a == "type_text":
                await _smart_type(
                    page,
                    str(args.get("selector", "")),
                    str(args.get("text", "")),
                    submit=bool(args.get("submit", False)),
                )
                st.detail = f"Typed into '{args.get('selector', 'input')}'"

            elif a == "press_key":
                key = str(args.get("key", "Enter"))
                await page.keyboard.press(key)
                st.detail = f"Pressed {key}"

            elif a == "scroll":
                direction = str(args.get("direction", "down")).lower()
                if direction == "top":
                    await page.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})")
                elif direction == "bottom":
                    await page.evaluate("window.scrollTo({top: document.body.scrollHeight, behavior: 'smooth'})")
                elif direction == "up":
                    await page.evaluate("window.scrollBy({top: -window.innerHeight * 0.8, behavior: 'smooth'})")
                else:
                    await page.evaluate("window.scrollBy({top: window.innerHeight * 0.8, behavior: 'smooth'})")
                st.detail = f"Scrolled {direction}"

            elif a == "wait":
                ms = min(max(int(args.get("ms", 1000)), 100), 5000)
                await asyncio.sleep(ms / 1000.0)
                st.detail = f"Waited {ms}ms"

            elif a == "go_back":
                await page.go_back(wait_until="domcontentloaded", timeout=STEP_TIMEOUT_MS)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Navigated back to {page_title or page_url}"

            elif a == "go_forward":
                await page.go_forward(wait_until="domcontentloaded", timeout=STEP_TIMEOUT_MS)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Navigated forward to {page_title or page_url}"

            elif a == "reload":
                await page.reload(wait_until="domcontentloaded", timeout=STEP_TIMEOUT_MS)
                page_title = await page.title()
                page_url = page.url
                st.detail = f"Reloaded {page_title or page_url}"

            elif a in ("extract_text", "summarize_page"):
                page_title = await page.title()
                page_url = page.url
                if page_url in ("", "about:blank"):
                    raise RuntimeError("No webpage is currently open to summarize. Open a website first.")
                extracted = await _extract_readable_text(page, str(args.get("scope", "body")))
                if a == "summarize_page":
                    summary_text = summarize_content(page_title, page_url, extracted, checked_plan.language)
                    st.detail = f"Summarized '{page_title or page_url}' ({len(extracted)} chars)"
                else:
                    st.detail = f"Extracted {len(extracted)} characters"

            st.status = "done"
        except Exception as exc:
            st.status = "error"
            st.detail = str(exc)
            last_error = str(exc)
            await _emit(event_cb, {"type": "step_update", "task_id": tid, "step": st.model_dump()})
            # Mark remaining steps as skipped
            for j in range(i + 1, len(statuses)):
                statuses[j].status = "skipped"
                statuses[j].detail = "Skipped due to previous step error"
            break

        await _emit(event_cb, {"type": "step_update", "task_id": tid, "step": st.model_dump()})

    # Refresh final active page info & tabs
    if bm.page and not bm.page.is_closed():
        try:
            page_title = page_title or await bm.page.title()
            page_url = page_url or bm.page.url
        except Exception:
            pass
    tabs = await bm.get_tabs()

    success = all(s.status in ("done", "skipped") for s in statuses) and last_error is None
    if not success:
        final_summary = f"Task failed: {last_error}"
        spoken = (
            f"Maaf kijiye, yeh task fail ho gaya: {last_error}"
            if checked_plan.language == "hi"
            else f"Sorry, the task failed: {last_error}"
        )
    elif summary_text:
        final_summary = summary_text
        spoken = summary_text
    elif search_results:
        top_titles = ", ".join(r.title for r in search_results[:3])
        final_summary = f"{checked_plan.reply} Found {len(search_results)} results. Top: {top_titles}"
        spoken = (
            f"{checked_plan.reply} Mujhe {len(search_results)} results mile. Top results hain: {top_titles}"
            if checked_plan.language == "hi"
            else f"{checked_plan.reply} I found {len(search_results)} results. Top results include: {top_titles}"
        )
    else:
        done_details = [s.detail for s in statuses if s.status == "done" and s.detail]
        final_summary = done_details[-1] if done_details else checked_plan.reply
        spoken = checked_plan.reply

    resp = ExecuteResponse(
        task_id=tid,
        success=success,
        status="completed" if success else "failed",
        summary=final_summary,
        spoken_reply=spoken,
        language=checked_plan.language,
        steps=statuses,
        extracted_text=extracted[:5000],
        page_title=page_title,
        page_url=page_url,
        tabs=tabs,
        results=search_results,
        error=last_error,
    )
    await _emit(event_cb, {"type": "task_finished", "task_id": tid, "result": resp.model_dump()})
    return resp
