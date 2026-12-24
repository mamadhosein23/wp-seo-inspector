"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import {
  Loader2,
  Search,
  History,
  AlertCircle,
  Globe,
} from "lucide-react";
import type { AuditResponse } from "@/types/audit";

interface UrlFormProps {
  onAuditStart: () => void;
  onAuditComplete: (result: AuditResponse) => void;
  onError: (message: string) => void;
}

const STORAGE_KEY = "recent_audit_urls";
const MAX_HISTORY = 5;

function isValidUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // اگر کاربر پروتکل اشتباه/ناقص وارد کرده باشد، به‌جای https:// اضافه‌کردن کورکورانه، آن را اصلاح می‌کنیم
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

function readHistory(): string[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item): item is string => typeof item === "string")
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function persistHistory(urls: string[]): void {
  try {
    if (urls.length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(urls));
    }
  } catch {
    // Private mode / quota exceeded
  }
}

export default function UrlForm({
  onAuditStart,
  onAuditComplete,
  onError,
}: UrlFormProps) {
  const [url, setUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [recentUrls, setRecentUrls] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // خواندن تاریخچه فقط در کلاینت
  useEffect(() => {
    setRecentUrls(readHistory());
  }, []);

  // بستن با کلیک بیرون
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowHistory(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // لغو درخواست هنگام unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const saveToHistory = useCallback((newUrl: string) => {
    setRecentUrls((prev) => {
      const updated = [
        newUrl,
        ...prev.filter((item) => item !== newUrl),
      ].slice(0, MAX_HISTORY);

      persistHistory(updated);
      return updated;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setRecentUrls([]);
    persistHistory([]);
    setShowHistory(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  }, []);

  const selectHistoryItem = useCallback(
    (item: string) => {
      setUrl(item);
      setShowHistory(false);
      setActiveIndex(-1);

      // runAudit در پایین تعریف شده و با hoisting تابع مرجع می‌گیرد؛
      // برای جلوگیری از وابستگی چرخه‌ای، اجرا در هندلر جدا انجام می‌شود.
      // اینجا فقط مقدار را پر می‌کنیم و submit دستی صدا زده می‌شود:
      // (به runAuditRef در صورت نیاز به اجرای فوری مراجعه کنید)
    },
    []
  );

  const runAudit = useCallback(
    async (targetUrl: string) => {
      const cleanUrl = normalizeUrl(targetUrl);
      if (!cleanUrl) return;

      if (!isValidUrl(cleanUrl)) {
        setLocalError(
          "نشانی وارد شده معتبر نیست. لطفاً یک URL با ساختار صحیح وارد کنید."
        );
        inputRef.current?.focus();
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLocalError(null);
      setIsLoading(true);
      setShowHistory(false);
      setActiveIndex(-1);
      onAuditStart();

      try {
        const res = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: cleanUrl }),
          signal: controller.signal,
        });

        const contentType = res.headers.get("content-type") ?? "";
        const isJson = contentType.includes("application/json");

        let data: AuditResponse | { detail?: string } | null = null;
        if (isJson) {
          data = (await res.json()) as AuditResponse | { detail?: string };
        }

        if (!res.ok) {
          const detail =
            data && "detail" in data && typeof data.detail === "string"
              ? data.detail
              : `خطای سرور با وضعیت ${res.status}`;
          throw new Error(detail);
        }

        if (!data) {
          throw new Error("پاسخ سرور خالی یا نامعتبر است.");
        }

        saveToHistory(cleanUrl);
        onAuditComplete(data as AuditResponse);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        const msg =
          err instanceof Error
            ? err.message
            : "خطای نامشخصی در برقراری ارتباط رخ داد.";
        onError(msg);
      } finally {
        // فقط اگر این کنترلر هنوز کنترلر فعلی باشد، loading را خاموش کن
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          abortControllerRef.current = null;
        }
      }
    },
    [onAuditStart, onAuditComplete, onError, saveToHistory]
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // اگر آیتم تاریخچه با کیبورد انتخاب شده باشد، همان را اجرا کن
    if (showHistory && activeIndex >= 0 && recentUrls[activeIndex]) {
      const selected = recentUrls[activeIndex];
      setUrl(selected);
      void runAudit(selected);
      return;
    }

    void runAudit(url);
  };

  const handleHistoryClick = (item: string) => {
    setUrl(item);
    setShowHistory(false);
    setActiveIndex(-1);
    void runAudit(item);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showHistory || recentUrls.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev < recentUrls.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : recentUrls.length - 1
      );
    } else if (e.key === "Escape") {
      setShowHistory(false);
      setActiveIndex(-1);
    }
  };

  const historyOpen = showHistory && recentUrls.length > 0;

  return (
    <div ref={containerRef} className="relative w-full max-w-3xl mx-auto">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <div className="relative w-full">
          <div className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-muted-foreground">
            <Globe className="size-5" />
          </div>

          <input
            ref={inputRef}
            type="text"
            dir="ltr"
            value={url}
            disabled={isLoading}
            aria-label="URL to audit"
            aria-expanded={historyOpen}
            aria-controls="recent-urls-list"
            {...(activeIndex >= 0
              ? { "aria-activedescendant": `recent-url-${activeIndex}` }
              : {})}
            role="combobox"
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            onFocus={() => {
              if (recentUrls.length > 0) {
                setShowHistory(true);
              }
            }}
            onChange={(e) => {
              setUrl(e.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="https://example.com"
            className="w-full rounded-2xl border border-border bg-card/80 py-4 pe-32 ps-12 text-sm text-foreground shadow-sm backdrop-blur-md transition-all placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={isLoading || !url.trim()}
            className="absolute end-2 inset-y-2 flex items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>در حال تحلیل...</span>
              </>
            ) : (
              <>
                <Search className="size-4" />
                <span>شروع ممیزی</span>
              </>
            )}
          </button>
        </div>
      </form>

      {localError && (
        <div
          role="alert"
          className="mt-2 flex items-center gap-2 text-xs text-destructive"
        >
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {historyOpen && (
        <div
          role="region"
          aria-label="Recent audit URLs"
          className="absolute z-50 mt-2 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg backdrop-blur-xl"
        >
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-2 text-xs font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <History className="size-3.5" />
              نشانی‌های اخیر
            </span>
            <button
              type="button"
              onClick={clearHistory}
              className="text-[11px] text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
            >
              پاک کردن تاریخچه
            </button>
          </div>

          <ul
            id="recent-urls-list"
            role="listbox"
            className="divide-y divide-border/40"
          >
            {recentUrls.map((item, index) => {
              const isActive = index === activeIndex;
              return (
                <li
                  key={item}
                  id={`recent-url-${index}`}
                  role="option"
                  aria-selected={isActive}
                >
                  <button
                    type="button"
                    dir="ltr"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleHistoryClick(item)}
                    className={`w-full px-4 py-2.5 text-start font-mono text-xs text-foreground transition-colors truncate cursor-pointer ${
                      isActive ? "bg-muted/70" : "hover:bg-muted/50"
                    }`}
                  >
                    {item}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
