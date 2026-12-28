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

      const endpoint = `${STREAM_BASE_URL}/api/v1/audit/stream?url=${encodeURIComponent(trimmedUrl)}`;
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
