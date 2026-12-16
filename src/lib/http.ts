import type { z } from "zod";
import {
  DEFAULT_UPSTREAM_HTTP_MAX_RETRIES,
  DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS,
} from "./env";

export const DEFAULT_HTTP_TIMEOUT_MS = DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS;
export const DEFAULT_HTTP_MAX_RETRIES = DEFAULT_UPSTREAM_HTTP_MAX_RETRIES;
export const DEFAULT_HTTP_BASE_DELAY_MS = 300;
export const DEFAULT_HTTP_MAX_RETRY_DELAY_MS = 10_000;

const MAX_RESPONSE_SNIPPET_LENGTH = 500;
const SENSITIVE_QUERY_PARAM_PATTERN =
  /(token|key|secret|password|passwd|auth|signature|sig)/i;

const IDEMPOTENT_METHODS = new Set<HttpMethod>([
  "GET",
  "HEAD",
  "OPTIONS",
  "PUT",
  "DELETE",
]);

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams = Readonly<Record<string, QueryParamValue>>;

export type HttpErrorCode =
  | "HTTP_TIMEOUT"
  | "HTTP_ABORTED"
  | "HTTP_NETWORK_ERROR"
  | "HTTP_STATUS_ERROR"
  | "HTTP_INVALID_JSON"
  | "HTTP_SCHEMA_ERROR";

export interface HttpSchemaIssue {
  path: string;
  message: string;
}

export interface HttpErrorDetails {
  code: HttpErrorCode;
  message: string;
  url: string;
  method: HttpMethod;
  attempts: number;
  elapsedMs: number;
  retryable: boolean;
  status?: number;
  statusText?: string;
  retryAfterMs?: number;
  responseBodySnippet?: string;
  cause?: unknown;
}

/**
 * Base structured error for all upstream HTTP client failures.
 * Always stores a credential-redacted URL and safe metadata.
 */
export class HttpError extends Error {
  readonly code: HttpErrorCode;
  readonly url: string;
  readonly method: HttpMethod;
  readonly attempts: number;
  readonly elapsedMs: number;
  readonly retryable: boolean;
  readonly status?: number;
  readonly statusText?: string;
  readonly retryAfterMs?: number;
  readonly responseBodySnippet?: string;

  constructor(details: HttpErrorDetails) {
    super(details.message, details.cause !== undefined ? { cause: details.cause } : undefined);
    this.name = "HttpError";
    this.code = details.code;
    this.url = details.url;
    this.method = details.method;
    this.attempts = details.attempts;
    this.elapsedMs = details.elapsedMs;
    this.retryable = details.retryable;
    this.status = details.status;
    this.statusText = details.statusText;
    this.retryAfterMs = details.retryAfterMs;
    this.responseBodySnippet = details.responseBodySnippet;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toJSON(): {
    name: string;
    code: HttpErrorCode;
    message: string;
    url: string;
    method: HttpMethod;
    attempts: number;
    elapsedMs: number;
    retryable: boolean;
    status?: number;
    statusText?: string;
    retryAfterMs?: number;
    responseBodySnippet?: string;
  } {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      url: this.url,
      method: this.method,
      attempts: this.attempts,
      elapsedMs: this.elapsedMs,
      retryable: this.retryable,
      ...(this.status !== undefined ? { status: this.status } : {}),
      ...(this.statusText !== undefined ? { statusText: this.statusText } : {}),
      ...(this.retryAfterMs !== undefined ? { retryAfterMs: this.retryAfterMs } : {}),
      ...(this.responseBodySnippet !== undefined
        ? { responseBodySnippet: this.responseBodySnippet }
        : {}),
    };
  }
}

export class HttpTimeoutError extends HttpError {
  readonly timeoutMs: number;

  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "retryable"> & {
      timeoutMs: number;
    },
  ) {
    super({
      ...details,
      code: "HTTP_TIMEOUT",
      retryable: true,
      message: `${details.method} ${details.url} timed out after ${details.timeoutMs}ms (attempt ${details.attempts})`,
    });
    this.name = "HttpTimeoutError";
    this.timeoutMs = details.timeoutMs;
  }
}

export class HttpAbortError extends HttpError {
  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "retryable">,
  ) {
    super({
      ...details,
      code: "HTTP_ABORTED",
      retryable: false,
      message: `${details.method} ${details.url} was aborted by caller signal`,
    });
    this.name = "HttpAbortError";
  }
}

