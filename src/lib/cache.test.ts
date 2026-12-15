import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCronFreshnessCacheKey,
  buildDealsCacheKey,
  buildDealVerifyCacheKey,
  buildTrapAlertsCacheKey,
  CACHE_TTL_SECONDS,
  CacheClient,
  closeCache,
  createCacheClient,
  getCache,
  isRedisConfigured,
  MemoryCacheBackend,
  resetMemoryCache,
  resolveCacheConfig,
  type CacheBackend,
} from "./cache";

const originalEnv = {
  REDIS_URL: process.env.REDIS_URL,
  REDIS_TOKEN: process.env.REDIS_TOKEN,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
};

function restoreEnv(): void {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

afterEach(async () => {
  await closeCache();
  restoreEnv();
});

describe("deterministic cache key builders", () => {
  it("builds normalized deals:{origin}:{weekend}:{guests} keys", () => {
    expect(
      buildDealsCacheKey({
        origin: " mil ",
        weekend: "2027-01-15_FRI-SUN",
        guests: 2,
      }),
    ).toBe("deals:MIL:2027-01-15_fri-sun:2");

    expect(
      buildDealsCacheKey({
        origin: "LON",
        weekend: "sat-mon",
        guests: 1,
      }),
    ).toBe("deals:LON:sat-mon:1");

    expect(() =>
      buildDealsCacheKey({
        origin: "MILA",
        weekend: "fri-sun",
        guests: 2,
      }),
    ).toThrow();

    expect(() =>
      buildDealsCacheKey({
        origin: "MIL",
        weekend: "next-weekend",
        guests: 2,
      }),
    ).toThrow();

    expect(() =>
      buildDealsCacheKey({
        origin: "MIL",
        weekend: "fri-sun",
        guests: 3 as unknown as 1 | 2,
      }),
    ).toThrow();
  });

  it("builds trap alert, deal verification, and cron freshness keys", () => {
    expect(
      buildTrapAlertsCacheKey({
        origin: "rom",
        weekend: "2027-01-22_fri-mon",
      }),
    ).toBe("traps:ROM:2027-01-22_fri-mon");

    expect(
      buildDealVerifyCacheKey({
        dealId: "deal-mil-opo-2027-01-15-fri-sun",
        hotelId: "hotel-opo-value",
        guests: 2,
      }),
    ).toBe("verify:deal-mil-opo-2027-01-15-fri-sun:hotel-opo-value:2");

    expect(() =>
      buildDealVerifyCacheKey({
        dealId: "bad:id with spaces",
        hotelId: "hotel-1",
        guests: 2,
      }),
    ).toThrow(/Invalid cache key segment/);

    expect(buildCronFreshnessCacheKey("flights")).toBe("cron:freshness:flights");
    expect(buildCronFreshnessCacheKey("hotels")).toBe("cron:freshness:hotels");
    expect(buildCronFreshnessCacheKey("deals")).toBe("cron:freshness:deals");
  });
});

describe("resolveCacheConfig & isRedisConfigured", () => {
  it("falls back to memory when no Redis env vars are configured", () => {
    expect(resolveCacheConfig({})).toEqual({ kind: "memory" });
    expect(isRedisConfigured({})).toBe(false);
  });

  it("resolves Upstash REST credentials and rejects incomplete config", () => {
    const config = resolveCacheConfig({
      UPSTASH_REDIS_REST_URL: "https://eu-west.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "secret-upstash-token",
    });
    expect(config).toEqual({
      kind: "upstash",
      url: "https://eu-west.upstash.io",
      token: "secret-upstash-token",
    });
    expect(
      isRedisConfigured({
        UPSTASH_REDIS_REST_URL: "https://eu-west.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "secret-upstash-token",
      }),
    ).toBe(true);

    let errMsg = "";
    try {
      resolveCacheConfig({
        UPSTASH_REDIS_REST_TOKEN: "secret-upstash-token",
      });
    } catch (error) {
      errMsg = error instanceof Error ? error.message : String(error);
    }
    expect(errMsg).toContain("UPSTASH_REDIS_REST_URL");
    expect(errMsg).not.toContain("secret-upstash-token");

    expect(
      isRedisConfigured({
        UPSTASH_REDIS_REST_URL: "https://eu-west.upstash.io",
      }),
    ).toBe(false);
  });

  it("resolves REDIS_URL for both ioredis (redis/rediss) and Upstash HTTPS", () => {
    expect(
      resolveCacheConfig({
        REDIS_URL: "rediss://default:pass123@eu.upstash.io:6379",
      }),
    ).toEqual({
      kind: "ioredis",
      url: "rediss://default:pass123@eu.upstash.io:6379",
    });

    expect(
      resolveCacheConfig({
        REDIS_URL: "https://eu-rest.upstash.io",
        REDIS_TOKEN: "rest-token",
      }),
    ).toEqual({
      kind: "upstash",
      url: "https://eu-rest.upstash.io",
      token: "rest-token",
    });

    expect(() =>
      resolveCacheConfig({ REDIS_URL: "https://eu-rest.upstash.io" }),
    ).toThrow(/REDIS_TOKEN/);

    let invalidProtoError = "";
    try {
      resolveCacheConfig({
        REDIS_URL: "postgresql://user:super-secret@localhost:5432/db",
      });
    } catch (error) {
      invalidProtoError =
        error instanceof Error ? error.message : String(error);
    }
    expect(invalidProtoError).toContain("redis://, rediss://, or https://");
    expect(invalidProtoError).not.toContain("super-secret");
  });
});

describe("MemoryCacheBackend", () => {
  it("expires entries deterministically and evicts LRU entries past maxEntries", async () => {
    let clockMs = Date.parse("2027-01-10T10:00:00.000Z");
    const backend = new MemoryCacheBackend({
      maxEntries: 2,
      now: () => clockMs,
    });

    await backend.set("k1", "v1", 60);
    await backend.set("k2", "v2", 60);
    // Access k1 so k2 becomes least-recently-used.
    expect(await backend.get("k1")).toBe("v1");

    await backend.set("k3", "v3", 60);
    expect(await backend.get("k2")).toBeNull();
    expect(await backend.get("k1")).toBe("v1");
    expect(await backend.get("k3")).toBe("v3");
    expect(backend.size).toBe(2);

    // Advance past 60s TTL.
    clockMs += 60_000;
    expect(await backend.get("k1")).toBeNull();
    expect(backend.size).toBe(0);

    expect(await backend.del()).toBe(0);
    expect(await backend.ping()).toBe("PONG");
  });
});

describe("CacheClient envelope, TTL, and Stale-While-Revalidate", () => {
  it("stores cachedAt envelope metadata and serves fresh -> stale -> expired states", async () => {
    let clockMs = Date.parse("2027-01-15T08:00:00.000Z");
    const nowDate = () => new Date(clockMs);
    const backend = new MemoryCacheBackend({ now: () => clockMs });
    const client = new CacheClient(backend, { now: nowDate });
    const key = buildDealsCacheKey({
      origin: "MIL",
      weekend: "2027-01-15_fri-sun",
      guests: 2,
    });

    const fetcher = vi
      .fn<() => Promise<{ priceEur: number }>>()
      .mockResolvedValueOnce({ priceEur: 142 })
      .mockResolvedValueOnce({ priceEur: 138 });

    // 1. Cold miss
    const first = await client.getOrSet(key, fetcher, {
      ttlSeconds: CACHE_TTL_SECONDS.dealsFresh,
      staleTtlSeconds: CACHE_TTL_SECONDS.dealsStale,
    });
    expect(first.status).toBe("miss");
    expect(first.isStale).toBe(false);
    expect(first.data).toEqual({ priceEur: 142 });
    expect(first.cachedAt).toBe("2027-01-15T08:00:00.000Z");
    expect(first.freshUntil).toBe("2027-01-15T08:15:00.000Z");
    expect(first.expiresAt).toBe("2027-01-15T12:15:00.000Z");
    expect(first.backend).toBe("memory");
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 2. Fresh hit at +10 min
    clockMs += 10 * 60 * 1000;
    const second = await client.getOrSet(key, fetcher, {
      ttlSeconds: CACHE_TTL_SECONDS.dealsFresh,
      staleTtlSeconds: CACHE_TTL_SECONDS.dealsStale,
    });
    expect(second.status).toBe("hit");
    expect(second.isStale).toBe(false);
    expect(second.data).toEqual({ priceEur: 142 });
    expect(second.cachedAt).toBe("2027-01-15T08:00:00.000Z");
    expect(second.revalidationPromise).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 3. Stale hit at +20 min (returns stale data immediately + revalidates once)
    clockMs += 10 * 60 * 1000;
    const [staleA, staleB] = await Promise.all([
      client.getOrSet(key, fetcher, {
        ttlSeconds: CACHE_TTL_SECONDS.dealsFresh,
        staleTtlSeconds: CACHE_TTL_SECONDS.dealsStale,
      }),
      client.getOrSet(key, fetcher, {
        ttlSeconds: CACHE_TTL_SECONDS.dealsFresh,
        staleTtlSeconds: CACHE_TTL_SECONDS.dealsStale,
      }),
    ]);

    expect(staleA.status).toBe("stale");
    expect(staleA.isStale).toBe(true);
    expect(staleA.data).toEqual({ priceEur: 142 });
    expect(staleA.cachedAt).toBe("2027-01-15T08:00:00.000Z");
    expect(staleB.status).toBe("stale");
    expect(staleA.revalidationPromise).toBeDefined();
    expect(staleA.revalidationPromise).toBe(staleB.revalidationPromise);

    await staleA.revalidationPromise;
    expect(fetcher).toHaveBeenCalledTimes(2);

    // 4. Subsequent read sees freshly revalidated payload and updated cachedAt
    const refreshed = await client.get<{ priceEur: number }>(key);
    expect(refreshed).not.toBeNull();
    expect(refreshed?.status).toBe("hit");
    expect(refreshed?.data).toEqual({ priceEur: 138 });
    expect(refreshed?.cachedAt).toBe("2027-01-15T08:20:00.000Z");

    // 5. Hard expiry past fresh + stale window
    clockMs += (CACHE_TTL_SECONDS.dealsFresh + CACHE_TTL_SECONDS.dealsStale) * 1000;
    expect(await client.get(key)).toBeNull();
  });

  it("coalesces concurrent misses and handles background revalidation errors safely", async () => {
    let clockMs = Date.parse("2027-01-15T09:00:00.000Z");
    const backend = new MemoryCacheBackend({ now: () => clockMs });
    const client = new CacheClient(backend, { now: () => new Date(clockMs) });

    let resolveFetch: ((value: string) => void) | undefined;
    let markFetcherStarted: (() => void) | undefined;
    const fetcherStarted = new Promise<void>((resolve) => {
      markFetcherStarted = resolve;
    });
    const fetcher = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFetch = resolve;
          markFetcherStarted?.();
        }),
    );

    const p1 = client.getOrSet("deals:MIL:fri-sun:2", fetcher, {
      ttlSeconds: 60,
      staleTtlSeconds: 120,
    });
    const p2 = client.getOrSet("deals:MIL:fri-sun:2", fetcher, {
      ttlSeconds: 60,
      staleTtlSeconds: 120,
    });

    await fetcherStarted;
    await Promise.resolve();
    resolveFetch?.("porto-deal");
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(r1.data).toBe("porto-deal");
    expect(r2.data).toBe("porto-deal");

    // Trigger stale revalidation failure and verify zero unhandled rejections.
    clockMs += 90_000;
    const onRevalidateError = vi.fn();
    const failingFetcher = vi.fn().mockRejectedValue(new Error("Upstream 503"));

    const staleRes = await client.getOrSet(
      "deals:MIL:fri-sun:2",
      failingFetcher,
      {
        ttlSeconds: 60,
        staleTtlSeconds: 120,
        onRevalidateError,
      },
    );

    expect(staleRes.status).toBe("stale");
    expect(staleRes.data).toBe("porto-deal");
    await expect(staleRes.revalidationPromise).resolves.toBeUndefined();
    expect(onRevalidateError).toHaveBeenCalledTimes(1);
  });

  it("recovers from corrupted envelopes and backend outages without failing callers", async () => {
    const backend = new MemoryCacheBackend();
    const client = new CacheClient(backend);

    await backend.set("bad-json", "{not-valid-json", 60);
    expect(await client.get("bad-json")).toBeNull();
    expect(await backend.get("bad-json")).toBeNull();

    const failingBackend: CacheBackend = {
      kind: "upstash",
      get: vi.fn().mockRejectedValue(new Error("Redis timeout")),
      set: vi.fn().mockRejectedValue(new Error("Redis readonly")),
      del: vi.fn().mockResolvedValue(0),
      ping: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
    };

    const resilientClient = new CacheClient(failingBackend);
    const onBackendError = vi.fn();

    const result = await resilientClient.getOrSet(
      "deals:MIL:fri-sun:2",
      async () => ({ count: 6 }),
      {
        ttlSeconds: 60,
        onBackendError,
      },
    );

    expect(result.status).toBe("miss");
    expect(result.data).toEqual({ count: 6 });
    expect(result.backend).toBe("upstash");
    expect(onBackendError).toHaveBeenCalledTimes(2);

    const health = await resilientClient.ping();
    expect(health.ok).toBe(false);
    expect(health.backend).toBe("upstash");
    expect(health.error).toContain("ECONNREFUSED");
  });
});

describe("singleton and factory lifecycle", () => {
  it("uses in-memory fallback singleton when env vars are unset and supports lazy Redis client factories", async () => {
    delete process.env.REDIS_URL;
    delete process.env.REDIS_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const first = getCache();
    const second = getCache();
    expect(first).toBe(second);
    expect(first.backend).toBe("memory");

    await first.set("deals:MIL:fri-sun:2", { ok: true }, { ttlSeconds: 60 });
    expect((await first.get<{ ok: boolean }>("deals:MIL:fri-sun:2"))?.data).toEqual(
      { ok: true },
    );

    resetMemoryCache();
    expect(await first.get("deals:MIL:fri-sun:2")).toBeNull();

    const health = await first.ping();
    expect(health.ok).toBe(true);
    expect(health.backend).toBe("memory");

    // Verify lazy construction for Upstash & ioredis without opening live network connections.
    const upstashClient = createCacheClient({
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "demo-token",
    });
    expect(upstashClient.backend).toBe("upstash");
    await upstashClient.close();

    const ioredisClient = createCacheClient({
      REDIS_URL: "redis://127.0.0.1:6399",
    });
    expect(ioredisClient.backend).toBe("ioredis");
    await ioredisClient.close();
  });
});
