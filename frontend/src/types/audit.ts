
export const CHECK_STATUSES = [
  "success",
  "warning",
  "error",
  "info",
] as const;

export type CheckStatus = (typeof CHECK_STATUSES)[number];

/**
 * Supports known check statuses while allowing custom backend values.
 */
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

/**
 * Supports known check categories while allowing custom backend values.
 */
export type AnyCheckCategory = CheckCategory | (string & {});

export type Nullable<T> = T | null;

/**
 * Standard audit check keys with autocomplete support for custom keys.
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

/**
 * Recursive JSON-compatible value matching JSON.parse and FastAPI responses.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type SeoCheckValue = JsonValue;

/**
 * Represents an individual SEO audit check.
 * Matches the FastAPI Pydantic schema and frontend UI contract.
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
 * Contains Open Graph metadata extracted from the audited page.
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
 * Contains aggregated audit results grouped by status.
 */
export interface AuditSummary {
  total: number;
  passed: number;
  warnings: number;
  errors: number;
  info: number;
}

/**
 * Represents the complete SEO audit response returned by FastAPI.
 */
export interface AuditResponse {
  id: string;
  url: string;
  final_url: string;

  /** ISO 8601 timestamp, e.g. "2026-12-28T12:00:00Z". */
  audit_timestamp: string;

  /** Normalized SEO score ranging from 0 to 100. */
  score: number;

  // Server and HTTP transport
  http_status_code: number;
  response_time_ms: number;
  content_type: string;
  server_header?: Nullable<string>;

  // Metadata and indexing directives
  title: Nullable<string>;
  meta_description: Nullable<string>;
  canonical: Nullable<string>;
  robots_meta: Nullable<string>;

  // Document hierarchy and content metrics
  h1_count: number;
  h2_count: number;
  word_count: number;

  // Image and asset validation
  total_images: number;
  images_without_alt: number;

  // Internal and external link profiling
  internal_links: number;
  external_links: number;

  // Technical SEO, structured data, and CMS information
  has_open_graph: boolean;
  open_graph_data?: Nullable<OpenGraphData>;
  has_structured_data: boolean;
  structured_data_types: string[];
  is_wordpress: boolean;
  wp_version?: Nullable<string>;

  // Evaluated SEO checks
  checks: CheckItem[];

  /** Optional summary for backward compatibility with older API responses. */
  summary?: Nullable<AuditSummary>;
}

/**
 * Backward-compatible type aliases.
 */
export type CheckResult = CheckItem;
export type AuditReport = AuditResponse;

/**
 * Checks whether a value is a supported built-in check status.
 */
export const isCheckStatus = (value: string): value is CheckStatus =>
  (CHECK_STATUSES as readonly string[]).includes(value);

/**
 * Checks whether a value is a supported built-in check category.
 */
export const isCheckCategory = (value: string): value is CheckCategory =>
  (CHECK_CATEGORIES as readonly string[]).includes(value);
