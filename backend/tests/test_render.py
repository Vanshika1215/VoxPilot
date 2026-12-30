import hashlib
from pathlib import Path

import pytest
import yaml

from app import render, security
from issue_token import generate


def test_issue_token(monkeypatch, capsys):
    token, digest = generate()
    assert len(token) == 43 and token != generate()[0]
    assert hashlib.sha256(token.encode()).hexdigest() == digest
    monkeypatch.setenv("VOXPILOT_TOKEN_HASHES", digest)
    assert security.identify(token) == digest
    assert capsys.readouterr() == ("", "")


def test_render_configuration(monkeypatch):
    root = Path(__file__).resolve().parents[2]
    service, = yaml.safe_load((root / "render.yaml").read_text())["services"]
    assert service["runtime"] == "docker" and service["numInstances"] == 1
    assert service["autoDeployTrigger"] == "off"
    assert service["healthCheckPath"] == "/health"
    assert {e["key"] for e in service["envVars"] if e.get("sync") is False} == {
        "FRONTEND_ORIGIN", "VOXPILOT_TOKEN_HASHES"}
    monkeypatch.setattr(render, "FRONTEND_ORIGIN", "https://fixture.onrender.com")
    monkeypatch.setattr(render, "BROWSER_HEADLESS", True)
    monkeypatch.setattr(render, "PORT", 10000)
    monkeypatch.setenv("WEB_CONCURRENCY", "1")
    render.validate_settings()
    for key, value in [("WEB_CONCURRENCY", "2"), ("VOXPILOT_TOKEN_HASHES", "invalid")]:
        with monkeypatch.context() as scoped:
            scoped.setenv(key, value)
            with pytest.raises(RuntimeError):
                render.validate_settings()
    monkeypatch.setattr(render, "FRONTEND_ORIGIN", "*")
    with pytest.raises(RuntimeError):
        render.validate_settings()
