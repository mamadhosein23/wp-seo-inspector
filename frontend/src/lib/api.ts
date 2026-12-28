
import asyncio
from typing import Any

import httpx
from pydantic import BaseModel, Field, HttpUrl


API_BASE_URL = "http://127.0.0.1:8000"
AUDIT_ENDPOINT = f"{API_BASE_URL}/api/audit"
DEFAULT_TIMEOUT_SECONDS = 30.0


class ValidationErrorItem(BaseModel):
    loc: list[str | int]
    msg: str
    type: str | None = None


class ApiErrorResponse(BaseModel):
    detail: str | list[ValidationErrorItem] | None = None
    message: str | None = None
    error: str | None = None


class ApiError(Exception):
    def __init__(
        self,
        message: str,
        status: int,
        status_text: str = "",
        data: ApiErrorResponse | None = None,
    ):
        super().__init__(message)
        self.status = status
        self.status_text = status_text
        self.data = data


class AuditRequest(BaseModel):
    url: HttpUrl


class AuditRequestOptions(BaseModel):
    timeout_seconds: float = Field(
        default=DEFAULT_TIMEOUT_SECONDS,
        gt=0,
    )


def extract_error_message(
    error_data: dict[str, Any] | None,
    fallback: str,
) -> str:
    if not error_data:
        return fallback

    detail = error_data.get("detail")

    if isinstance(detail, str) and detail.strip():
        return detail

    if isinstance(detail, list) and detail:
        messages = []

        for error in detail:
            if not isinstance(error, dict):
                continue

            location = error.get("loc", [])
            message = error.get("msg", "Unknown validation error")

            path = ".".join(
                str(item)
                for item in location
                if str(item) != "body"
            )

            messages.append(
                f"{path}: {message}" if path else message
            )

        if messages:
            return " | ".join(messages)

    message = error_data.get("message")

    if isinstance(message, str) and message.strip():
        return message

    error = error_data.get("error")

    if isinstance(error, str) and error.strip():
        return error

    return fallback


async def perform_audit(
    url: str,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:

    trimmed_url = url.strip()

    if not trimmed_url:
        raise ValueError("Website URL cannot be empty.")

    try:
        validated_request = AuditRequest(url=trimmed_url)
    except Exception as exc:
        raise ValueError("The provided URL is invalid.") from exc

    if timeout_seconds <= 0:
        raise ValueError("Timeout must be a positive number.")

    try:
        async with httpx.AsyncClient(
            timeout=timeout_seconds,
            follow_redirects=True,
        ) as client:

            response = await client.post(
                AUDIT_ENDPOINT,
                json={"url": str(validated_request.url)},
                headers={
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                },
            )

            try:
                response_data = response.json()
            except ValueError:
                response_data = None

            if not response.is_success:
                fallback = (
                    f"Server error: {response.status_code} "
                    f"{response.reason_phrase}"
                )

                error_message = extract_error_message(
                    response_data,
                    fallback,
                )

                raise ApiError(
                    message=error_message,
                    status=response.status_code,
                    status_text=response.reason_phrase,
                    data=(
                        ApiErrorResponse.model_validate(response_data)
                        if isinstance(response_data, dict)
                        else None
                    ),
                )

            if not isinstance(response_data, dict):
                raise ValueError(
                    "The server response is not valid JSON."
                )

            return response_data

    except httpx.TimeoutException as exc:
        raise TimeoutError(
            f"Audit timed out after {timeout_seconds} seconds."
        ) from exc

    except httpx.RequestError as exc:
        raise ConnectionError(
            "Could not connect to the FastAPI backend. "
            "Check the backend service and network configuration."
        ) from exc
