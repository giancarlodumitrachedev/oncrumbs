import { z } from "zod";

export type EnvInput = Readonly<Record<string, string | undefined>>;

export interface EnvValidationIssue {
  key: string;
  message: string;
}

/**
 * Keys whose raw values must never appear in error messages, logs, or JSON dumps.
 */
export const SECRET_ENV_KEYS = new Set<string>([
  "DATABASE_URL",
  "REDIS_URL",
  "REDIS_TOKEN",
  "UPSTASH_REDIS_REST_TOKEN",
  "TRAVELPAYOUTS_API_TOKEN",
  "HOTEL_API_KEY",
  "CRON_SECRET",
  "ADMIN_SECRET",
]);

export const DEFAULT_SITE_URL = "https://oncrumbs.com";
export const DEFAULT_TRAVELPAYOUTS_API_BASE_URL = "https://api.travelpayouts.com";
export const DEFAULT_HOTEL_API_PROVIDER = "liteapi" as const;
export const DEFAULT_DATABASE_POOL_MAX = 10;
export const DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS = 8_000;
export const DEFAULT_UPSTREAM_HTTP_MAX_RETRIES = 2;

const MIN_SECRET_LENGTH = 16;
const MIN_DATABASE_POOL_MAX = 1;
const MAX_DATABASE_POOL_MAX = 50;
const MIN_HTTP_TIMEOUT_MS = 1_000;
const MAX_HTTP_TIMEOUT_MS = 60_000;
const MIN_HTTP_MAX_RETRIES = 0;
const MAX_HTTP_MAX_RETRIES = 5;

const SAFE_IDENTIFIER_PATTERN = /^[a-zA-Z0-9._-]+$/;

/**
 * Structured error thrown when environment variables fail Zod validation or
 * when a feature-scoped getter detects missing required variables.
 * Never includes raw secret values in its message or serialized fields.
 */
export class EnvValidationError extends Error {
  readonly code = "ENV_VALIDATION_ERROR" as const;
  readonly issues: readonly EnvValidationIssue[];
  readonly missingKeys: readonly string[];

  constructor(
    issues: readonly EnvValidationIssue[],
    missingKeys: readonly string[] = [],
  ) {
    const summary = issues
      .map((issue) => `  - ${issue.key}: ${issue.message}`)
      .join("\n");
    super(`Environment configuration error:\n${summary}`);
    this.name = "EnvValidationError";
    this.issues = Object.freeze([...issues]);
    this.missingKeys = Object.freeze([...missingKeys]);
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toJSON(): {
    name: string;
    code: "ENV_VALIDATION_ERROR";
    message: string;
    issues: readonly EnvValidationIssue[];
    missingKeys: readonly string[];
  } {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      issues: this.issues,
      missingKeys: this.missingKeys,
    };
  }
}

export function isEnvValidationError(
  error: unknown,
): error is EnvValidationError {
  return error instanceof EnvValidationError;
}

// --- Zod v4 Preprocessors & Reusable Validators ---

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, "");
}

function parseUrlSafely(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function createUrlSchema(options: {
  allowedProtocols: readonly string[];
  label: string;
  stripTrailingSlash?: boolean;
}) {
  return z
    .string()
    .trim()
    .superRefine((raw, ctx) => {
      const parsed = parseUrlSafely(raw);
      if (!parsed) {
        ctx.addIssue({
          code: "custom",
          message: `must be a valid URL using ${options.label}`,
        });
        return;
      }

      if (!options.allowedProtocols.includes(parsed.protocol)) {
        ctx.addIssue({
          code: "custom",
          message: `must use ${options.label} (received ${parsed.protocol})`,
        });
        return;
      }

      if (!parsed.hostname) {
        ctx.addIssue({
          code: "custom",
          message: "must include a hostname",
        });
      }
    })
    .transform((raw) =>
      options.stripTrailingSlash ? stripTrailingSlashes(raw) : raw,
    );
}

const HttpOriginOrBaseUrlSchema = createUrlSchema({
  allowedProtocols: ["http:", "https:"],
  label: "http:// or https://",
  stripTrailingSlash: true,
});

const PostgresUrlSchema = createUrlSchema({
  allowedProtocols: ["postgres:", "postgresql:"],
  label: "postgres:// or postgresql://",
});

const RedisUrlSchema = createUrlSchema({
  allowedProtocols: ["redis:", "rediss:", "http:", "https:"],
  label: "redis://, rediss://, http://, or https://",
});

function createOptionalBoundedIntSchema(options: {
  min: number;
  max: number;
  defaultValue: number;
}) {
  return z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(
        /^\d+$/,
        `must be an integer between ${options.min} and ${options.max}`,
      )
      .transform((value) => Number(value))
      .refine(
        (value) => value >= options.min && value <= options.max,
        `must be an integer between ${options.min} and ${options.max}`,
      )
      .default(options.defaultValue),
  );
}

