import type { AuditResponse } from "@/types/audit";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "http://127.0.0.1:8000";

const AUDIT_ENDPOINT = `${API_BASE_URL}/api/audit`;
const DEFAULT_TIMEOUT_MS = 30_000;

export interface ValidationErrorItem {
  loc: (string | number)[];
  msg: string;
  type?: string;
}

export interface ApiErrorResponse {
  detail?: string | ValidationErrorItem[];
  message?: string;
  error?: string;
}

export class ApiError extends Error {
  status: number;
  statusText: string;
  data: ApiErrorResponse | null;

  constructor({
    message,
    status,
    statusText,
    data,
  }: {
    message: string;
    status: number;
    statusText: string;
    data: ApiErrorResponse | null;
  }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.statusText = statusText;
    this.data = data;
  }
}

function extractErrorMessage(
  errorData: ApiErrorResponse | null,
  fallback: string
): string {
  if (!errorData) return fallback;

  if (typeof errorData.detail === "string" && errorData.detail.trim()) {
    return errorData.detail;
  }

  if (Array.isArray(errorData.detail) && errorData.detail.length > 0) {
    return errorData.detail
      .map((err) => {
        const path = Array.isArray(err.loc)
          ? err.loc.filter((l) => String(l) !== "body").join(".")
          : "";
        return path ? `${path}: ${err.msg}` : err.msg;
      })
      .join(" | ");
  }

  if (typeof errorData.message === "string" && errorData.message.trim()) {
    return errorData.message;
  }

  if (typeof errorData.error === "string" && errorData.error.trim()) {
    return errorData.error;
  }

  return fallback;
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function getReasonName(reason: unknown): string | undefined {
  if (reason instanceof DOMException) return reason.name;
  if (reason instanceof Error) return reason.name;
  return undefined;
}

/**
 * Creates a timeout signal using AbortController (compatible everywhere),
 * and returns a cleanup function to clear the timer.
 */
function createTimeoutSignal(timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    const reason =
      typeof DOMException !== "undefined"
        ? new DOMException("The operation timed out.", "TimeoutError")
        : new Error("The operation timed out.");
    controller.abort(reason);
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function combineSignals(
  signals: (AbortSignal | undefined)[]
): { signal: AbortSignal; cleanup: () => void } {
  const activeSignals = signals.filter(
    (s): s is AbortSignal => typeof s !== "undefined"
  );

  if (activeSignals.length === 0) {
    return { signal: new AbortController().signal, cleanup: () => {} };
  }

  if (typeof AbortSignal.any === "function") {
    return { signal: AbortSignal.any(activeSignals), cleanup: () => {} };
  }

  const controller = new AbortController();
  const handlers: { signal: AbortSignal; handler: () => void }[] = [];

  for (const signal of activeSignals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      return { signal: controller.signal, cleanup: () => {} };
    }
    const handler = () => {
      controller.abort(signal.reason);
      cleanup();
    };
    handlers.push({ signal, handler });
    signal.addEventListener("abort", handler, { once: true });
  }

  function cleanup() {
    for (const { signal, handler } of handlers) {
      signal.removeEventListener("abort", handler);
    }
  }

  return { signal: controller.signal, cleanup };
}

export interface AuditRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export const performAudit = async (
  url: string,
  options?: AuditRequestOptions
): Promise<AuditResponse> => {
  const trimmedUrl = url?.trim() ?? "";

  if (!trimmedUrl) {
    throw new Error("آدرس سایت نمی‌تواند خالی باشد.");
  }

  try {
    new URL(trimmedUrl);
  } catch {
    throw new Error("آدرس واردشده یک URL معتبر نیست.");
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("مهلت زمانی (timeoutMs) باید عددی مثبت باشد.");
  }

  const { signal: timeoutSignal, cleanup: clearTimeoutTimer } =
    createTimeoutSignal(timeoutMs);

  const { signal: combinedSignal, cleanup: cleanupCombined } =
    combineSignals([options?.signal, timeoutSignal]);

  try {
    const response = await fetch(AUDIT_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ url: trimmedUrl }),
      signal: combinedSignal,
    });

    if (!response.ok) {
      const errorData = await parseJsonSafely<ApiErrorResponse>(response);
      const fallbackMessage = response.statusText
        ? `خطای سرور: ${response.status} ${response.statusText}`
        : `خطای سرور: ${response.status}`;
      const errorMessage = extractErrorMessage(errorData, fallbackMessage);

      throw new ApiError({
        message: errorMessage,
        status: response.status,
        statusText: response.statusText,
        data: errorData,
      });
    }

    const data = await parseJsonSafely<AuditResponse>(response);

    if (!data) {
      throw new Error("پاسخ دریافتی از سرور معتبر یا در قالب JSON نیست.");
    }

    return data;
  } catch (error: unknown) {
    const userAborted = options?.signal?.aborted === true;
    const timeoutAborted =
      timeoutSignal.aborted ||
      getReasonName(combinedSignal.reason) === "TimeoutError";

    // User cancellation takes precedence and must be propagated as-is.
    if (userAborted) {
      if (isAbortError(error)) throw error;
      if (error instanceof ApiError) throw error;
      throw new DOMException("The operation was aborted.", "AbortError");
    }

    if (timeoutAborted) {
      throw new Error(
        `مهلت پردازش به پایان رسید (بیش از ${timeoutMs / 1000} ثانیه). سرور یا دامنه مقصد پاسخگو نیست.`
      );
    }

    if (isAbortError(error)) {
      throw error;
    }

    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof TypeError) {
      throw new Error(
        "عدم برقراری ارتباط با سرور بک‌اند. وضعیت سرویس FastAPI و تنظیمات CORS را بررسی کنید."
      );
    }

    throw error;
  } finally {
    cleanupCombined();
    clearTimeoutTimer();
  }
};
