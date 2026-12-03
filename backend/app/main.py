import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .browser import bm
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

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        stale: list[WebSocket] = []
        for ws in list(self.active):
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


ws_manager = ConnectionManager()
history_log: list[HistoryEntry] = []


def _record_history(command: str, p: Plan, res: ExecuteResponse) -> None:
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
    await bm.stop()


app = FastAPI(title="VoxPilot", version="1.0.0", lifespan=lifespan)

allowed_origins = list(dict.fromkeys([
    FRONTEND_ORIGIN,
    "https://voxpilot-1-x2j5.onrender.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]))
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.get("/health")
async def health():
    tabs = await bm.get_tabs()
    return {
        "status": "ok",
        "groq_configured": is_groq_configured(),
        "stt_available": is_groq_configured(),
        "browser_active": bm.is_running(),
        "browser_headless": BROWSER_HEADLESS,
        "tabs_count": len(tabs),
    }


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def api_transcribe(
    file: UploadFile = File(...),
    language: str = Form("auto"),
):
    data = await file.read()
    try:
        text, lang = transcribe(data, file.filename or "audio.webm", language_hint=language)
        return TranscribeResponse(text=text, language=lang, engine="groq-whisper")
    except STTUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"code": "GROQ_KEY_MISSING", "message": str(exc)})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "INVALID_AUDIO", "message": str(exc)})
    except Exception as exc:
        raise HTTPException(status_code=502, detail={"code": "STT_FAILED", "message": str(exc)})


@app.post("/api/plan", response_model=Plan)
async def api_plan(req: ChatRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail={"code": "EMPTY_COMMAND", "message": "Command text cannot be empty."})
    p = build_plan(req.text, req.language)
    return evaluate_plan_safety(p, req.text)


@app.post("/api/execute", response_model=ExecuteResponse)
async def api_execute(req: ExecuteRequest):
    res = await execute_plan(req.plan, confirmed=req.confirmed, event_cb=ws_manager.broadcast)
    _record_history(req.plan.intent, req.plan, res)
    return res


@app.post("/api/command", response_model=CommandResponse)
async def api_command(req: CommandRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail={"code": "EMPTY_COMMAND", "message": "Command text cannot be empty."})
    tid = uuid.uuid4().hex[:10]
    p = evaluate_plan_safety(build_plan(req.text, req.language), req.text)
    await ws_manager.broadcast({"type": "plan_ready", "task_id": tid, "command": req.text, "plan": p.model_dump()})
    res = await execute_plan(p, confirmed=req.confirmed, task_id=tid, event_cb=ws_manager.broadcast)
    _record_history(req.text, p, res)
    return CommandResponse(task_id=tid, plan=p, execution=res)


@app.get("/api/tabs")
async def api_tabs():
    return {"tabs": [t.model_dump() for t in await bm.get_tabs()], "browser_active": bm.is_running()}


@app.post("/api/tabs/switch")
async def api_switch_tab(req: TabSwitchRequest):
    try:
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
    try:
        tabs = await bm.close_tab(req.index)
        return {"success": True, "tabs": [t.model_dump() for t in tabs]}
    except IndexError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/browser/launch")
async def api_browser_launch():
    await bm.ensure()
    return {"success": True, "browser_active": bm.is_running(), "tabs": [t.model_dump() for t in await bm.get_tabs()]}


@app.post("/api/browser/close")
async def api_browser_close():
    await bm.stop()
    return {"success": True, "browser_active": False, "tabs": []}


@app.get("/api/history")
async def api_history():
    return {"history": [h.model_dump() for h in history_log]}


@app.delete("/api/history")
async def api_clear_history():
    history_log.clear()
    return {"success": True}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws_manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)
    except Exception:
        ws_manager.disconnect(ws)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=PORT, reload=True)