export class HttpNetworkError extends HttpError {
  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "retryable">,
  ) {
    const causeMsg =
      details.cause instanceof Error && details.cause.message
        ? `: ${details.cause.message}`
        : "";
    super({
      ...details,
      code: "HTTP_NETWORK_ERROR",
      retryable: true,
      message: `${details.method} ${details.url} network error${causeMsg}`,
    });
    this.name = "HttpNetworkError";
  }
}

export class HttpStatusError extends HttpError {
  declare readonly status: number;
  declare readonly statusText: string;

  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "status" | "statusText"> & {
      status: number;
      statusText: string;
    },
  ) {
    const statusLabel = details.statusText
      ? `${details.status} ${details.statusText}`
      : String(details.status);
    super({
      ...details,
      code: "HTTP_STATUS_ERROR",
      message: `${details.method} ${details.url} failed with HTTP ${statusLabel}`,
    });
    this.name = "HttpStatusError";
  }
}

export class HttpInvalidJsonError extends HttpError {
  declare readonly status: number;

  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "retryable" | "status"> & {
      status: number;
    },
  ) {
    super({
      ...details,
      code: "HTTP_INVALID_JSON",
      retryable: false,
      message: `${details.method} ${details.url} returned invalid JSON (HTTP ${details.status})`,
    });
    this.name = "HttpInvalidJsonError";
  }
}

export class HttpSchemaError extends HttpError {
  declare readonly status: number;
  readonly issues: readonly HttpSchemaIssue[];

  constructor(
    details: Omit<HttpErrorDetails, "code" | "message" | "retryable" | "status"> & {
      status: number;
      issues: readonly HttpSchemaIssue[];
    },
  ) {
    const issueSummary = details.issues
      .slice(0, 5)
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join("; ");
    super({
      ...details,
      code: "HTTP_SCHEMA_ERROR",
      retryable: false,
      message: `${details.method} ${details.url} failed response schema validation${issueSummary ? ` (${issueSummary})` : ""}`,
    });
    this.name = "HttpSchemaError";
    this.issues = Object.freeze([...details.issues]);
  }
}

export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError;
}

export function isRetryableHttpError(error: unknown): boolean {
  return isHttpError(error) && error.retryable;
}

// --- URL & Header Utilities ---

/**
 * Strips credentials and redacts sensitive query params (API keys, tokens,
 * secrets) so URLs can be logged or included in structured errors safely.
 */
export function sanitizeUrlForLogs(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = "";
    parsed.password = "";

    const keys = Array.from(new Set(parsed.searchParams.keys()));
    for (const key of keys) {
      if (SENSITIVE_QUERY_PARAM_PATTERN.test(key)) {
        parsed.searchParams.set(key, "REDACTED");
      }
    }

    return parsed.toString();
  } catch {
    return "[invalid-url]";
  }
}

/**
 * Joins a base URL with a relative path (preserving path prefixes like `/v3.0`)
 * or accepts a full absolute HTTP(S) URL, then appends defined query parameters.
 */
export function buildRequestUrl(
  baseOrUrl: string,
  path?: string,
  query?: QueryParams,
): string {
  let combined: string;

  if (path && /^https?:\/\//i.test(path)) {
    combined = path;
  } else if (path && path.trim().length > 0) {
    const normalizedBase = baseOrUrl.trim().replace(/\/+$/, "");
    const normalizedPath = path.trim().replace(/^\/+/, "");
    combined = `${normalizedBase}/${normalizedPath}`;
  } else {
    combined = baseOrUrl.trim();
  }

  let parsed: URL;
  try {
    parsed = new URL(combined);
  } catch {
    throw new Error("Invalid upstream request URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Upstream request URL must use http:// or https:// (received ${parsed.protocol}).`,
    );
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }
      parsed.searchParams.set(key, String(value));
    }
  }

  return parsed.toString();
}

/**
 * Parses an HTTP `Retry-After` header (either integer delta-seconds or an
 * HTTP-date timestamp) into milliseconds, returning `undefined` if absent or invalid.
 */
export function parseRetryAfterMs(
  headerValue: string | null,
  nowMs: number = Date.now(),
): number | undefined {
  if (!headerValue) {
    return undefined;
  }

  const trimmed = headerValue.trim();
  if (!trimmed) {
    return undefined;
  }

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(0, seconds * 1_000) : undefined;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (Number.isNaN(parsedDateMs)) {
    return undefined;
  }

  return Math.max(0, parsedDateMs - nowMs);
}

