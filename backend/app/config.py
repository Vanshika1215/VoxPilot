import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

load_dotenv(dotenv_path=ENV_PATH)

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
GROQ_STT_MODEL = os.getenv("GROQ_STT_MODEL", "whisper-large-v3").strip()
BROWSER_HEADLESS = os.getenv("BROWSER_HEADLESS", "true").lower() == "true"
BROWSER_SLOW_MO = int(os.getenv("BROWSER_SLOW_MO", "0"))
MAX_STEPS = int(os.getenv("MAX_STEPS", "20"))
STEP_TIMEOUT_MS = int(os.getenv("STEP_TIMEOUT_MS", "15000"))
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").strip()
PORT = int(os.getenv("PORT", "8000"))


def is_groq_configured() -> bool:
    """Return True if GROQ_API_KEY appears to be a real configured key."""
    if not GROQ_API_KEY:
        return False
    lowered = GROQ_API_KEY.lower()
    if lowered in {"your_groq_api_key_here", "changeme", "none", "null"}:
        return False
    if lowered.startswith("your_"):
        return False
    return len(GROQ_API_KEY) >= 12


def groq_client():
    """Use an explicit transport so the SDK cannot inherit proxy credentials."""
    import httpx
    from groq import Groq

    return Groq(api_key=GROQ_API_KEY, timeout=20, max_retries=0,
                http_client=httpx.Client(timeout=20, trust_env=False))