const OptionalBooleanEnvSchema = z.preprocess(
  emptyToUndefined,
  z.stringbool().default(false),
);

const DatabaseSslSchema = z.preprocess(
  (value) => {
    const normalized = emptyToUndefined(value);
    return typeof normalized === "string" ? normalized.toLowerCase() : normalized;
  },
  z
    .enum(["require", "true", "1", "disable", "false", "0"])
    .transform((value): "require" | "disable" =>
      value === "require" || value === "true" || value === "1"
        ? "require"
        : "disable",
    )
    .optional(),
);

const HotelApiProviderSchema = z.preprocess(
  (value) => {
    const normalized = emptyToUndefined(value);
    return typeof normalized === "string" ? normalized.toLowerCase() : normalized;
  },
  z.enum(["liteapi", "stayingapi"]).default(DEFAULT_HOTEL_API_PROVIDER),
);

const OptionalNonEmptySecretSchema = z.preprocess(
  emptyToUndefined,
  z.string().min(1, "must not be empty").optional(),
);

const OptionalStrongSecretSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .min(
      MIN_SECRET_LENGTH,
      `must be at least ${MIN_SECRET_LENGTH} characters`,
    )
    .optional(),
);

function createOptionalIdentifierSchema(maxLength: number) {
  return z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(1, "must not be empty")
      .max(maxLength, `must be at most ${maxLength} characters`)
      .regex(
        SAFE_IDENTIFIER_PATTERN,
        "must contain only letters, digits, '.', '_', or '-'",
      )
      .optional(),
  );
}

// --- Public & Server Environment Schemas ---

export const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.preprocess(
    emptyToUndefined,
    HttpOriginOrBaseUrlSchema.default(DEFAULT_SITE_URL),
  ),
});

export type PublicEnv = z.infer<typeof PublicEnvSchema>;

