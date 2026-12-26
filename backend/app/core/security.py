import ipaddress
import socket
from urllib.parse import urlparse

from fastapi import HTTPException


def validate_target_url(url: str) -> str:
    url = url.strip()

    parsed = urlparse(url)

    if parsed.scheme not in ("http", "https"):
        raise HTTPException(
            status_code=400,
            detail="Invalid protocol. Only HTTP/HTTPS allowed.",
        )

    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(
            status_code=400,
            detail="Missing hostname.",
        )

    # Reject embedded credentials such as https://user:pass@host/
    if parsed.username or parsed.password:
        raise HTTPException(
            status_code=400,
            detail="URLs with embedded credentials are not allowed.",
        )

    # Validate optional port (urlparse raises ValueError if out of range/invalid)
    try:
        _ = parsed.port
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid port.",
        )

    default_port = 443 if parsed.scheme == "https" else 80
    port = parsed.port or default_port

    try:
        ip_list = socket.getaddrinfo(hostname, port, proto=socket.IPPROTO_TCP)
    except (socket.gaierror, UnicodeError, socket.error):
        raise HTTPException(
            status_code=400,
            detail="Domain name resolution failed.",
        )

    if not ip_list:
        raise HTTPException(
            status_code=400,
            detail="Domain name resolution failed.",
        )

    for entry in ip_list:
        try:
            ip = ipaddress.ip_address(entry[4][0])
        except (ValueError, IndexError):
            continue

        # Block every non-public address: private, loopback, reserved,
        # link-local, multicast, unspecified, CGNAT, documentation ranges, etc.
        if not ip.is_global:
            raise HTTPException(
                status_code=403,
                detail="SSRF protection: Private addresses forbidden.",
            )

    return url
