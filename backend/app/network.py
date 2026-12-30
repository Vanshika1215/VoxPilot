"""Chromium HTTPS tunnel with exact host checks and pinned public addresses."""
import asyncio
import ipaddress
import os
import socket
from urllib.parse import urlsplit

DEFAULT = """google.com www.google.com www.youtube.com youtube.com github.com
www.linkedin.com en.wikipedia.org www.amazon.in www.flipkart.com mail.google.com
x.com www.reddit.com stackoverflow.com chatgpt.com www.bing.com duckduckgo.com
news.google.com www.gstatic.com ssl.gstatic.com github.githubassets.com i.ytimg.com"""
HOSTS = frozenset(os.getenv("VOXPILOT_HOSTS", DEFAULT).lower().split())


def approved(url):
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        return (url.startswith("https://") and host in HOSTS and host.isascii()
                and parsed.netloc.lower() in (host, host + ":443")
                and "\\" not in url and not any(c.isspace() or ord(c) < 32 for c in url))
    except ValueError:
        return False


async def resolve_public(host):
    answers = await asyncio.get_running_loop().getaddrinfo(
        host, 443, family=socket.AF_INET, type=socket.SOCK_STREAM)
    addresses = [ipaddress.ip_address(row[4][0]) for row in answers]
    if not addresses or any(not ip.is_global or ip.is_multicast or ip.is_reserved
                            for ip in addresses):
        raise ValueError("Blocked address")
    return str(addresses[0])


async def relay(reader, writer):
    while chunk := await reader.read(65536):
        writer.write(chunk)
        await writer.drain()


async def tunnel(reader, client):
    upstream = None
    tasks = []
    try:
        async with asyncio.timeout(8):
            headers = await reader.readuntil(b"\r\n\r\n")
            method, target, version = headers.split(b"\r\n", 1)[0].decode("ascii").split()
            host, port = target.rsplit(":", 1)
            if method != "CONNECT" or port != "443" or host not in HOSTS:
                return
            remote, upstream = await asyncio.open_connection(await resolve_public(host), 443)
            client.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            await client.drain()
        tasks = [asyncio.create_task(relay(reader, upstream)),
                 asyncio.create_task(relay(remote, client))]
        await asyncio.wait(tasks, timeout=120, return_when=asyncio.FIRST_COMPLETED)
    except (OSError, ValueError, asyncio.IncompleteReadError, asyncio.LimitOverrunError):
        pass
    finally:
        for task in tasks:
            task.cancel()
        client.close()
        if upstream:
            upstream.close()
        await asyncio.gather(*tasks, return_exceptions=True)


async def guard(route):
    if approved(route.request.url):
        await route.continue_()
    else:
        await route.abort("blockedbyclient")