export const ServerEnvSchema = z
  .object({
    // Runtime & App
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(["development", "test", "production"]).default("development"),
    ),
    NEXT_PUBLIC_SITE_URL: z.preprocess(
      emptyToUndefined,
      HttpOriginOrBaseUrlSchema.default(DEFAULT_SITE_URL),
    ),
    ENABLE_MOCK_DEALS: OptionalBooleanEnvSchema,

    // Database (PostgreSQL + Drizzle)
    DATABASE_URL: z.preprocess(emptyToUndefined, PostgresUrlSchema.optional()),
    DATABASE_POOL_MAX: createOptionalBoundedIntSchema({
      min: MIN_DATABASE_POOL_MAX,
      max: MAX_DATABASE_POOL_MAX,
      defaultValue: DEFAULT_DATABASE_POOL_MAX,
    }),
    DATABASE_SSL: DatabaseSslSchema,

    // Cache (Upstash Redis REST / ioredis)
    UPSTASH_REDIS_REST_URL: z.preprocess(
      emptyToUndefined,
      HttpOriginOrBaseUrlSchema.optional(),
    ),
    UPSTASH_REDIS_REST_TOKEN: OptionalNonEmptySecretSchema,
    REDIS_URL: z.preprocess(emptyToUndefined, RedisUrlSchema.optional()),
    REDIS_TOKEN: OptionalNonEmptySecretSchema,

    // Travelpayouts Flight API & Affiliate
    TRAVELPAYOUTS_API_TOKEN: OptionalNonEmptySecretSchema,
    TRAVELPAYOUTS_MARKER: createOptionalIdentifierSchema(64),
    TRAVELPAYOUTS_TRS: createOptionalIdentifierSchema(64),
    TRAVELPAYOUTS_API_BASE_URL: z.preprocess(
      emptyToUndefined,
      HttpOriginOrBaseUrlSchema.default(DEFAULT_TRAVELPAYOUTS_API_BASE_URL),
    ),

    // Hotel Provider API & Affiliate (LiteAPI / StayingAPI)
    HOTEL_API_PROVIDER: HotelApiProviderSchema,
    HOTEL_API_KEY: OptionalNonEmptySecretSchema,
    HOTEL_API_BASE_URL: z.preprocess(
      emptyToUndefined,
      HttpOriginOrBaseUrlSchema.optional(),
    ),
    HOTEL_AFFILIATE_ID: createOptionalIdentifierSchema(128),
    HOTEL_AFFILIATE_BASE_URL: z.preprocess(
      emptyToUndefined,
      HttpOriginOrBaseUrlSchema.optional(),
    ),

    // Cron & Founder Ops Security
    CRON_SECRET: OptionalStrongSecretSchema,
    ADMIN_SECRET: OptionalStrongSecretSchema,

    // Upstream HTTP Client Defaults
    UPSTREAM_HTTP_TIMEOUT_MS: createOptionalBoundedIntSchema({
      min: MIN_HTTP_TIMEOUT_MS,
      max: MAX_HTTP_TIMEOUT_MS,
      defaultValue: DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS,
    }),
    UPSTREAM_HTTP_MAX_RETRIES: createOptionalBoundedIntSchema({
      min: MIN_HTTP_MAX_RETRIES,
      max: MAX_HTTP_MAX_RETRIES,
      defaultValue: DEFAULT_UPSTREAM_HTTP_MAX_RETRIES,
    }),
  })
  .superRefine((env, ctx) => {
    const hasUpstashUrl = Boolean(env.UPSTASH_REDIS_REST_URL);
    const hasUpstashToken = Boolean(env.UPSTASH_REDIS_REST_TOKEN);
    const hasRedisUrl = Boolean(env.REDIS_URL);

    if (hasUpstashUrl && !hasUpstashToken) {
      ctx.addIssue({
        code: "custom",
        path: ["UPSTASH_REDIS_REST_TOKEN"],
        message:
          "must be set when UPSTASH_REDIS_REST_URL is configured",
      });
    }

    if (hasUpstashToken && !hasUpstashUrl && !hasRedisUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["UPSTASH_REDIS_REST_URL"],
        message:
          "must be set when UPSTASH_REDIS_REST_TOKEN is configured without REDIS_URL",
      });
    }

    if (env.REDIS_URL) {
      const parsed = parseUrlSafely(env.REDIS_URL);
      const isHttpRedis =
        parsed?.protocol === "http:" || parsed?.protocol === "https:";
      if (isHttpRedis && !env.REDIS_TOKEN && !env.UPSTASH_REDIS_REST_TOKEN) {
        ctx.addIssue({
          code: "custom",
          path: ["REDIS_TOKEN"],
          message:
            "must be set (or UPSTASH_REDIS_REST_TOKEN) when REDIS_URL uses HTTP(S) REST transport",
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof ServerEnvSchema>;
export type ServerEnvKey = keyof ServerEnv;

// --- Error Formatting Helpers (Zero Secret Leakage) ---

function formatZodErrorIssues(error: z.ZodError): EnvValidationIssue[] {
  return error.issues.map((issue) => {
    const key =
      issue.path.length > 0 ? issue.path.map(String).join(".") : "ENV";
    return {
      key,
      message: issue.message,
    };
  });
}

function isBrowserRuntime(): boolean {
  const hasWindow = typeof window !== "undefined";
  const hasNodeRuntime =
    typeof process !== "undefined" &&
    typeof process.versions?.node === "string";
  return hasWindow && !hasNodeRuntime;
}

function isTestRuntime(): boolean {
  return (
    typeof process !== "undefined" &&
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST))
  );
}

// --- Public & Server Parsers ---

/**
 * Validates `NEXT_PUBLIC_*` environment variables from an explicit input map.
 */
export function parsePublicEnv(rawEnv: EnvInput): PublicEnv {
  const result = PublicEnvSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: rawEnv.NEXT_PUBLIC_SITE_URL,
  });

  if (!result.success) {
    throw new EnvValidationError(formatZodErrorIssues(result.error));
  }

  return result.data;
}

