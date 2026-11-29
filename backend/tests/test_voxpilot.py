import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import ActionType, Plan, Step
from app.planner import fallback_plan, summarize_content


class _SampleHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        html = """<!doctype html>
<html>
<head><title>VoxPilot Local Test Page</title></head>
<body>
  <main>
    <h1>VoxPilot Automation Playground</h1>
    <p>VoxPilot is a JARVIS-inspired browser automation assistant that understands English, Hindi, and Hinglish commands.</p>
    <p>It launches Chromium with Playwright, executes multi-step plans, and reads summaries aloud.</p>
    <input id="search-box" placeholder="Search topic" />
    <button id="go-btn" onclick="document.getElementById('status').textContent='Clicked: ' + document.getElementById('search-box').value">Run Action</button>
    <div id="status">Idle</div>
  </main>
</body>
</html>"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(html.encode("utf-8"))

    def log_message(self, format, *args):
        return


@pytest.fixture(scope="module")
def local_test_server():
    server = HTTPServer(("127.0.0.1", 0), _SampleHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{port}"
    server.shutdown()
    server.server_close()


def test_health_endpoint():
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert "groq_configured" in data
        assert "browser_active" in data


def test_multilingual_planning_commands():
    cases = [
        ("Google kholo.", ActionType.open_url, "google.com"),
        ("Google par Python internships search karo.", ActionType.search, "Python internships"),
        ("YouTube kholo aur latest Java tutorials search karo.", ActionType.search, "latest Java tutorials"),
        ("GitHub open karo.", ActionType.open_url, "github.com"),
        ("Is webpage ka summary batao.", ActionType.summarize_page, None),
        ("LinkedIn par software developer jobs search karo.", ActionType.search, "software developer jobs"),
    ]
    for cmd, expected_action, expected_fragment in cases:
        p = fallback_plan(cmd)
        assert len(p.steps) >= 1, f"Expected steps for: {cmd}"
        assert p.steps[0].action == expected_action, f"Failed for {cmd}: got {p.steps}"
        assert p.needs_confirmation is False, f"Unexpected confirmation for normal cmd: {cmd}"
        if expected_fragment:
            serialized = json.dumps(p.steps[0].args)
            assert expected_fragment.lower() in serialized.lower(), f"{expected_fragment} not in {serialized}"
    linkedin_plan = fallback_plan("LinkedIn par software developer jobs search karo.")
    assert linkedin_plan.steps[0].args["query"] == "software developer jobs"


def test_safety_confirmation_gate():
    for dangerous in [
        "Delete my account",
        "Send email to hr@example.com",
        "Amazon par iPhone order karo",
        "Apply for this job",
        "Submit the form",
    ]:
        p = fallback_plan(dangerous)
        assert p.needs_confirmation is True, f"Expected confirmation for: {dangerous}"
        assert p.confirmation_reason

    with TestClient(app) as client:
        p = fallback_plan("Delete my account")
        res = client.post("/api/execute", json={"plan": p.model_dump(), "confirmed": False})
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "awaiting_confirmation"
        assert body["success"] is False


def test_invalid_and_empty_commands():
    with TestClient(app) as client:
        empty_res = client.post("/api/plan", json={"text": "   ", "language": "auto"})
        assert empty_res.status_code == 400

        gibberish = client.post("/api/command", json={"text": "asdfghjkl qwerty", "language": "auto"})
        assert gibberish.status_code == 200
        data = gibberish.json()
        assert data["plan"]["intent"] == "unrecognized_command"
        assert data["plan"]["steps"] == []
        assert data["execution"]["status"] == "no_op"


def test_missing_api_key_transcribe_returns_503(monkeypatch):
    import app.stt as stt_mod
    monkeypatch.setattr(stt_mod, "is_groq_configured", lambda: False)
    monkeypatch.setattr(stt_mod, "_client", None)
    with TestClient(app) as client:
        res = client.post(
            "/api/transcribe",
            files={"file": ("cmd.webm", b"dummy-audio-bytes", "audio/webm")},
        )
        assert res.status_code == 503
        detail = res.json()["detail"]
        assert detail["code"] == "GROQ_KEY_MISSING"


def test_extractive_summarizer_fallback():
    sample = (
        "Welcome to Example Documentation\n"
        "VoxPilot is an AI voice-controlled browser assistant built with FastAPI, React, and Playwright.\n"
        "It supports English, Hindi, and Hinglish commands to automate web searches and read pages aloud."
    )
    out = summarize_content("Example Docs", "https://example.com", sample, "en")
    assert "Example Docs" in out
    assert "VoxPilot" in out


def test_real_playwright_browser_local_e2e(local_test_server, monkeypatch):
    import app.browser as browser_mod
    monkeypatch.setattr(browser_mod, "BROWSER_HEADLESS", True)

    with TestClient(app) as client:
        # 1. Open local page, type, click, scroll, and summarize
        plan_obj = Plan(
            intent="local_e2e",
            language="en",
            reply="Running local Playwright verification.",
            steps=[
                Step(action=ActionType.open_url, args={"url": local_test_server}, description="Open local test page"),
                Step(action=ActionType.type_text, args={"selector": "#search-box", "text": "Python"}, description="Fill input"),
                Step(action=ActionType.click, args={"selector": "Run Action"}, description="Click button"),
                Step(action=ActionType.scroll, args={"direction": "down"}, description="Scroll down"),
                Step(action=ActionType.new_tab, args={"url": local_test_server}, description="Open second tab"),
                Step(action=ActionType.summarize_page, args={}, description="Summarize active page"),
            ],
        )
        res = client.post("/api/execute", json={"plan": plan_obj.model_dump(), "confirmed": True})
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True, f"Execution failed: {body}"
        assert body["page_title"] == "VoxPilot Local Test Page"
        assert "VoxPilot" in body["summary"]
        assert len(body["tabs"]) == 2

        # 2. Switch and close tabs via API
        sw = client.post("/api/tabs/switch", json={"index": 0})
        assert sw.status_code == 200
        cl = client.post("/api/tabs/close", json={"index": 1})
        assert cl.status_code == 200
        assert len(cl.json()["tabs"]) == 1

        # 3. Verify browser failure handling on unreachable host
        bad_plan = Plan(
            intent="open_invalid",
            language="en",
            reply="Opening invalid host",
            steps=[Step(action=ActionType.open_url, args={"url": "https://nonexistent.invalid.localdomain.test"}, description="Open bad URL")],
        )
        bad_res = client.post("/api/execute", json={"plan": bad_plan.model_dump(), "confirmed": True})
        assert bad_res.status_code == 200
        bad_body = bad_res.json()
        assert bad_body["success"] is False
        assert bad_body["status"] == "failed"
        assert bad_body["steps"][0]["status"] == "error"
        assert bad_body["error"]

        client.post("/api/browser/close")
