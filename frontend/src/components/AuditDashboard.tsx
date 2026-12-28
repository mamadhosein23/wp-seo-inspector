
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuditResponse, CheckItem } from "@/types/audit";

export const AUDIT_STEPS = [
  "INIT",
  "FETCHED",
  "RULE_EVALUATED",
  "COMPLETE",
] as const;

export type AuditStep = (typeof AUDIT_STEPS)[number];

export interface AuditEvent {
  step: AuditStep;
  message?: string;
  score?: number;
  data?: AuditResponse | null;
  results?: CheckItem[];
}

interface UseAuditStreamReturn {
  startAudit: (targetUrl: string) => void;
  stopAudit: () => void;
  events: AuditEvent[];
  isRunning: boolean;
  finalScore: number | null;
  result: AuditResponse | null;
  error: string | null;
}

const STREAM_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";

function parseEvent(raw: string): AuditEvent | null {
  try {
    const parsed = JSON.parse(raw) as AuditEvent;
    if (!parsed || typeof parsed !== "object" || !("step" in parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function useAuditStream(): UseAuditStreamReturn {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [result, setResult] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const esRef = useRef<EventSource | null>(null);
  const completedRef = useRef(false);

  const closeStream = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
  }, []);

  const stopAudit = useCallback(() => {
    closeStream();
    setIsRunning(false);
  }, [closeStream]);

  const startAudit = useCallback(
    (targetUrl: string) => {
      const trimmedUrl = targetUrl.trim();
      if (!trimmedUrl) {
        setError("آدرس سایت نمی‌تواند خالی باشد.");
        return;
      }

      try {
        new URL(trimmedUrl);
      } catch {
        setError("آدرس واردشده یک URL معتبر نیست.");
        return;
      }

      // Close previous stream before starting a new one.
      closeStream();
      completedRef.current = false;

      setIsRunning(true);
      setEvents([]);
      setFinalScore(null);
      setResult(null);
      setError(null);

      const endpoint = ${STREAM_BASE_URL}/api/v1/audit/stream?url=${encodeURIComponent(trimmedUrl)};
      const es = new EventSource(endpoint);
      esRef.current = es;

      es.onmessage = (event: MessageEvent<string>) => {
        if (completedRef.current) return;

        const payload = parseEvent(event.data);
        if (!payload) return;

        setEvents((prev) => [...prev, payload]);

        if (payload.step === "COMPLETE") {
          completedRef.current = true;
          setFinalScore(typeof payload.score === "number" ? payload.score : null);
          if (payload.data) setResult(payload.data);
          closeStream();
          setIsRunning(false);
        }
      };

      es.onerror = () => {
        // EventSource auto-reconnects on transient errors; only treat as fatal
        // when the connection is permanently closed.
        if (es.readyState === EventSource.CLOSED && !completedRef.current) {
          closeStream();
          setIsRunning(false);
          setError("ارتباط با سرور قطع شد. دوباره تلاش کنید.");
        }
      };
    },
    [closeStream]
  );

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      closeStream();
    };
  }, [closeStream]);

  return {
    startAudit,
    stopAudit,
    events,
    isRunning,
    finalScore,
    result,
    error,
  };
}
این کد هم TypeScript و React است و مربوط به مدیریت گزارش زنده SEO Audit با Server-Sent Events (SSE) است.

اگر منظورتان تبدیل آن به Python برای FastAPI است، نسخه معادل بک‌اند را با asyncio و StreamingResponse می‌نویسم.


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

نکته مهم درباره معماری
این کد یک اسکلت بک‌اند است و برای اجرای واقعی باید تابع run_audit_engine به موتور ممیزی شما متصل شود.

معماری ارتباطی شما به این شکل خواهد بود:

Next.js + React

useAuditStream Hook

SSE Connection

FastAPI Backend

StreamingResponse

SEO Audit Engine

Crawler · Rules · Scoring · Results

یک اصلاح مهم: در کد React شما وضعیت ERROR در نظر گرفته نشده است؛ بهتر است آن را به AUDIT_STEPS و مدیریت رویدادها اضافه کنید تا خطاهای حین ممیزی نیز به‌درستی نمایش داده شوند. همچنین برای این معماری، فایل React باید TypeScript باقی بماند؛ فقط بک‌اند Python است.