/**
 * Reads and validates browser-safe `NEXT_PUBLIC_*` environment variables using
 * explicit dot-access so Next.js can inline them at build time.
 */
export function getPublicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

/**
 * Pure, stateless parser for all server environment variables. Ideal for unit
 * tests, CLI scripts, and explicit validation of custom env maps.
 */
export function parseServerEnv(rawEnv: EnvInput = process.env): ServerEnv {
  const result = ServerEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    throw new EnvValidationError(formatZodErrorIssues(result.error));
  }
  return Object.freeze(result.data);
}

let cachedServerEnv: ServerEnv | null = null;

/**
 * Clears the cached runtime server environment (useful for tests or hot reload).
 */
export function resetEnvCache(): void {
  cachedServerEnv = null;
}

/**
 * Returns the validated server environment for the current Node/server runtime.
 * Guards against accidental execution in browser bundles and caches the parsed
 * result outside test runs.
 */
export function getServerEnv(options?: { bypassCache?: boolean }): ServerEnv {
  if (isBrowserRuntime()) {
    throw new EnvValidationError([
      {
        key: "SERVER_ENV",
        message:
          "cannot be accessed in a browser runtime; use getPublicEnv() for NEXT_PUBLIC_* values",
      },
    ]);
  }

  if (options?.bypassCache || isTestRuntime()) {
    return parseServerEnv(process.env);
  }

  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv(process.env);
  }

  return cachedServerEnv;
}

// --- Scoped Feature Helpers ---

type RequiredDefinedPick<T, K extends keyof T> = {
  [P in K]-?: Exclude<T[P], undefined>;
};

function assertEnvKeys<K extends ServerEnvKey>(
  env: ServerEnv,
  keys: readonly K[],
): RequiredDefinedPick<ServerEnv, K> {
  const missingKeys: string[] = [];
  const issues: EnvValidationIssue[] = [];

  for (const key of keys) {
    if (env[key] === undefined) {
      missingKeys.push(String(key));
      issues.push({
        key: String(key),
        message: "is required for this operation",
      });
    }
  }

  if (issues.length > 0) {
    throw new EnvValidationError(issues, missingKeys);
  }

  const picked = {} as RequiredDefinedPick<ServerEnv, K>;
  for (const key of keys) {
    picked[key] = env[key] as Exclude<ServerEnv[K], undefined>;
  }
  return picked;
}

/**
 * Validates the server environment and asserts that every listed key is set.
 * Throws a single `EnvValidationError` listing all missing keys when any are absent.
 */
export function requireEnvKeys<K extends ServerEnvKey>(
  keys: readonly K[],
  rawEnv?: EnvInput,
): RequiredDefinedPick<ServerEnv, K> {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  return assertEnvKeys(env, keys);
}

export interface DatabaseEnvConfig {
  url: string;
  poolMax: number;
  ssl: "require" | "disable" | undefined;
}

export function getDatabaseEnv(rawEnv?: EnvInput): DatabaseEnvConfig {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const { DATABASE_URL } = assertEnvKeys(env, ["DATABASE_URL"]);
  return {
    url: DATABASE_URL,
    poolMax: env.DATABASE_POOL_MAX,
    ssl: env.DATABASE_SSL,
  };
}

export interface TravelpayoutsEnvConfig {
  token: string;
  marker: string;
  trs: string | undefined;
  baseUrl: string;
}

export function getTravelpayoutsEnv(rawEnv?: EnvInput): TravelpayoutsEnvConfig {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const required = assertEnvKeys(env, [
    "TRAVELPAYOUTS_API_TOKEN",
    "TRAVELPAYOUTS_MARKER",
  ]);
  return {
    token: required.TRAVELPAYOUTS_API_TOKEN,
    marker: required.TRAVELPAYOUTS_MARKER,
    trs: env.TRAVELPAYOUTS_TRS,
    baseUrl: env.TRAVELPAYOUTS_API_BASE_URL,
  };
}