/**
 * Computes exponential backoff delay with equal jitter, honoring `Retry-After`
 * when present while clamping all delays to `maxRetryDelayMs`.
 */
export function computeBackoffDelayMs(
  attempt: number,
  options?: {
    baseDelayMs?: number;
    maxRetryDelayMs?: number;
    retryAfterMs?: number;
    random?: () => number;
  },
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const baseDelayMs = Math.max(0, options?.baseDelayMs ?? DEFAULT_HTTP_BASE_DELAY_MS);
  const maxRetryDelayMs = Math.max(
    0,
    options?.maxRetryDelayMs ?? DEFAULT_HTTP_MAX_RETRY_DELAY_MS,
  );

  if (options?.retryAfterMs !== undefined && Number.isFinite(options.retryAfterMs)) {
    return Math.min(maxRetryDelayMs, Math.max(0, Math.round(options.retryAfterMs)));
  }

  if (baseDelayMs === 0 || maxRetryDelayMs === 0) {
    return 0;
  }

  const exponentialCap = Math.min(
    maxRetryDelayMs,
    baseDelayMs * 2 ** (safeAttempt - 1),
  );
  const rawRand = options?.random ? options.random() : Math.random();
  const clampedRand = Math.min(1, Math.max(0, rawRand));
  const half = exponentialCap / 2;
  return Math.round(half + clampedRand * half);
}

export function isDefaultRetryableStatus(status: number): boolean {
  if (status === 408 || status === 429) {
    return true;
  }
  return status >= 500 && status <= 599 && status !== 501;
}

// --- Request & Client Types ---

export interface HttpRetryInfo {
  url: string;
  method: HttpMethod;
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  reason: HttpErrorCode;
  status?: number;
  error: HttpError;
}

export interface HttpRequestOptions<T = unknown> {
  method?: HttpMethod;
  headers?: HeadersInit;
  query?: QueryParams;
  body?: BodyInit | Record<string, unknown> | readonly unknown[];
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryDelayMs?: number;
  retryNonIdempotent?: boolean;
  retryStatuses?: readonly number[];
  signal?: AbortSignal;
  schema?: z.ZodType<T>;
  cache?: RequestCache;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
  onRetry?: (info: HttpRetryInfo) => void;
}

export interface HttpRawResult {
  response: Response;
  status: number;
  headers: Headers;
  url: string;
  attempts: number;
  elapsedMs: number;
}

export interface HttpJsonResult<T> {
  data: T;
  status: number;
  headers: Headers;
  url: string;
  attempts: number;
  elapsedMs: number;
}

export interface HttpClientDefaults {
  baseUrl?: string;
  headers?: HeadersInit;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryDelayMs?: number;
  retryNonIdempotent?: boolean;
  retryStatuses?: readonly number[];
  cache?: RequestCache;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
  onRetry?: (info: HttpRetryInfo) => void;
}

export interface HttpClient {
  request(
    pathOrUrl: string,
    options?: HttpRequestOptions,
  ): Promise<HttpRawResult>;
  getJson<T = unknown>(
    pathOrUrl: string,
    options?: Omit<HttpRequestOptions<T>, "method" | "body">,
  ): Promise<HttpJsonResult<T>>;
  postJson<T = unknown>(
    pathOrUrl: string,
    body?: HttpRequestOptions<T>["body"],
    options?: Omit<HttpRequestOptions<T>, "method" | "body">,
  ): Promise<HttpJsonResult<T>>;
}

// --- Internal Helpers ---

function normalizeOptionsBounds(options: {
  timeoutMs: number;
  maxRetries: number;
  baseDelayMs: number;
  maxRetryDelayMs: number;
}): void {
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("HTTP timeoutMs must be a finite positive number.");
  }
  if (!Number.isInteger(options.maxRetries) || options.maxRetries < 0) {
    throw new Error("HTTP maxRetries must be a non-negative integer.");
  }
  if (!Number.isFinite(options.baseDelayMs) || options.baseDelayMs < 0) {
    throw new Error("HTTP baseDelayMs must be a finite non-negative number.");
  }
  if (!Number.isFinite(options.maxRetryDelayMs) || options.maxRetryDelayMs < 0) {
    throw new Error("HTTP maxRetryDelayMs must be a finite non-negative number.");
  }
}

function isPlainJsonBody(
  body: HttpRequestOptions["body"],
): body is Record<string, unknown> | readonly unknown[] {
  if (body === null || body === undefined || typeof body !== "object") {
    return false;
  }
  if (Array.isArray(body)) {
    return true;
  }
  const proto: unknown = Object.getPrototypeOf(body);
  return proto === Object.prototype || proto === null;
}

