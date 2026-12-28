
import asyncio
import json
import logging
from typing import Any, AsyncGenerator

from fastapi import APIRouter, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import HttpUrl, ValidationError

router = APIRouter()
logger = logging.getLogger(__name__)


AUDIT_STEPS = [
    "INIT",
    "FETCHED",
    "RULE_EVALUATED",
    "COMPLETE",
]


def create_sse_event(
    step: str,
    message: str | None = None,
    score: float | None = None,
    data: dict[str, Any] | None = None,
    results: list[dict[str, Any]] | None = None,
) -> str:
    payload: dict[str, Any] = {"step": step}

    if message is not None:
        payload["message"] = message

    if score is not None:
        payload["score"] = score

    if data is not None:
        payload["data"] = data

    if results is not None:
        payload["results"] = results

    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


async def audit_event_generator(
    target_url: str,
    request: Request,
) -> AsyncGenerator[str, None]:

    try:
        yield create_sse_event(
            step="INIT",
            message="SEO audit initialized.",
        )

        if await request.is_disconnected():
            return

        # Replace this section with your actual audit engine.
        audit_result = await run_audit_engine(target_url)

        if await request.is_disconnected():
            return

        yield create_sse_event(
            step="FETCHED",
            message="Website data fetched successfully.",
        )

        if await request.is_disconnected():
            return

        checks = audit_result.get("checks", [])

        yield create_sse_event(
            step="RULE_EVALUATED",
            message="SEO rules evaluated successfully.",
            results=checks,
        )

        if await request.is_disconnected():
            return

        score = audit_result.get("score", 0)

        yield create_sse_event(
            step="COMPLETE",
            message="SEO audit completed successfully.",
            score=score,
            data=audit_result,
            results=checks,
        )

    except asyncio.CancelledError:
        raise

    except Exception:
        logger.exception("SEO audit stream failed.")

        yield create_sse_event(
            step="ERROR",
            message="An unexpected error occurred during the SEO audit.",
        )


@router.get("/api/v1/audit/stream")
async def stream_audit(
    request: Request,
    url: str = Query(...),
):
    try:
        validated_url = HttpUrl(url)
    except ValidationError:
        return StreamingResponse(
            iter([
                create_sse_event(
                    step="ERROR",
                    message="Invalid website URL.",
                )
            ]),
            media_type="text/event-stream",
        )

    return StreamingResponse(
        audit_event_generator(str(validated_url), request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def run_audit_engine(
    target_url: str,
) -> dict[str, Any]:
    """
    Connect this function to your existing SEO audit engine.
    """

    raise NotImplementedError(
        "Connect run_audit_engine to your SEO audit implementation."
    )
