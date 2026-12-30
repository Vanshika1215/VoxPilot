import asyncio
import hashlib
import os
from collections import OrderedDict, deque
from contextvars import ContextVar
from time import monotonic

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from .config import FRONTEND_ORIGIN


principal = ContextVar("principal")
rates = OrderedDict()


def identify(token):
    if not isinstance(token, str) or not 32 <= len(token) <= 128 or not token.isascii():
        return None
    digest = hashlib.sha256(token.encode()).hexdigest()
    if digest in os.getenv("VOXPILOT_TOKEN_HASHES", "").split():
        return digest


def allowed(key, limit):
    now = monotonic()
    bucket = rates.setdefault(key, deque())
    rates.move_to_end(key)
    if len(rates) > 4096:
        rates.popitem(last=False)
    while bucket and bucket[0] <= now - 60:
        bucket.popleft()
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


class Boundary:
    """Authenticate and bound actual bytes before FastAPI parses request data."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def reject(code):
            return await JSONResponse({"detail": "Request rejected"}, code)(scope, receive, send)

        headers = Headers(scope=scope)
        ip = (scope.get("client") or ("unknown",))[0]
        if not allowed(("ip", ip), 240):
            return await reject(429)
        if headers.get("origin") not in (None, FRONTEND_ORIGIN):
            return await reject(403)
        scheme, _, value = headers.get("authorization", "").partition(" ")
        user = identify(value) if scheme.lower() == "bearer" else None
        if scope["path"] != "/health" and not user:
            return await reject(401)
        if user and not allowed(user, 120):
            return await reject(429)
        limit = 8 * 1024**2 if scope["path"] == "/api/transcribe" else 16384
        length = headers.get("content-length", "0")
        if not length.isascii() or not length.isdecimal() or len(length) > 10 or int(length) > limit:
            return await reject(413)
        token = principal.set(user)
        started = False

        async def respond(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                message["headers"].append((b"cache-control", b"no-store"))
            await send(message)

        try:
            body = bytearray()
            async with asyncio.timeout(10):
                while True:
                    part = await receive()
                    if part["type"] == "http.disconnect":
                        return
                    body.extend(part["body"])
                    if len(body) > limit:
                        return await reject(413)
                    if not part.get("more_body"):
                        break

            async def buffered():
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            async with asyncio.timeout(75):
                await self.app(scope, buffered, respond)
        except TimeoutError:
            if not started:
                await reject(504)
        except Exception:
            if not started:
                await reject(500)
        finally:
            principal.reset(token)