function prepareBodyAndHeaders(
  rawBody: HttpRequestOptions["body"],
  baseHeaders: HeadersInit | undefined,
  extraHeaders: HeadersInit | undefined,
  expectJson: boolean,
): { headers: Headers; body: BodyInit | undefined } {
  const headers = new Headers(baseHeaders);
  if (extraHeaders) {
    const overrides = new Headers(extraHeaders);
    overrides.forEach((value, key) => {
      headers.set(key, value);
    });
  }

  if (expectJson && !headers.has("accept")) {
    headers.set("accept", "application/json");
  }

  if (rawBody === undefined) {
    return { headers, body: undefined };
  }

  if (isPlainJsonBody(rawBody)) {
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    return { headers, body: JSON.stringify(rawBody) };
  }

  return { headers, body: rawBody };
}

function stripControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const isUnsafeControl =
      (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ||
      code === 0x7f;
    out += isUnsafeControl ? " " : raw[i];
  }
  return out;
}

function truncateSnippet(raw: string): string | undefined {
  const cleaned = stripControlChars(raw).trim();
  if (!cleaned) {
    return undefined;
  }
  if (cleaned.length <= MAX_RESPONSE_SNIPPET_LENGTH) {
    return cleaned;
  }
  return `${cleaned.slice(0, MAX_RESPONSE_SNIPPET_LENGTH)}...`;
}

async function readSafeSnippet(response: Response): Promise<string | undefined> {
  try {
    const text = await response.text();
    return truncateSnippet(text);
  } catch {
    return undefined;
  }
}

function cancelResponseBody(response: Response): void {
  try {
    if (response.body && !response.bodyUsed) {
      void response.body.cancel().catch(() => {});
    }
  } catch {
    // Ignore cancellation failures on synthetic/mock Response objects.
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new Error("Aborted"));
  }
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Aborted"));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isStatusRetryable(
  status: number,
  customStatuses?: readonly number[],
): boolean {
  if (customStatuses) {
    return customStatuses.includes(status);
  }
  return isDefaultRetryableStatus(status);
}

function canRetryMethod(
  method: HttpMethod,
  retryNonIdempotent: boolean,
): boolean {
  return retryNonIdempotent || IDEMPOTENT_METHODS.has(method);
}

// --- Core Execution Engine ---

interface ExecuteRequestResult<TResult> {
  result: TResult;
  attempts: number;
  elapsedMs: number;
}