متن جای‌گذاری‌شده(20261228-204228).txt
سند
.
فایل را دریافت کردم. این کد کامپوننت AuditDashboard برای نمایش گزارش ممیزی سئو است.

یک نکته مهم در کد وجود دارد: ساختار داده‌های این داشبورد با مدل AuditResponse و CheckItem که قبلاً فرستادید هماهنگ نیست.

چند نمونه از ناهماهنگی‌ها:

داشبورد فعلی

مدل قبلی

fail

error

pass

success

check.name

check.title

final_score

score

status_code

http_status_code

execution_time_ms

response_time_ms

همچنین دسته‌بندی‌ها و وضعیت‌ها باید با خروجی واقعی FastAPI هماهنگ شوند.

پیشنهاد من: داشبورد را اصلاح کنیم تا:

با مدل اصلی بک‌اند کاملاً سازگار باشد.

وضعیت‌های موفق، هشدار، خطا و اطلاعات را درست نمایش دهد.

فیلتر، جستجو و مرتب‌سازی بدون خطا کار کنند.

خروجی CSV و JSON صحیح باشد.

رابط فارسی و راست‌چین فعلی حفظ شود.

کامنت‌های کد انگلیسی باشند.

اگر موافقید، همین فایل را به نسخه اصلاح‌شده و آماده جایگزینی تبدیل می‌کنم.

بله
اصلاح شد
فایل داشبورد را با مدل اصلی AuditResponse و CheckItem هماهنگ کردم.

AuditDashboard.tsx

آماده جایگزینی
نسخه اصلاح‌شده · React / TypeScript · 726 خط

دانلود فایل اصلاح‌شده

اصلاحات انجام‌شده
وضعیت‌های fail و pass به error و success تغییر کردند.

check.name به check.title تغییر کرد.

امتیاز از result.score خوانده می‌شود.

زمان پاسخ از response_time_ms خوانده می‌شود.

کد HTTP از http_status_code خوانده می‌شود.

دسته‌بندی‌ها با شش دسته اصلی بک‌اند هماهنگ شدند.

جستجو در عنوان، کلید، مقدار، پیام و توصیه‌ها انجام می‌شود.

خروجی CSV شامل فیلدهای واقعی مدل جدید است.

وضعیت‌های سفارشی بک‌اند هم بدون خراب شدن داشبورد مدیریت می‌شوند.

کامنت‌های کد انگلیسی شدند.

نکته: این فایل باید با پسوند .tsx در پروژه Next.js قرار بگیرد، نه .py؛ چون کامپوننت رابط کاربری React است و بک‌اند Python جداگانه باقی می‌ماند.

قدم بعدی مهم، بررسی هماهنگی موتور Audit، مدل‌های Pydantic و خروجی API با همین داشبورد است.


AuditDashboard.tsx




          stroke={`url(#${gradientId})`} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          fill="none" className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-black tracking-tight tabular-nums text-foreground">{safeScore}</span>
        <span className="text-[11px] font-medium text-muted-foreground">از ۱۰۰</span>
      </div>
    </div>
  );
});

/* ---------------- SummaryMetrics ---------------- */

const SummaryMetrics = memo(function SummaryMetrics({
  counts,
  activeFilter,
  onSelectFilter,
}: {
  counts: Record<CheckStatus, number>;
  activeFilter: CheckStatus | "all";
  onSelectFilter: (status: CheckStatus | "all") => void;
}) {
  const order: CheckStatus[] = ["error", "warning", "info", "success"];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {order.map((status) => {
        const { icon: Icon, label, textClass } = STATUS_CONFIG[status];
        const isActive = activeFilter === status;
        return (
          <button
            type="button"
            key={status}
            aria-pressed={isActive}
            onClick={() => onSelectFilter(isActive ? "all" : status)}
            className={cn(
              "p-4 rounded-xl border bg-card shadow-sm cursor-pointer text-start transition-all duration-200",
              isActive
                ? "ring-2 ring-primary border-transparent shadow-md"
                : "border-border hover:border-border/80"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">{label}</span>
              <Icon className={cn("size-4", textClass)} />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
