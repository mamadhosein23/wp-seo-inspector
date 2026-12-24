"use client";

import React, {
  useState,
  useMemo,
  useId,
  memo,
  useEffect,
  useRef,
  useCallback,
  useDeferredValue,
} from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  Download,
  Copy,
  Check,
  BarChart3,
  Clock,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";
import type {
  AuditReport,
  CheckResult,
  CheckStatus,
  CheckCategory,
} from "@/types/audit";

interface AuditDashboardProps {
  result: AuditReport;
  className?: string;
}

interface StatusMeta {
  icon: LucideIcon;
  label: string;
  badgeClass: string;
  borderClass: string;
  textClass: string;
}

const PAGE_SIZE = 20;

const STATUS_CONFIG: Record<CheckStatus, StatusMeta> = {
  fail: {
    icon: XCircle,
    label: "بحرانی",
    badgeClass: "bg-destructive/10 text-destructive border-destructive/20",
    borderClass: "border-s-destructive",
    textClass: "text-destructive",
  },
  warning: {
    icon: AlertTriangle,
    label: "هشدار",
    badgeClass:
      "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    borderClass: "border-s-amber-500",
    textClass: "text-amber-500",
  },
  info: {
    icon: Info,
    label: "سیگنال",
    badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
    borderClass: "border-s-sky-500",
    textClass: "text-sky-500",
  },
  pass: {
    icon: CheckCircle2,
    label: "پاس‌شده",
    badgeClass:
      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    borderClass: "border-s-emerald-500",
    textClass: "text-emerald-500",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  technical: "سئوی تکنیکال",
  indexing: "ایندکس‌پذیری و ربات‌ها",
  structured_data: "داده‌های ساختاریافته (Schema)",
  performance: "کارایی و سرعت",
  wordpress: "سیگنال‌های وردپرس",
  content: "محتوا و هدینگ‌ها",
};

const STATUS_SEVERITY_ORDER: Record<CheckStatus, number> = {
  fail: 1,
  warning: 2,
  info: 3,
  pass: 4,
};

const badgeVariants = cva(
  "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border transition-colors",
  {
    variants: {
      status: {
        fail: STATUS_CONFIG.fail.badgeClass,
        warning: STATUS_CONFIG.warning.badgeClass,
        info: STATUS_CONFIG.info.badgeClass,
        pass: STATUS_CONFIG.pass.badgeClass,
      },
    },
    defaultVariants: { status: "info" },
  }
);

/* ---------------- Helpers ---------------- */

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ|ة/g, "ه")
    .replace(/\u200c/g, " ")
    .trim();
}

function getCategoryLabel(category: CheckCategory | string | undefined): string {
  if (!category) return "";
  return CATEGORY_LABELS[category] ?? category;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!navigator.clipboard || !window.isSecureContext) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function compareNames(a: string, b: string): number {
  const locale = /[\u0600-\u06FF]/.test(a + b) ? "fa" : "en";
  return a.localeCompare(b, locale, { sensitivity: "base" });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(checks: CheckResult[]): string {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["id", "name", "category", "status", "score_impact", "message", "recommendation"]
      .map(esc)
      .join(","),
    ...checks.map((c) =>
      [
        c.id,
        c.name,
        getCategoryLabel(c.category),
        STATUS_CONFIG[c.status]?.label ?? c.status,
        c.score_impact ?? 0,
        c.message,
        c.recommendation ?? "",
      ]
        .map(esc)
        .join(",")
    ),
  ];
  // BOM برای بازشدن درست فارسی در Excel
  return "\uFEFF" + rows.join("\n");
}

/* ---------------- ScoreGauge ---------------- */