async function executeWithRetry<TResult, TSchema = unknown>(
  rawUrl: string,
  options: HttpRequestOptions<TSchema>,
  expectJson: boolean,
  onSuccessResponse: (
    response: Response,
    context: {
      safeUrl: string;
      method: HttpMethod;
      attempt: number;
      elapsedMs: () => number;
    },
  ) => Promise<TResult>,
): Promise<ExecuteRequestResult<TResult>> {
  const method: HttpMethod = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_HTTP_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_HTTP_BASE_DELAY_MS;
  const maxRetryDelayMs =
    options.maxRetryDelayMs ?? DEFAULT_HTTP_MAX_RETRY_DELAY_MS;
  const retryNonIdempotent = options.retryNonIdempotent ?? false;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const sleepImpl = options.sleep ?? sleepWithAbort;
  const now = options.now ?? (() => Date.now());

  normalizeOptionsBounds({
    timeoutMs,
    maxRetries,
    baseDelayMs,
    maxRetryDelayMs,
  });

  if (typeof fetchImpl !== "function") {
    throw new Error("Global fetch is not available in this runtime.");
  }

  const finalUrl = buildRequestUrl(rawUrl, undefined, options.query);
  const safeUrl = sanitizeUrlForLogs(finalUrl);
  const { headers, body } = prepareBodyAndHeaders(
    options.body,
    undefined,
    options.headers,
    expectJson,
  );

  const startedAtMs = now();
  const elapsedMs = () => Math.max(0, now() - startedAtMs);
  const maxAttempts = maxRetries + 1;
  const methodAllowsRetry = canRetryMethod(method, retryNonIdempotent);

  if (options.signal?.aborted) {
    throw new HttpAbortError({
      url: safeUrl,
      method,
      attempts: 0,
      elapsedMs: elapsedMs(),
      cause: options.signal.reason,
    });
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const attemptController = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => {
      attemptController.abort(options.signal?.reason);
    };

    if (options.signal) {
      if (options.signal.aborted) {
        throw new HttpAbortError({
          url: safeUrl,
          method,
          attempts: attempt - 1,
          elapsedMs: elapsedMs(),
          cause: options.signal.reason,
        });
      }
      options.signal.addEventListener("abort", onCallerAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    let attemptError: HttpError | null = null;

    try {
      const response = await fetchImpl(finalUrl, {
        method,
        headers,
        body,
        cache: options.cache ?? "no-store",
        signal: attemptController.signal,
      });

      if (response.ok) {
        const result = await onSuccessResponse(response, {
          safeUrl,
          method,
          attempt,
          elapsedMs,
        });
        return {
          result,
          attempts: attempt,
          elapsedMs: elapsedMs(),
        };
      }

      const retryableStatus = isStatusRetryable(
        response.status,
        options.retryStatuses,
      );
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get("retry-after"),
        now(),
      );
      const willRetry =
        retryableStatus && methodAllowsRetry && attempt < maxAttempts;

      let responseBodySnippet: string | undefined;
      if (willRetry) {
        cancelResponseBody(response);
      } else {
        responseBodySnippet = await readSafeSnippet(response);
      }

      attemptError = new HttpStatusError({
        url: safeUrl,
        method,
        attempts: attempt,
        elapsedMs: elapsedMs(),
        retryable: retryableStatus,
        status: response.status,
        statusText: response.statusText,
        retryAfterMs,
        responseBodySnippet,
      });
    } catch (error) {
      if (isHttpError(error)) {
        attemptError = error;
      } else if (options.signal?.aborted) {
        throw new HttpAbortError({
          url: safeUrl,
          method,
          attempts: attempt,
          elapsedMs: elapsedMs(),
          cause: options.signal.reason ?? error,
        });
      } else if (timedOut) {
        attemptError = new HttpTimeoutError({
          url: safeUrl,
          method,
          attempts: attempt,
          elapsedMs: elapsedMs(),
          timeoutMs,
          cause: error,
        });
      } else {
        attemptError = new HttpNetworkError({
          url: safeUrl,
          method,
          attempts: attempt,
          elapsedMs: elapsedMs(),
          cause: error,
        });
      }
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onCallerAbort);
    }

    const shouldRetry =
      attemptError.retryable && methodAllowsRetry && attempt < maxAttempts;

    if (!shouldRetry) {
      throw attemptError;
    }

    const delayMs = computeBackoffDelayMs(attempt, {
      baseDelayMs,
      maxRetryDelayMs,
      retryAfterMs: attemptError.retryAfterMs,
      random: options.random,
    });

    options.onRetry?.({
      url: safeUrl,
      method,
      attempt,
      maxAttempts,
      delayMs,
      reason: attemptError.code,
      status: attemptError.status,
      error: attemptError,
    });

    try {
      await sleepImpl(delayMs, options.signal);
    } catch (sleepError) {
      if (options.signal?.aborted) {
        throw new HttpAbortError({
          url: safeUrl,
          method,
          attempts: attempt,
          elapsedMs: elapsedMs(),
          cause: options.signal.reason ?? sleepError,
        });
      }
      throw sleepError;
    }
  }

  // Unreachable because the loop either returns or throws on the final attempt.
  throw new Error(`HTTP request loop terminated unexpectedly for ${safeUrl}`);
}

// --- Public Fetch Wrappers & Client Factory ---

/**
 * Executes an HTTP request with per-attempt `AbortController` timeouts and
 * bounded exponential backoff retries on transient 429, 5xx, timeout, and
 * network errors.
 */
export async function fetchWithRetry(
  url: string,
  options: HttpRequestOptions = {},
): Promise<HttpRawResult> {
  const { result: response, attempts, elapsedMs } = await executeWithRetry(
    url,
    options,
    false,
    async (res) => res,
  );

  const safeUrl = sanitizeUrlForLogs(
    buildRequestUrl(url, undefined, options.query),
  );

  return {
    response,
    status: response.status,
    headers: response.headers,
    url: safeUrl,
    attempts,
    elapsedMs,
  };
}

/**
 * Executes a JSON HTTP request where both headers and response body streaming
 * are bounded by the per-attempt timeout, parses JSON safely, and optionally
 * validates the payload against a Zod schema.
 */