export interface HotelProviderEnvConfig {
  provider: "liteapi" | "stayingapi";
  apiKey: string;
  baseUrl: string | undefined;
  affiliateId: string | undefined;
  affiliateBaseUrl: string | undefined;
}

export function getHotelProviderEnv(rawEnv?: EnvInput): HotelProviderEnvConfig {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const required = assertEnvKeys(env, ["HOTEL_API_KEY"]);
  return {
    provider: env.HOTEL_API_PROVIDER,
    apiKey: required.HOTEL_API_KEY,
    baseUrl: env.HOTEL_API_BASE_URL,
    affiliateId: env.HOTEL_AFFILIATE_ID,
    affiliateBaseUrl: env.HOTEL_AFFILIATE_BASE_URL,
  };
}

export interface CronEnvConfig {
  secret: string;
}

export function getCronEnv(rawEnv?: EnvInput): CronEnvConfig {
  const required = requireEnvKeys(["CRON_SECRET"], rawEnv);
  return { secret: required.CRON_SECRET };
}

export interface AdminEnvConfig {
  secret: string;
}

export function getAdminEnv(rawEnv?: EnvInput): AdminEnvConfig {
  const required = requireEnvKeys(["ADMIN_SECRET"], rawEnv);
  return { secret: required.ADMIN_SECRET };
}

export type ResolvedRedisEnv =
  | { kind: "upstash"; url: string; token: string }
  | { kind: "ioredis"; url: string }
  | { kind: "memory" };

function resolveRedisFromParsedEnv(env: ServerEnv): ResolvedRedisEnv {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return {
      kind: "upstash",
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    };
  }

  if (env.REDIS_URL) {
    const parsed = parseUrlSafely(env.REDIS_URL);
    if (parsed?.protocol === "http:" || parsed?.protocol === "https:") {
      const token = env.REDIS_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
      if (token) {
        return { kind: "upstash", url: env.REDIS_URL, token };
      }
    }
    return { kind: "ioredis", url: env.REDIS_URL };
  }

  return { kind: "memory" };
}

export function resolveRedisEnv(rawEnv?: EnvInput): ResolvedRedisEnv {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  return resolveRedisFromParsedEnv(env);
}

export interface SafeEnvSummary {
  nodeEnv: ServerEnv["NODE_ENV"];
  siteUrl: string;
  enableMockDeals: boolean;
  databaseConfigured: boolean;
  databasePoolMax: number;
  redisBackend: ResolvedRedisEnv["kind"];
  travelpayoutsConfigured: boolean;
  travelpayoutsBaseUrl: string;
  hotelProvider: ServerEnv["HOTEL_API_PROVIDER"];
  hotelApiConfigured: boolean;
  cronSecretConfigured: boolean;
  adminSecretConfigured: boolean;
  upstreamHttpTimeoutMs: number;
  upstreamHttpMaxRetries: number;
}

/**
 * Returns a log-safe diagnostic summary containing only boolean configuration
 * flags and non-secret operational defaults (zero secrets or credentials).
 */
export function getSafeEnvSummary(rawEnv?: EnvInput): SafeEnvSummary {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const redis = resolveRedisFromParsedEnv(env);

  return {
    nodeEnv: env.NODE_ENV,
    siteUrl: env.NEXT_PUBLIC_SITE_URL,
    enableMockDeals: env.ENABLE_MOCK_DEALS,
    databaseConfigured: Boolean(env.DATABASE_URL),
    databasePoolMax: env.DATABASE_POOL_MAX,
    redisBackend: redis.kind,
    travelpayoutsConfigured: Boolean(
      env.TRAVELPAYOUTS_API_TOKEN && env.TRAVELPAYOUTS_MARKER,
    ),
    travelpayoutsBaseUrl: env.TRAVELPAYOUTS_API_BASE_URL,
    hotelProvider: env.HOTEL_API_PROVIDER,
    hotelApiConfigured: Boolean(env.HOTEL_API_KEY),
    cronSecretConfigured: Boolean(env.CRON_SECRET),
    adminSecretConfigured: Boolean(env.ADMIN_SECRET),
    upstreamHttpTimeoutMs: env.UPSTREAM_HTTP_TIMEOUT_MS,
    upstreamHttpMaxRetries: env.UPSTREAM_HTTP_MAX_RETRIES,
  };
}
