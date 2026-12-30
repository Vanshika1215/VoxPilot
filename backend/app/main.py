import asyncio
from time import monotonic
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from .security import Boundary, principal, identify, allowed
from .safety import validate_steps
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .browser import BrowserManager
from .config import BROWSER_HEADLESS, FRONTEND_ORIGIN, PORT, is_groq_configured
from .executor import execute_plan
from .models import (
    ChatRequest,
    CommandRequest,
    CommandResponse,
    ExecuteRequest,
    ExecuteResponse,
    HistoryEntry,
    Plan,
    TabCloseRequest,
    TabSwitchRequest,
    TranscribeResponse,
)
from .planner import plan as build_plan
from .safety import evaluate_plan_safety
from .stt import STTUnavailableError, transcribe


class ConnectionManager:
    def __init__(self) -> None:
        self.active: list[WebSocket] = []

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        stale: list[WebSocket] = []
        for ws in list(self.active):
            try:
                await asyncio.wait_for(ws.send_json(message), 2)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


class Session:
    def __init__(self):
        self.browser = BrowserManager()
        self.events = ConnectionManager()
        self.history = []
        self.pending = {}
        self.lock = asyncio.Lock()


sessions: dict[str, Session] = {}


def current():
    user = principal.get()
    if not user:
        raise HTTPException(401)
    if user not in sessions:
        sessions[user] = Session()
    return sessions[user]


def _record_history(command: str, p: Plan, res: ExecuteResponse) -> None:
    history_log = current().history
    history_log.insert(
        0,
        HistoryEntry(
            id=res.task_id or uuid.uuid4().hex[:8],
            timestamp=datetime.now(timezone.utc).isoformat(),
            command=command,
            language=p.language,
            intent=p.intent,
            status=res.status,
            summary=res.summary[:300],
            page_url=res.page_url,
            needs_confirmation=p.needs_confirmation,
        ),
    )
    if len(history_log) > 50:
        del history_log[50:]


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    for session in sessions.values():
        await session.browser.stop()
    sessions.clear()


app = FastAPI(title="VoxPilot", version="1.0.0", lifespan=lifespan)

app.add_middleware(Boundary)
app.add_middleware(
    CORSMiddleware, allow_origins=[FRONTEND_ORIGIN],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    return JSONResponse({"detail": "Invalid request fields"}, status_code=422)


@app.get("/health")
async def health():
    bm = current().browser if principal.get() else None
    tabs = await bm.get_tabs() if bm else []
    return {
        "status": "ok",
        "groq_configured": is_groq_configured(),
        "stt_available": is_groq_configured(),
        "browser_active": bool(bm and bm.is_running()),
        "browser_headless": BROWSER_HEADLESS,
        "tabs_count": len(tabs),
    }


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def api_transcribe(
    file: UploadFile = File(...),
    language: str = Form("auto"),
):
    if (file.content_type or "").split(";")[0] not in {"audio/webm", "audio/wav", "audio/mpeg", "audio/mp4", "audio/ogg"} or language not in {"auto", "hi", "en", "hinglish"}:
        raise HTTPException(400, "Unsupported audio or language")
    data = await file.read()
    try:
        text, lang = await asyncio.to_thread(transcribe, data, "command.webm", language_hint=language)
        return TranscribeResponse(text=text, language=lang, engine="groq-whisper")
    except STTUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"code": "GROQ_KEY_MISSING", "message": "Audio transcription unavailable"})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "INVALID_AUDIO", "message": "Audio transcription unavailable"})
    except Exception as exc:
        raise HTTPException(status_code=502, detail={"code": "STT_FAILED", "message": "Audio transcription unavailable"})


@app.post("/api/plan", response_model=Plan)
async def api_plan(req: ChatRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail={"code": "EMPTY_COMMAND", "message": "Command text cannot be empty."})
    p = evaluate_plan_safety(await asyncio.to_thread(build_plan, req.text, req.language), req.text)
    try:
        validate_steps(p)
    except ValueError:
        raise HTTPException(400, "Unsupported action or destination")
    p.plan_id = uuid.uuid4().hex
    pending = current().pending
    if len(pending) >= 20:
        pending.pop(next(iter(pending)))
    pending[p.plan_id] = (monotonic() + 120, req.text, p)
    return p