export async function fetchJson<T = unknown>(
  url: string,
  options: HttpRequestOptions<T> = {},
): Promise<HttpJsonResult<T>> {
  const { result, attempts, elapsedMs } = await executeWithRetry(
    url,
    options,
    true,
    async (response, ctx) => {
      const rawText = await response.text();
      let parsed: unknown;

      if (response.status === 204 && rawText.trim().length === 0) {
        parsed = undefined;
      } else {
        try {
          parsed = JSON.parse(rawText);
        } catch (parseError) {
          throw new HttpInvalidJsonError({
            url: ctx.safeUrl,
            method: ctx.method,
            attempts: ctx.attempt,
            elapsedMs: ctx.elapsedMs(),
            status: response.status,
            responseBodySnippet: truncateSnippet(rawText),
            cause: parseError,
          });
        }
      }

      if (options.schema) {
        const validation = options.schema.safeParse(parsed);
        if (!validation.success) {
          const issues: HttpSchemaIssue[] = validation.error.issues.map(
            (issue) => ({
              path:
                issue.path.length > 0
                  ? issue.path.map(String).join(".")
                  : "(root)",
              message: issue.message,
            }),
          );
          throw new HttpSchemaError({
            url: ctx.safeUrl,
            method: ctx.method,
            attempts: ctx.attempt,
            elapsedMs: ctx.elapsedMs(),
            status: response.status,
            issues,
            cause: validation.error,
          });
        }
        return {
          data: validation.data,
          status: response.status,
          headers: response.headers,
        };
      }

      return {
        data: parsed as T,
        status: response.status,
        headers: response.headers,
      };
    },
  );

  const safeUrl = sanitizeUrlForLogs(
    buildRequestUrl(url, undefined, options.query),
  );

  return {
    data: result.data,
    status: result.status,
    headers: result.headers,
    url: safeUrl,
    attempts,
    elapsedMs,
  };
}

/**
 * Creates a reusable upstream API client bound to a base URL, shared headers
 * (such as `X-Access-Token` or `X-API-Key`), timeout, and retry settings.
 */
export function createHttpClient(defaults: HttpClientDefaults = {}): HttpClient {
  function mergeOptions<T>(
    options?: HttpRequestOptions<T>,
  ): HttpRequestOptions<T> {
    const mergedHeaders = new Headers(defaults.headers);
    if (options?.headers) {
      const requestHeaders = new Headers(options.headers);
      requestHeaders.forEach((value, key) => {
        mergedHeaders.set(key, value);
      });
    }

    return {
      ...options,
      headers: mergedHeaders,
      timeoutMs: options?.timeoutMs ?? defaults.timeoutMs,
      maxRetries: options?.maxRetries ?? defaults.maxRetries,
      baseDelayMs: options?.baseDelayMs ?? defaults.baseDelayMs,
      maxRetryDelayMs: options?.maxRetryDelayMs ?? defaults.maxRetryDelayMs,
      retryNonIdempotent:
        options?.retryNonIdempotent ?? defaults.retryNonIdempotent,
      retryStatuses: options?.retryStatuses ?? defaults.retryStatuses,
      cache: options?.cache ?? defaults.cache,
      fetchImpl: options?.fetchImpl ?? defaults.fetchImpl,
      sleep: options?.sleep ?? defaults.sleep,
      random: options?.random ?? defaults.random,
      now: options?.now ?? defaults.now,
      onRetry: options?.onRetry ?? defaults.onRetry,
    };
  }

  function resolveTargetUrl(pathOrUrl: string): string {
    if (defaults.baseUrl) {
      return buildRequestUrl(defaults.baseUrl, pathOrUrl);
    }
    return pathOrUrl;
  }

  return {
    request(pathOrUrl, options) {
      return fetchWithRetry(resolveTargetUrl(pathOrUrl), mergeOptions(options));
    },

    getJson<T = unknown>(
      pathOrUrl: string,
      options?: Omit<HttpRequestOptions<T>, "method" | "body">,
    ): Promise<HttpJsonResult<T>> {
      return fetchJson<T>(
        resolveTargetUrl(pathOrUrl),
        mergeOptions<T>({ ...options, method: "GET" }),
      );
    },

    postJson<T = unknown>(
      pathOrUrl: string,
      body?: HttpRequestOptions<T>["body"],
      options?: Omit<HttpRequestOptions<T>, "method" | "body">,
    ): Promise<HttpJsonResult<T>> {
      return fetchJson<T>(
        resolveTargetUrl(pathOrUrl),
        mergeOptions<T>({ ...options, method: "POST", body }),
      );
    },
  };
}