const ScoreGauge = memo(function ScoreGauge({ score = 0 }: { score: number }) {
  const gradientId = useId().replace(/:/g, "");

  const safeScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));

  const size = 130;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safeScore / 100);

  const strokeColor =
    safeScore >= 85
      ? "hsl(var(--success))"
      : safeScore >= 50
        ? "hsl(38 92% 50%)"
        : "hsl(var(--destructive))";

  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      role="progressbar"
      aria-valuenow={safeScore}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`امتیاز کل سلامت سئو: ${safeScore} از ۱۰۰`}
    >
      <svg className="-rotate-90" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={strokeColor} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity={0.6} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={strokeWidth} className="fill-none stroke-muted" />
        <circle
          cx={size / 2} cy={size / 2} r={radius} strokeWidth={strokeWidth}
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
  const order: CheckStatus[] = ["fail", "warning", "info", "pass"];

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
              <span className="text-2xl font-black tabular-nums text-foreground">{counts[status] ?? 0}</span>
              <span className="text-[11px] text-muted-foreground">مورد</span>
            </div>
          </button>
        );
      })}
    </div>
  );
});

/* ---------------- CheckRow ---------------- */

const CheckRow = memo(function CheckRow({ check }: { check: CheckResult }) {
  const [isOpen, setIsOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "success" | "error">("idle");

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentId = useId().replace(/:/g, "");

  const meta = STATUS_CONFIG[check.status] ?? STATUS_CONFIG.info;
  const Icon = meta.icon;
  const categoryName = getCategoryLabel(check.category);

  const content = useMemo(
    () =>
      `[${meta.label}] ${check.name}\nدسته: ${categoryName}\nپیام: ${check.message}` +
      (check.recommendation ? `\nتوصیه فنی: ${check.recommendation}` : ""),
    [check, meta.label, categoryName]
  );

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  const handleCopy = useCallback(async () => {
    const ok = await copyToClipboard(content);
    setCopyState(ok ? "success" : "error");
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setCopyState("idle"), 2000);
  }, [content]);

  return (
    <article
      className={cn(
        "rounded-xl border border-border border-s-[5px] bg-card text-card-foreground shadow-sm transition-all duration-200",
        meta.borderClass
      )}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-muted/60 shrink-0">
              <Icon className={cn("size-5", meta.textClass)} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-foreground truncate">{check.name}</h3>
              {categoryName && (
                <span className="text-xs text-muted-foreground">دسته: {categoryName}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            {check.score_impact > 0 && (
              <span className="px-2 py-0.5 rounded bg-muted text-xs font-mono font-medium text-foreground">
                -{check.score_impact} نمره
              </span>
            )}
            <span className={badgeVariants({ status: check.status })}>{meta.label}</span>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{check.message}</p>

        {check.recommendation && (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={contentId}
              onClick={() => setIsOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <span>{isOpen ? "بستن راهکار" : "نمایش دستورالعمل بهینه‌سازی"}</span>
              {isOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>

            {isOpen && (
              <div
                id={contentId}
                className="mt-2.5 p-3.5 rounded-lg bg-secondary/50 border border-border text-xs leading-relaxed text-foreground"
              >
                <span className="font-bold block mb-1">اقدام پیشنهادی:</span>
                {check.recommendation}
              </div>
            )}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="font-mono text-muted-foreground/80">شناسه: {check.id}</span>
          <button
            type="button"
            onClick={handleCopy}
            aria-live="polite"
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
          >
            {copyState === "success" ? (
              <>
                <Check className="size-3 text-emerald-500" />
                <span className="text-emerald-500">کپی شد</span>
              </>
            ) : copyState === "error" ? (
              <>
                <AlertTriangle className="size-3 text-destructive" />
                <span className="text-destructive">کپی ناموفق بود</span>
              </>
            ) : (
              <>
                <Copy className="size-3" />
                <span>کپی گزارش</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
});

/* ---------------- AuditDashboard ---------------- */

export function AuditDashboard({ result, className }: AuditDashboardProps) {
  const [filterStatus, setFilterStatus] = useState<CheckStatus | "all">("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"severity" | "alphabet">("severity");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const deferredQuery = useDeferredValue(searchQuery);

  const checks = useMemo(() => result?.checks ?? [], [result?.checks]);

  const counts = useMemo(() => {
    const acc: Record<CheckStatus, number> = { fail: 0, warning: 0, info: 0, pass: 0 };
    for (const c of checks) if (acc[c.status] !== undefined) acc[c.status] += 1;
    return acc;
  }, [checks]);

  const totalScoreImpact = useMemo(
    () => checks.reduce((sum, c) => sum + (c.score_impact > 0 ? c.score_impact : 0), 0),
    [checks]
  );

  const categories = useMemo(() => {
    const uniq = new Map<string, string>();
    for (const c of checks) {
      const key = String(c.category ?? "");
      if (key && !uniq.has(key)) uniq.set(key, getCategoryLabel(key));
    }
    return [...uniq.entries()].map(([value, label]) => ({ value, label }));
  }, [checks]);

  const filteredChecks = useMemo(() => {
    const query = normalizeSearchText(deferredQuery);

    return checks
      .filter((check) => {
        if (filterStatus !== "all" && check.status !== filterStatus) return false;
        if (filterCategory !== "all" && String(check.category ?? "") !== filterCategory) return false;
        if (!query) return true;

        return (
          normalizeSearchText(check.name).includes(query) ||
          normalizeSearchText(check.message).includes(query) ||
          normalizeSearchText(getCategoryLabel(check.category)).includes(query) ||
          normalizeSearchText(check.recommendation ?? "").includes(query)
        );
      })
      .slice()
      .sort((a, b) => {
        if (sortOrder === "severity") {
          const diff =
            (STATUS_SEVERITY_ORDER[a.status] ?? 99) - (STATUS_SEVERITY_ORDER[b.status] ?? 99);
          if (diff !== 0) return diff;

          // در شدت یکسان: جریمه نمره بیشتر اول
          const impactDiff = (b.score_impact ?? 0) - (a.score_impact ?? 0);
          if (impactDiff !== 0) return impactDiff;
        }
        return compareNames(a.name, b.name);
      });
  }, [checks, filterStatus, filterCategory, deferredQuery, sortOrder]);

  const visibleChecks = useMemo(
    () => filteredChecks.slice(0, visibleCount),
    [filteredChecks, visibleCount]
  );

  const hasActiveFilters =
    filterStatus !== "all" || filterCategory !== "all" || searchQuery.trim() !== "";

  const resetFilters = useCallback(() => {
    setFilterStatus("all");
    setFilterCategory("all");
    setSearchQuery("");
  }, []);

  // ریست نمایش تدریجی هنگام تغییر فیلتر/جستجو
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filterStatus, filterCategory, deferredQuery, sortOrder]);

  const handleExportJSON = useCallback(() => {
    downloadBlob(
      new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
      `audit-report-${new Date().toISOString().slice(0, 10)}.json`
    );
  }, [result]);

  const handleExportCSV = useCallback(() => {
    downloadBlob(
      new Blob([toCsv(filteredChecks)], { type: "text/csv;charset=utf-8" }),
      `audit-report-${new Date().toISOString().slice(0, 10)}.csv`
    );
  }, [filteredChecks]);

  const hasChecks = checks.length > 0;

  return (
    <section dir="rtl" className={cn("w-full max-w-5xl mx-auto space-y-6 text-start", className)}>
      {/* Header */}
      <div className="p-6 sm:p-8 rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-3 w-full sm:w-auto min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
              <BarChart3 className="size-3.5" />
              <span>نتیجه ارزیابی سلامت تکنیکال</span>
              {totalScoreImpact > 0 && (
                <span className="font-mono">−{totalScoreImpact} نمره</span>
              )}
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl font-black text-foreground">گزارش ممیزی سورس</h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pt-1 min-w-0">
                <span className="inline-flex max-w-full items-center gap-1 font-mono" dir="ltr">
                  <ExternalLink className="size-3 shrink-0" />
                  {result?.url ? (
                    <a
                      href={result.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={result.url}
                      className="truncate hover:text-foreground hover:underline"
                    >
                      {result.url}
                    </a>
                  ) : (
                    <span className="truncate">—</span>
                  )}
                </span>

                <span aria-hidden="true">•</span>
                <span className="flex items-center gap-1">
                  <Clock className="size-3" />
                  {result?.execution_time_ms != null ? `${result.execution_time_ms} میلی‌ثانیه` : "—"}
                </span>
                <span aria-hidden="true">•</span>
                <span>کد وضعیت HTTP: {result?.status_code ?? "—"}</span>
                <span aria-hidden="true">•</span>
                <span>{checks.length} آزمون</span>
              </div>
            </div>
          </div>

          <div className="shrink-0">
            <ScoreGauge score={result?.final_score ?? 0} />
          </div>
        </div>
      </div>

      {!hasChecks ? (
        <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border border-dashed border-border bg-card">
          <Layers className="size-12 text-muted-foreground/50 mb-4" />
          <h2 className="text-base font-bold text-foreground">داده‌ای برای نمایش وجود ندارد</h2>
          <p className="text-sm text-muted-foreground mt-1">هیچ آزمونی در خروجی پاسخ یافت نشد.</p>
        </div>
      ) : (
        <>
          <SummaryMetrics counts={counts} activeFilter={filterStatus} onSelectFilter={setFilterStatus} />

          {/* Toolbar */}
          <div className="flex flex-col gap-3 p-2 bg-card rounded-xl border border-border">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در آزمون‌ها، خطاها و توصیه‌ها..."
                  aria-label="جستجو در آزمون‌ها"
                  className="w-full ps-9 pe-4 py-2 text-sm rounded-lg bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-ring text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="فیلتر دسته‌بندی"
                  className="py-1.5 px-3 text-xs font-medium rounded-lg border border-input bg-background hover:bg-accent transition-colors cursor-pointer focus:outline-none"
                >
                  <option value="all">همه دسته‌ها</option>
                  {categories.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setSortOrder((p) => (p === "severity" ? "alphabet" : "severity"))}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-lg border border-input bg-background hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="size-3.5" />
                  <span>{sortOrder === "severity" ? "شدت خطا" : "الفبا"}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
              <div className="flex items-center gap-3 text-xs text-muted-foreground px-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <SlidersHorizontal className="size-3.5" />
                  <span>
                    نمایش {visibleChecks.length} از {filteredChecks.length} نتیجه
                  </span>
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
                  >
                    <RotateCcw className="size-3" />
                    پاک‌کردن فیلترها
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 px-1">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  title="دانلود CSV نتایج فیلترشده"
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-lg border border-input bg-background hover:bg-accent transition-colors cursor-pointer"
                >
                  <Download className="size-3.5" />
                  <span>CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportJSON}
                  title="دانلود کل خروجی JSON"
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-xs cursor-pointer"
                >
                  <Download className="size-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="space-y-3">
            {visibleChecks.length > 0 ? (
              <>
                {visibleChecks.map((check) => (
                  <CheckRow key={check.id} check={check} />
                ))}

                {visibleCount < filteredChecks.length && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      className="inline-flex items-center gap-1.5 py-2 px-5 text-xs font-semibold rounded-lg border border-input bg-card hover:bg-accent transition-colors shadow-sm cursor-pointer"
                    >
                      نمایش بیشتر
                      <span className="text-muted-foreground font-normal">
                        ({filteredChecks.length - visibleCount} مورد باقی مانده)
                      </span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="p-8 text-center rounded-xl border border-border bg-card text-sm text-muted-foreground">
                هیچ آزمونی مطابق با فیلتر یا عبارت جستجوی وارد شده پیدا نشد.
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="block mx-auto mt-3 text-primary font-semibold hover:underline cursor-pointer"
                  >
                    پاک‌کردن فیلترها
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default AuditDashboard;
