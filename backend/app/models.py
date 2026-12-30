from enum import Enum
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class ActionType(str, Enum):
    open_url = "open_url"
    new_tab = "new_tab"
    switch_tab = "switch_tab"
    close_tab = "close_tab"
    list_tabs = "list_tabs"
    search = "search"
    click = "click"
    type_text = "type_text"
    press_key = "press_key"
    extract_text = "extract_text"
    scroll = "scroll"
    wait = "wait"
    go_back = "go_back"
    go_forward = "go_forward"
    reload = "reload"
    summarize_page = "summarize_page"


class Step(BaseModel):
    action: ActionType
    args: dict[str, Any] = Field(default_factory=dict)
    description: str = ""
    sensitive: bool = False


class Plan(BaseModel):
    plan_id: str = ""
    intent: str
    language: str = "en"
    reply: str
    steps: list[Step] = Field(default_factory=list)
    needs_confirmation: bool = False
    confirmation_reason: str = ""
    planner_mode: Literal["groq", "fallback"] = "groq"
    warnings: list[str] = Field(default_factory=list)


class TranscribeResponse(BaseModel):
    text: str
    language: str = "en"
    engine: str = "groq-whisper"


class ChatRequest(BaseModel):
    model_config = {"extra": "forbid"}
    text: str = Field(max_length=2000)
    language: Literal["auto", "en", "hi", "hinglish"] = "auto"


class CommandRequest(ChatRequest):
    confirmed: Literal[False] = False


class ExecuteRequest(BaseModel):
    model_config = {"extra": "forbid"}
    plan_id: str = Field(pattern=r"^[a-f0-9]{32}$")
    confirmed: bool = Field(False, strict=True)


class StepStatus(BaseModel):
    index: int
    action: str
    description: str
    status: Literal["pending", "running", "done", "error", "skipped"]
    detail: str = ""
    screenshot: Optional[str] = None
    data: Optional[dict[str, Any]] = None


class TabInfo(BaseModel):
    index: int
    title: str
    url: str
    active: bool = False


class SearchResultItem(BaseModel):
    title: str
    url: str = ""
    snippet: str = ""


class ExecuteResponse(BaseModel):
    task_id: str = ""
    success: bool
    status: Literal["completed", "failed", "awaiting_confirmation", "cancelled", "no_op"] = "completed"
    summary: str
    spoken_reply: str = ""
    language: str = "en"
    steps: list[StepStatus] = Field(default_factory=list)
    extracted_text: str = ""
    page_title: str = ""
    page_url: str = ""
    tabs: list[TabInfo] = Field(default_factory=list)
    results: list[SearchResultItem] = Field(default_factory=list)
    error: Optional[str] = None


class CommandResponse(BaseModel):
    task_id: str
    plan: Plan
    execution: Optional[ExecuteResponse] = None


class TabSwitchRequest(BaseModel):
    index: int = Field(ge=0, le=11, strict=True)


class TabCloseRequest(BaseModel):
    index: Optional[int] = Field(None, ge=0, le=11, strict=True)


class HistoryEntry(BaseModel):
    id: str
    timestamp: str
    command: str
    language: str
    intent: str
    status: str
    summary: str
    page_url: str = ""
    needs_confirmation: bool = False
