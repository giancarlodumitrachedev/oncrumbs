import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DATABASE_POOL_MAX,
  DEFAULT_HOTEL_API_PROVIDER,
  DEFAULT_SITE_URL,
  DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
  DEFAULT_UPSTREAM_HTTP_MAX_RETRIES,
  DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS,
  EnvValidationError,
  getAdminEnv,
  getCronEnv,
  getDatabaseEnv,
  getHotelProviderEnv,
  getPublicEnv,
  getSafeEnvSummary,
  getServerEnv,
  getTravelpayoutsEnv,
  isEnvValidationError,
  parsePublicEnv,
  parseServerEnv,
  requireEnvKeys,
  resetEnvCache,
  resolveRedisEnv,
  ServerEnvSchema,
} from "./env";

const originalPublicSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const originalCronSecret = process.env.CRON_SECRET;

afterEach(() => {
  resetEnvCache();

  if (originalPublicSiteUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = originalPublicSiteUrl;
  }

  if (originalCronSecret === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = originalCronSecret;
  }
});

function parseDotEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    result[key] = value;
  }
  return result;
}

describe("env validation", () => {
  it("parses an empty env map with safe defaults and normalizes blank strings", () => {
    const parsed = parseServerEnv({
      NODE_ENV: "",
      NEXT_PUBLIC_SITE_URL: "   ",
      ENABLE_MOCK_DEALS: "",
      DATABASE_URL: "   ",
      DATABASE_POOL_MAX: "",
      DATABASE_SSL: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      REDIS_URL: "",
      REDIS_TOKEN: "",
      TRAVELPAYOUTS_API_TOKEN: "",
      TRAVELPAYOUTS_MARKER: "",
      TRAVELPAYOUTS_TRS: "",
      TRAVELPAYOUTS_API_BASE_URL: "",
      HOTEL_API_PROVIDER: "",
      HOTEL_API_KEY: "",
      HOTEL_API_BASE_URL: "",
      HOTEL_AFFILIATE_ID: "",
      HOTEL_AFFILIATE_BASE_URL: "",
      CRON_SECRET: "",
      ADMIN_SECRET: "",
      UPSTREAM_HTTP_TIMEOUT_MS: "",
      UPSTREAM_HTTP_MAX_RETRIES: "",
    });

    expect(parsed).toEqual({
      NODE_ENV: "development",
      NEXT_PUBLIC_SITE_URL: DEFAULT_SITE_URL,
      ENABLE_MOCK_DEALS: false,
      DATABASE_URL: undefined,
      DATABASE_POOL_MAX: DEFAULT_DATABASE_POOL_MAX,
      DATABASE_SSL: undefined,
      UPSTASH_REDIS_REST_URL: undefined,
      UPSTASH_REDIS_REST_TOKEN: undefined,
      REDIS_URL: undefined,
      REDIS_TOKEN: undefined,
      TRAVELPAYOUTS_API_TOKEN: undefined,
      TRAVELPAYOUTS_MARKER: undefined,
      TRAVELPAYOUTS_TRS: undefined,
      TRAVELPAYOUTS_API_BASE_URL: DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
      HOTEL_API_PROVIDER: DEFAULT_HOTEL_API_PROVIDER,
      HOTEL_API_KEY: undefined,
      HOTEL_API_BASE_URL: undefined,
      HOTEL_AFFILIATE_ID: undefined,
      HOTEL_AFFILIATE_BASE_URL: undefined,
      CRON_SECRET: undefined,
      ADMIN_SECRET: undefined,
      UPSTREAM_HTTP_TIMEOUT_MS: DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS,
      UPSTREAM_HTTP_MAX_RETRIES: DEFAULT_UPSTREAM_HTTP_MAX_RETRIES,
    });
  });

  it("validates and normalizes a complete production environment", () => {
    const parsed = parseServerEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://oncrumbs.com///",
      ENABLE_MOCK_DEALS: "true",
      DATABASE_URL: "postgresql://rocco:pass@db.internal:5432/oncrumbs?sslmode=require",
      DATABASE_POOL_MAX: "25",
      DATABASE_SSL: "TRUE",
      UPSTASH_REDIS_REST_URL: "https://eu-west-1.upstash.io/",
      UPSTASH_REDIS_REST_TOKEN: "upstash-token-xyz",
      TRAVELPAYOUTS_API_TOKEN: "tp-live-token",
      TRAVELPAYOUTS_MARKER: "512345",
      TRAVELPAYOUTS_TRS: "301999",
      TRAVELPAYOUTS_API_BASE_URL: "https://api.travelpayouts.com/",
      HOTEL_API_PROVIDER: "StayingAPI",
      HOTEL_API_KEY: "hotel-live-key",
      HOTEL_API_BASE_URL: "https://api.stayingapi.example/v2/",
      HOTEL_AFFILIATE_ID: "oncrumbs_eu-1",
      HOTEL_AFFILIATE_BASE_URL: "https://stay.partner.example/",
      CRON_SECRET: "cron-secret-value-at-least-16-chars",
      ADMIN_SECRET: "admin-secret-value-at-least-16-chars",
      UPSTREAM_HTTP_TIMEOUT_MS: "12000",
      UPSTREAM_HTTP_MAX_RETRIES: "3",
    });

    expect(parsed.NODE_ENV).toBe("production");
    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe("https://oncrumbs.com");
    expect(parsed.ENABLE_MOCK_DEALS).toBe(true);
    expect(parsed.DATABASE_POOL_MAX).toBe(25);
    expect(parsed.DATABASE_SSL).toBe("require");
    expect(parsed.UPSTASH_REDIS_REST_URL).toBe("https://eu-west-1.upstash.io");
    expect(parsed.TRAVELPAYOUTS_API_BASE_URL).toBe("https://api.travelpayouts.com");
    expect(parsed.HOTEL_API_PROVIDER).toBe("stayingapi");
    expect(parsed.HOTEL_API_BASE_URL).toBe("https://api.stayingapi.example/v2");
    expect(parsed.HOTEL_AFFILIATE_BASE_URL).toBe("https://stay.partner.example");
    expect(parsed.UPSTREAM_HTTP_TIMEOUT_MS).toBe(12_000);
    expect(parsed.UPSTREAM_HTTP_MAX_RETRIES).toBe(3);
  });

  it("accepts localhost and loopback URLs for local development", () => {
    const publicEnv = parsePublicEnv({
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000/",
    });
    expect(publicEnv.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");

    const serverEnv = parseServerEnv({
      TRAVELPAYOUTS_API_BASE_URL: "http://127.0.0.1:4010/",
      HOTEL_API_BASE_URL: "http://localhost:4020/v3.0/",
    });
    expect(serverEnv.TRAVELPAYOUTS_API_BASE_URL).toBe("http://127.0.0.1:4010");
    expect(serverEnv.HOTEL_API_BASE_URL).toBe("http://localhost:4020/v3.0");
  });

  it("rejects malformed URLs, out-of-range numbers, and weak secrets without leaking raw values", () => {
    const leakedDbPassword = "super-secret-db-password-999";
    const weakCronSecret = "tiny-secret";

    let caught: unknown;
    try {
      parseServerEnv({
        NODE_ENV: "staging",
        NEXT_PUBLIC_SITE_URL: "ftp://oncrumbs.com",
        DATABASE_URL: `mysql://admin:${leakedDbPassword}@db.example.com/oncrumbs`,
        DATABASE_POOL_MAX: "99",
        DATABASE_SSL: "maybe",
        TRAVELPAYOUTS_MARKER: "bad marker&x=1",
        HOTEL_API_PROVIDER: "unknown-vendor",
        CRON_SECRET: weakCronSecret,
        UPSTREAM_HTTP_TIMEOUT_MS: "250",
        UPSTREAM_HTTP_MAX_RETRIES: "9",
      });
    } catch (error) {
      caught = error;
    }

    expect(isEnvValidationError(caught)).toBe(true);
    const err = caught as EnvValidationError;
    const issueKeys = err.issues.map((issue) => issue.key);

    expect(issueKeys).toEqual(
      expect.arrayContaining([
        "NODE_ENV",
        "NEXT_PUBLIC_SITE_URL",
        "DATABASE_URL",
        "DATABASE_POOL_MAX",
        "DATABASE_SSL",
        "TRAVELPAYOUTS_MARKER",
        "HOTEL_API_PROVIDER",
        "CRON_SECRET",
        "UPSTREAM_HTTP_TIMEOUT_MS",
        "UPSTREAM_HTTP_MAX_RETRIES",
      ]),
    );

    const serialized = `${err.message}\n${JSON.stringify(err.toJSON())}`;
    expect(serialized).not.toContain(leakedDbPassword);
    expect(serialized).not.toContain(weakCronSecret);
  });

  it("enforces Redis URL and token cross-field consistency", () => {
    expect(() =>
      parseServerEnv({
        UPSTASH_REDIS_REST_URL: "https://eu.upstash.io",
      }),
    ).toThrow(EnvValidationError);

    expect(() =>
      parseServerEnv({
        UPSTASH_REDIS_REST_TOKEN: "token-without-url",
      }),
    ).toThrow(EnvValidationError);

    expect(() =>
      parseServerEnv({
        REDIS_URL: "https://rest.upstash.io",
      }),
    ).toThrow(EnvValidationError);

    expect(
      resolveRedisEnv({
        UPSTASH_REDIS_REST_URL: "https://eu.upstash.io/",
        UPSTASH_REDIS_REST_TOKEN: "upstash-token",
      }),
    ).toEqual({
      kind: "upstash",
      url: "https://eu.upstash.io",
      token: "upstash-token",
    });

    expect(
      resolveRedisEnv({
        REDIS_URL: "https://rest.upstash.io",
        REDIS_TOKEN: "redis-rest-token",
      }),
    ).toEqual({
      kind: "upstash",
      url: "https://rest.upstash.io",
      token: "redis-rest-token",
    });

    expect(
      resolveRedisEnv({
        REDIS_URL: "rediss://default:secret@cache.example.com:6379",
      }),
    ).toEqual({
      kind: "ioredis",
      url: "rediss://default:secret@cache.example.com:6379",
    });

    expect(resolveRedisEnv({})).toEqual({ kind: "memory" });
  });

  it("enforces required keys cleanly via scoped feature helpers", () => {
    let missingError: unknown;
    try {
      getTravelpayoutsEnv({});
    } catch (error) {
      missingError = error;
    }

    expect(isEnvValidationError(missingError)).toBe(true);
    expect((missingError as EnvValidationError).missingKeys).toEqual([
      "TRAVELPAYOUTS_API_TOKEN",
      "TRAVELPAYOUTS_MARKER",
    ]);

    expect(
      getDatabaseEnv({
        DATABASE_URL: "postgresql://rocco:pass@localhost:5432/oncrumbs",
        DATABASE_POOL_MAX: "12",
        DATABASE_SSL: "disable",
      }),
    ).toEqual({
      url: "postgresql://rocco:pass@localhost:5432/oncrumbs",
      poolMax: 12,
      ssl: "disable",
    });

    expect(
      getTravelpayoutsEnv({
        TRAVELPAYOUTS_API_TOKEN: "tp-token-123",
        TRAVELPAYOUTS_MARKER: "marker42",
        TRAVELPAYOUTS_TRS: "9911",
      }),
    ).toEqual({
      token: "tp-token-123",
      marker: "marker42",
      trs: "9911",
      baseUrl: DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
    });

    expect(
      getHotelProviderEnv({
        HOTEL_API_PROVIDER: "liteapi",
        HOTEL_API_KEY: "lite-key-123",
        HOTEL_AFFILIATE_ID: "aff-1",
      }),
    ).toEqual({
      provider: "liteapi",
      apiKey: "lite-key-123",
      baseUrl: undefined,
      affiliateId: "aff-1",
      affiliateBaseUrl: undefined,
    });

    expect(
      getCronEnv({ CRON_SECRET: "1234567890abcdef" }),
    ).toEqual({ secret: "1234567890abcdef" });

    expect(
      getAdminEnv({ ADMIN_SECRET: "abcdef1234567890" }),
    ).toEqual({ secret: "abcdef1234567890" });

    expect(() => requireEnvKeys(["CRON_SECRET", "ADMIN_SECRET"], {})).toThrow(
      EnvValidationError,
    );
  });

  it("reads public env from process.env and builds a zero-secret diagnostic summary", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://staging.oncrumbs.com/";
    expect(getPublicEnv()).toEqual({
      NEXT_PUBLIC_SITE_URL: "https://staging.oncrumbs.com",
    });

    process.env.CRON_SECRET = "test-cron-secret-value-1234";
    expect(getServerEnv().CRON_SECRET).toBe("test-cron-secret-value-1234");

    const secretMap = {
      DATABASE_URL: "postgresql://user:db-secret-xyz@localhost:5432/oncrumbs",
      UPSTASH_REDIS_REST_URL: "https://redis.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "upstash-secret-xyz",
      TRAVELPAYOUTS_API_TOKEN: "tp-secret-xyz",
      TRAVELPAYOUTS_MARKER: "12345",
      HOTEL_API_KEY: "hotel-secret-xyz",
      CRON_SECRET: "cron-secret-value-xyz-1234",
      ADMIN_SECRET: "admin-secret-value-xyz-1234",
    };

    const summary = getSafeEnvSummary(secretMap);
    expect(summary).toEqual({
      nodeEnv: "development",
      siteUrl: DEFAULT_SITE_URL,
      enableMockDeals: false,
      databaseConfigured: true,
      databasePoolMax: DEFAULT_DATABASE_POOL_MAX,
      redisBackend: "upstash",
      travelpayoutsConfigured: true,
      travelpayoutsBaseUrl: DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
      hotelProvider: DEFAULT_HOTEL_API_PROVIDER,
      hotelApiConfigured: true,
      cronSecretConfigured: true,
      adminSecretConfigured: true,
      upstreamHttpTimeoutMs: DEFAULT_UPSTREAM_HTTP_TIMEOUT_MS,
      upstreamHttpMaxRetries: DEFAULT_UPSTREAM_HTTP_MAX_RETRIES,
    });

    const summaryJson = JSON.stringify(summary);
    expect(summaryJson).not.toContain("db-secret-xyz");
    expect(summaryJson).not.toContain("upstash-secret-xyz");
    expect(summaryJson).not.toContain("tp-secret-xyz");
    expect(summaryJson).not.toContain("hotel-secret-xyz");
    expect(summaryJson).not.toContain("cron-secret-value-xyz-1234");
    expect(summaryJson).not.toContain("admin-secret-value-xyz-1234");
  });

  it("keeps .env.example valid and in 100% sync with ServerEnvSchema keys", () => {
    const examplePath = resolve(process.cwd(), ".env.example");
    const exampleContent = readFileSync(examplePath, "utf8");
    const exampleVars = parseDotEnvFile(exampleContent);

    const parsed = parseServerEnv(exampleVars);
    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(parsed.DATABASE_URL).toBe(
      "postgresql://postgres:postgres@localhost:5432/oncrumbs",
    );

    const schemaKeys = Object.keys(ServerEnvSchema.shape).sort();
    const exampleKeys = Object.keys(exampleVars).sort();
    expect(exampleKeys).toEqual(schemaKeys);
  });
});
