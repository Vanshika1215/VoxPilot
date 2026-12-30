import hashlib
import pytest
from app import main, security, network

A = "a" * 48
B = "b" * 48
AUTH = {"Authorization": "Bearer " + A}
OTHER = {"Authorization": "Bearer " + B}


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.setenv("VOXPILOT_TOKEN_HASHES", " ".join(
        hashlib.sha256(key.encode()).hexdigest() for key in (A, B)))
    monkeypatch.setattr("app.config.GROQ_API_KEY", "")
    monkeypatch.setattr("app.planner.is_groq_configured", lambda: False)
    monkeypatch.setattr("app.stt.is_groq_configured", lambda: False)
    monkeypatch.setattr(network, "HOSTS", frozenset(network.DEFAULT.split()) | {"fixture.test", "nonexistent.invalid.localdomain.test"})
    security.rates.clear()

    async def deny_external(host):
        raise ValueError("Offline fixture")

    monkeypatch.setattr(network, "resolve_public", deny_external)
