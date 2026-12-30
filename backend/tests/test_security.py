import asyncio
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import main, network, security
from app.models import Step, Plan
from app.safety import evaluate_plan_safety, validate_steps
from conftest import A, AUTH, OTHER


@pytest.mark.parametrize("url", [
    "file:///tmp/a", "http://github.com", "https://localhost/", "https://127.0.0.1/",
    "https://[::1]/", "https://169.254.169.254/", "https://10.0.0.1/",
    "https://github.com:8000/", "https://github.com.evil.test", "https://x@github.com",
    "data:text/plain,test", "javascript:void(0)", "https://[malformed",
])
def test_destinations(url):
    assert network.approved("https://github.com/topics/python")
    assert not network.approved(url)


@pytest.mark.asyncio
async def test_dns_mixed_answer(monkeypatch):
    loop = asyncio.get_running_loop()
    monkeypatch.setattr(loop, "getaddrinfo", AsyncMock(return_value=[
        (0, 0, 0, "", ("8.8.8.8", 443)), (0, 0, 0, "", ("192.168.1.1", 443))]))
    with pytest.raises(ValueError, match="Blocked"):
        await original_resolver("github.com")


original_resolver = network.resolve_public


def test_access_and_limits():
    with TestClient(main.app) as c:
        assert c.get("/health").status_code == 200
        assert c.get("/api/history").status_code == 401
        assert c.post("/api/browser/launch", headers={"Authorization": "Bearer " + "x"*48}).status_code == 401
        assert c.get("/api/tabs", headers={**AUTH, "Origin": "https://example.test"}).status_code == 403
        assert c.post("/api/plan", headers=AUTH, content=b"x"*17000).status_code == 413
        assert c.post("/api/plan", headers=AUTH, json={"text": "x"*2001}).status_code == 422
        assert c.post("/api/command", headers=AUTH, json={"text": "delete", "confirmed": True}).status_code == 422
        assert c.post("/api/execute", headers=AUTH, json={"plan": {}, "confirmed": True}).status_code == 422
        security.rates.clear()
        for _ in range(120):
            assert security.allowed(security.identify(A), 120)
        assert c.get("/api/history", headers=AUTH).status_code == 429


def test_plan_ownership_history_and_replay():
    with TestClient(main.app, headers=AUTH) as c:
        plan = c.post("/api/plan", json={"text": "asdfghjkl qwerty"}).json()
        body = {"plan_id": plan["plan_id"], "confirmed": True}
        assert c.post("/api/execute", headers=OTHER, json=body).status_code == 404
        assert c.post("/api/execute", json=body).json()["status"] == "no_op"
        assert c.post("/api/execute", json=body).status_code == 404
        assert c.get("/api/history", headers=OTHER).json()["history"] == []
        assert len(c.get("/api/history").json()["history"]) == 1


def test_unmarked_sensitive(monkeypatch):
    p = Plan(intent="test", reply="", steps=[Step(action="click", args={"selector": "#ok"})])
    assert evaluate_plan_safety(p).needs_confirmation
    p.steps[0].args["unknown"] = 1
    with pytest.raises(ValueError):
        validate_steps(p)


def test_socket():
    with TestClient(main.app, headers=AUTH) as c:
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect("/ws", headers={"origin": "https://wrong.test"}):
                pass
        with c.websocket_connect("/ws", headers={"origin": main.FRONTEND_ORIGIN}) as ws:
            ws.send_text("bad")
            with pytest.raises(WebSocketDisconnect):
                ws.receive_json()
        with c.websocket_connect("/ws", headers={"origin": main.FRONTEND_ORIGIN}) as ws:
            ws.send_text(A)
            assert ws.receive_json()["type"] == "authenticated"
            c.post("/api/command", headers=OTHER, json={"text": "Delete my account"})
            r = c.post("/api/command", json={"text": "Submit the form"})
            assert r.json()["execution"]["status"] == "awaiting_confirmation"
            assert ws.receive_json()["command"] == "Submit the form"


def test_sdk_construction(monkeypatch):
    from app import config
    monkeypatch.setattr(config, "GROQ_API_KEY", "offline-fixture")
    with config.groq_client() as client:
        assert client.max_retries == 0


def test_expiry_and_close_isolation(monkeypatch):
    with TestClient(main.app, headers=AUTH) as c:
        plan = c.post("/api/plan", json={"text": "Delete my account"}).json()
        body = {"plan_id": plan["plan_id"]}
        assert c.post("/api/browser/close", headers=OTHER).status_code == 200
        assert c.post("/api/execute", json=body).json()["status"] == "awaiting_confirmation"
        monkeypatch.setattr(main, "monotonic", lambda: float("inf"))
        assert c.post("/api/execute", json={**body, "confirmed": True}).status_code == 404


@pytest.mark.asyncio
async def test_tunnel_denies_internal_connect():
    reader = asyncio.StreamReader()
    reader.feed_data(b"CONNECT 127.0.0.1:443 HTTP/1.1\r\n\r\n")
    from unittest.mock import Mock
    client = Mock()
    await network.tunnel(reader, client)
    client.write.assert_not_called()
    client.close.assert_called_once()


def test_mock_whisper_and_planning(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import Mock
    from app import planner, stt
    fake = Mock()
    fake.audio.transcriptions.create.return_value = SimpleNamespace(text="Google kholo", language="Hindi")
    message = SimpleNamespace(content='{"intent":"open","reply":"Opening","steps":[{"action":"open_url","args":{"url":"https://www.google.com"}}]}')
    fake.chat.completions.create.return_value = SimpleNamespace(choices=[SimpleNamespace(message=message)])
    monkeypatch.setattr(stt, "get_client", lambda: fake)
    monkeypatch.setattr(planner, "get_client", lambda: fake)
    monkeypatch.setattr(planner, "is_groq_configured", lambda: True)
    with TestClient(main.app, headers=AUTH) as c:
        data = c.post("/api/transcribe", files={"file": ("voice.webm", b"example", "audio/webm")}).json()
        assert data["language"] == "hi"
        plan = c.post("/api/plan", json={"text": data["text"]}).json()
        assert plan["planner_mode"] == "groq"
        assert plan["steps"][0]["args"]["url"] == "https://www.google.com"


def test_deep_links_and_hindi_review():
    p = Plan(intent="open", reply="", steps=[Step(action="open_url", args={"url": "https://github.com/settings"})])
    assert evaluate_plan_safety(p).needs_confirmation
    assert evaluate_plan_safety(Plan(intent="test", reply=""), "संदेश भेजो").needs_confirmation


def test_missing_credentials_fail_closed(monkeypatch):
    monkeypatch.delenv("VOXPILOT_TOKEN_HASHES")
    with TestClient(main.app, headers=AUTH) as c:
        assert c.get("/api/history").status_code == 401
        assert c.get("/health").status_code == 200
