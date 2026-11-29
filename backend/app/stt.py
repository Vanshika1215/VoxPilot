from groq import Groq
from .config import GROQ_API_KEY, GROQ_STT_MODEL, is_groq_configured


class STTUnavailableError(RuntimeError):
    """Raised when Groq Whisper STT cannot run (e.g., missing API key)."""


_client: Groq | None = None


def get_client() -> Groq:
    global _client
    if not is_groq_configured():
        raise STTUnavailableError(
            "GROQ_API_KEY is not configured in backend/.env. Use browser voice input or configure GROQ_API_KEY."
        )
    if _client is None:
        _client = Groq(api_key=GROQ_API_KEY)
    return _client


def transcribe(audio_bytes: bytes, filename: str = "audio.webm", language_hint: str = "auto") -> tuple[str, str]:
    """Transcribe audio bytes via Groq Whisper (supports English, Hindi, Hinglish)."""
    if not audio_bytes:
        raise ValueError("Empty audio file received.")

    client = get_client()
    audio_file = (filename, audio_bytes)

    kwargs = {
        "file": audio_file,
        "model": GROQ_STT_MODEL,
        "response_format": "verbose_json",
        "temperature": 0.0,
        "prompt": "VoxPilot browser assistant command in English, Hindi, or Hinglish. Examples: Google kholo, YouTube par search karo, GitHub open karo, Is webpage ka summary batao.",
    }
    if language_hint in ("en", "hi"):
        kwargs["language"] = language_hint

    resp = client.audio.transcriptions.create(**kwargs)
    text = getattr(resp, "text", "") or ""
    lang = getattr(resp, "language", "en") or "en"
    lowered = lang.lower()
    if lowered.startswith("hi") or lowered == "hindi":
        lang = "hi"
    elif lowered.startswith("en") or lowered == "english":
        lang = "en"
    return text.strip(), lang