async def run(req, tid):
    session = current()
    async with session.lock:
        entry = session.pending.get(req.plan_id)
        if not entry or entry[0] <= monotonic():
            raise HTTPException(404, "Unknown or expired plan")
        _, command, plan = entry
        if req.confirmed or not plan.needs_confirmation:
            del session.pending[req.plan_id]
            if plan.steps:
                # Changing the active page invalidates earlier action previews.
                session.pending.clear()
        res = await execute_plan(plan, session.browser, confirmed=req.confirmed,
                                 task_id=tid, event_cb=session.events.broadcast)
        _record_history(command, plan, res)
        return res


@app.post("/api/execute", response_model=ExecuteResponse)
async def api_execute(req: ExecuteRequest):
    return await run(req, uuid.uuid4().hex)


@app.post("/api/command", response_model=CommandResponse)
async def api_command(req: CommandRequest):
    tid = uuid.uuid4().hex
    p = await api_plan(req)
    await current().events.broadcast({"type": "plan_ready", "task_id": tid, "command": req.text, "plan": p.model_dump()})
    res = await run(ExecuteRequest(plan_id=p.plan_id), tid)
    return CommandResponse(task_id=tid, plan=p, execution=res)


@app.get("/api/tabs")
async def api_tabs():
    bm = current().browser
    async with current().lock:
        return {"tabs": [t.model_dump() for t in await bm.get_tabs()], "browser_active": bm.is_running()}


@app.post("/api/tabs/switch")
async def api_switch_tab(req: TabSwitchRequest):
    bm = current().browser
    async with current().lock:
        try:
            current().pending.clear()
            page = await bm.switch_tab(req.index)
            return {
                "success": True,
                "active_url": page.url,
                "active_title": await page.title(),
                "tabs": [t.model_dump() for t in await bm.get_tabs()],
            }
        except IndexError as exc:
            raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/tabs/close")
async def api_close_tab(req: TabCloseRequest):
    bm = current().browser
    async with current().lock:
        try:
            current().pending.clear()
            tabs = await bm.close_tab(req.index)
            return {"success": True, "tabs": [t.model_dump() for t in tabs]}
        except IndexError as exc:
            raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/browser/launch")
async def api_browser_launch():
    bm = current().browser
    async with current().lock:
        current().pending.clear()
        await bm.ensure()
        return {"success": True, "browser_active": bm.is_running(), "tabs": [t.model_dump() for t in await bm.get_tabs()]}


@app.post("/api/browser/close")
async def api_browser_close():
    bm = current().browser
    async with current().lock:
        await bm.stop()
        current().pending.clear()
        return {"success": True, "browser_active": False, "tabs": []}


@app.get("/api/history")
async def api_history():
    return {"history": [h.model_dump() for h in current().history]}


@app.delete("/api/history")
async def api_clear_history():
    current().history.clear()
    return {"success": True}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    if ws.headers.get("origin") != FRONTEND_ORIGIN or not allowed(("ws", ws.client.host if ws.client else ""), 30):
        return await ws.close(code=1008)
    await ws.accept()
    manager = None
    try:
        user = identify(await asyncio.wait_for(ws.receive_text(), 5))
        if not user:
            return await ws.close(code=1008)
        principal.set(user)
        manager = current().events
        if len(manager.active) >= 5:
            return await ws.close(code=1008)
        manager.active.append(ws)
        await ws.send_json({"type": "authenticated"})
        await ws.receive_text()
        await ws.close(code=1008)
    except (TimeoutError, KeyError):
        await ws.close(code=1008)
    except WebSocketDisconnect:
        pass
    finally:
        if manager:
            manager.disconnect(ws)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=PORT, ws_max_size=1024)
