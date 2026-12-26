import json

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

# Relative imports: this file lives in backend/app/api/v1/
# `...` goes up from v1 -> api -> app, so core/engine are siblings of api/.
from ...core.security import validate_target_url
from ...engine.pipeline import AuditPipeline

router = APIRouter()


def _to_sse_data(chunk) -> str:
    """Convert any chunk (str/bytes/dict/list/...) to a valid SSE payload."""
    if isinstance(chunk, bytes):
        chunk = chunk.decode("utf-8", errors="replace").strip()
    elif isinstance(chunk, (dict, list)):
        chunk = json.dumps(chunk, ensure_ascii=False)
    else:
        chunk = str(chunk).strip()

    # SSE events are separated by a blank line (\n\n). JSON-encoding a plain
    # string guarantees embedded newlines are escaped and cannot break framing.
    if chunk.startswith("{") or chunk.startswith("["):
        payload = chunk  # already JSON
    else:
        payload = json.dumps(chunk, ensure_ascii=False)
    return f"data: {payload}\n\n"


@router.get("/stream")
async def stream_audit(
    url: str = Depends(validate_target_url),
    pipeline: AuditPipeline = Depends(AuditPipeline),
):
    async def event_generator():
        try:
            async for chunk in pipeline.execute_stream(url):
                yield _to_sse_data(chunk)
        except Exception as exc:  # do not leak stack traces to the client
            error = json.dumps({"error": str(exc)}, ensure_ascii=False)
            yield f"data: {error}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # disable buffering behind nginx
        },
    )
