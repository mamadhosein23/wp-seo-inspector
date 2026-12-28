export const CHECK_STATUSES = ["success", "warning", "error", "info"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];
// اجازه‌ی وضعیت سفارشی از بک‌اند، همراه با autocomplete برای مقادیر شناخته‌شده
export type AnyCheckStatus = CheckStatus | (string & {});

export const CHECK_CATEGORIES = [
  "technical",
  "content",
  "indexing",
  "performance",
  "schema",
  "security",
] as const;
export type CheckCategory = (typeof CHECK_CATEGORIES)[number];
export type AnyCheckCategory = CheckCategory | (string & {});

export type Nullable<T> = T | null;

/**
 * Standard audit check keys with autocomplete support for arbitrary custom keys.
 */
export type KnownAuditCheckKey =
  | "http_status"
  | "response_time"
  | "title"
  | "meta_description"
  | "canonical"
  | "robots_meta"
  | "h1"
  | "h2"
  | "word_count"
  | "images_alt"
  | "internal_links"
  | "external_links"
  | "open_graph"
  | "structured_data"
  | "wordpress"
  | "content_type"
  | "ssl_status"
  | "mobile_friendly";

export type AuditCheckKey = KnownAuditCheckKey | (string & {});

/** Recursive JSON-compatible value (matches what JSON.parse / FastAPI actually return). */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type SeoCheckValue = JsonValue;

/**
 * Individual audit check representation matching FastAPI Pydantic schema and UI contract.
 */
export interface CheckItem {
  id: string;
  key: AuditCheckKey;
  title: string;
  category: AnyCheckCategory;
  status: AnyCheckStatus;
  value: SeoCheckValue;
  message: string;
  recommendation: Nullable<string>;
  score_impact: number;
}

/**
 * Open Graph metadata container.
 * `type` reserves `type` as a property name is legal in TS interfaces.
 */
export interface OpenGraphData {
  title?: Nullable<string>;
  description?: Nullable<string>;
  image?: Nullable<string>;
  url?: Nullable<string>;
  type?: Nullable<string>;
  site_name?: Nullable<string>;
  [key: string]: JsonValue | undefined;
}

/**
 * Summary metrics of checks grouped by resolution status.
 */
export interface AuditSummary {
  total: number;
  passed: number;
  warnings: number;
  errors: number;
  info: number;
}

/**
 * Complete audit report payload returned by the FastAPI engine.
 */
export interface AuditResponse {
  id: string;
  url: string;
  final_url: string;
  /** ISO 8601 string, e.g. "2026-12-28T12:00:00Z" */
  audit_timestamp: string;
  /** Normalized range: 0 - 100 */
  score: number;

  // Server & HTTP transport
  http_status_code: number;
  response_time_ms: number;
  content_type: string;
  server_header?: Nullable<string>;

  // Metadata & indexing directives
  title: Nullable<string>;
  meta_description: Nullable<string>;
  canonical: Nullable<string>;
  robots_meta: Nullable<string>;

  // Document hierarchy & content metrics
  h1_count: number;
  h2_count: number;
  word_count: number;

  // Asset validation
  total_images: number;
  images_without_alt: number;

  // Link profiling
  internal_links: number;
  external_links: number;

  // Technical, schema & CMS footprint
  has_open_graph: boolean;
  open_graph_data?: Nullable<OpenGraphData>;
  has_structured_data: boolean;
  structured_data_types: string[];
  is_wordpress: boolean;
  wp_version?: Nullable<string>;

  // Evaluated check collection
  checks: CheckItem[];

  /** Optional on older payloads; present when backend includes summary. */
  summary?: Nullable<AuditSummary>;
}

// Backward compatibility aliases
export type CheckResult = CheckItem;
export type AuditReport = AuditResponse;

// Type guards (handy for narrowing the loose string unions at runtime)
export const isCheckStatus = (v: string): v is CheckStatus =>
  (CHECK_STATUSES as readonly string[]).includes(v);

export const isCheckCategory = (v: string): v is CheckCategory =>
  (CHECK_CATEGORIES as readonly string[]).includes(v);
