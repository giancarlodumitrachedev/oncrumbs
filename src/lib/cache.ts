import { Redis as UpstashRedis } from "@upstash/redis";
import IoRedis from "ioredis";
import {
  GuestCountSchema,
  IataCodeSchema,
  WeekendWindowSchema,
  type GuestCount,
  type WeekendWindow,
} from "@/types/deal";
import { WeekendIdSchema, type WeekendId } from "@/types/search";

export type CacheBackendKind = "upstash" | "ioredis" | "memory";
export type CacheHitStatus = "hit" | "stale" | "miss";
export type CronFreshnessJob = "flights" | "hotels" | "deals";
export type DealsCacheWeekendKey = WeekendId | WeekendWindow;

const CACHE_ENVELOPE_VERSION = 1 as const;
const DEFAULT_MEMORY_MAX_ENTRIES = 500;
const DEFAULT_IOREDIS_CONNECT_TIMEOUT_MS = 5_000;
const KEY_SEGMENT_PATTERN = /^[a-zA-Z0-9._-]+$/;

/**
 * Standard TTL constants (in seconds) aligned with SPEC.md's 3-tier cadence.
 */
export const CACHE_TTL_SECONDS = {
  /** Tier-1 weekend deals matrix: fresh for 15m, stale-servable up to 4h. */
  dealsFresh: 15 * 60,
  dealsStale: 4 * 60 * 60,
  /** Trap alerts follow the same Tier-1 matrix cadence. */
  trapsFresh: 15 * 60,
  trapsStale: 4 * 60 * 60,
  /** Tier-2 live verification cache (5 min hard TTL, no stale serving). */
  dealVerify: 5 * 60,
  /** Latest cron job freshness metadata (24h retention). */
  cronFreshness: 24 * 60 * 60,
} as const;

export interface CacheEnvelope<T> {
  v: typeof CACHE_ENVELOPE_VERSION;
  data: T;
  cachedAt: string;
  freshUntil: string;
  expiresAt: string;
}

export interface CacheReadResult<T> {
  data: T;
  cachedAt: string;
  freshUntil: string;
  expiresAt: string;
  isStale: boolean;
  status: "hit" | "stale";
  backend: CacheBackendKind;
}

export interface CacheGetOrSetResult<T> {
  data: T;
  cachedAt: string;
  freshUntil: string;
  expiresAt: string;
  isStale: boolean;
  status: CacheHitStatus;
  backend: CacheBackendKind;
  /**
   * Present when a stale entry triggered background revalidation.
   * Already error-handled so callers may ignore it or pass it to Next.js `after()`.
   */
  revalidationPromise?: Promise<void>;
}

export interface CacheSetOptions {
  /** Freshness TTL in seconds (must be > 0). */
  ttlSeconds: number;
  /** Additional stale-while-revalidate window in seconds (default 0). */
  staleTtlSeconds?: number;
  /** Optional deterministic timestamp override (ISO-8601 UTC / Date). */
  now?: Date;
}

export interface CacheGetOrSetOptions extends CacheSetOptions {
  /** Optional error hook for background SWR failures. */
  onRevalidateError?: (error: unknown) => void;
  /** Optional error hook when the Redis backend fails and falls through to `fetcher`. */
  onBackendError?: (error: unknown) => void;
}

export interface CacheHealthResult {
  ok: boolean;
  backend: CacheBackendKind;
  latencyMs: number;
  error?: string;
}

export interface CacheBackend {
  readonly kind: CacheBackendKind;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(...keys: string[]): Promise<number>;
  ping(): Promise<string>;
  close?(): Promise<void>;
}

export type ResolvedCacheConfig =
  | { kind: "upstash"; url: string; token: string }
  | { kind: "ioredis"; url: string }
  | { kind: "memory" };

// --- Deterministic Cache Key Builders ---

function normalizeOriginIata(origin: string): string {
  return IataCodeSchema.parse(origin.trim().toUpperCase());
}

function normalizeWeekendKey(weekend: string): DealsCacheWeekendKey {
  const normalized = weekend.trim().toLowerCase();
  const windowMatch = WeekendWindowSchema.safeParse(normalized);
  if (windowMatch.success) {
    return windowMatch.data;
  }
  return WeekendIdSchema.parse(normalized);
}

function normalizeGuestCount(guests: number): GuestCount {
  return GuestCountSchema.parse(guests);
}

function normalizeKeySegment(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (!trimmed || !KEY_SEGMENT_PATTERN.test(trimmed)) {
    throw new Error(
      `Invalid cache key segment for ${fieldName}: must match ${KEY_SEGMENT_PATTERN.source}.`,
    );
  }
  return trimmed;
}

/**
 * Builds deterministic Tier-1 weekend deals cache key:
 * `deals:{origin}:{weekend}:{guests}` (e.g. `deals:MIL:2027-01-15_fri-sun:2`).
 */
export function buildDealsCacheKey(params: {
  origin: string;
  weekend: string;
  guests: GuestCount;
}): string {
  const origin = normalizeOriginIata(params.origin);
  const weekend = normalizeWeekendKey(params.weekend);
  const guests = normalizeGuestCount(params.guests);
  return `deals:${origin}:${weekend}:${guests}`;
}

/**
 * Builds deterministic Trap Alerts cache key:
 * `traps:{origin}:{weekend}` (e.g. `traps:MIL:2027-01-15_fri-sun`).
 */
export function buildTrapAlertsCacheKey(params: {
  origin: string;
  weekend: string;
}): string {
  const origin = normalizeOriginIata(params.origin);
  const weekend = normalizeWeekendKey(params.weekend);
  return `traps:${origin}:${weekend}`;
}

/**
 * Builds deterministic Tier-2 live verification cache key:
 * `verify:{dealId}:{hotelId}:{guests}`.
 */
export function buildDealVerifyCacheKey(params: {
  dealId: string;
  hotelId: string;
  guests: GuestCount;
}): string {
  const dealId = normalizeKeySegment(params.dealId, "dealId");
  const hotelId = normalizeKeySegment(params.hotelId, "hotelId");
  const guests = normalizeGuestCount(params.guests);
  return `verify:${dealId}:${hotelId}:${guests}`;
}

/**
 * Builds deterministic cron freshness metadata key:
 * `cron:freshness:{job}`.
 */
export function buildCronFreshnessCacheKey(job: CronFreshnessJob): string {
  return `cron:freshness:${job}`;
}

// --- Configuration & URL Validation ---

function validateUrlWithProtocols(
  rawUrl: string,
  envName: string,
  allowedProtocols: readonly string[],
): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(
      `${envName} is not a valid URL. Expected ${allowedProtocols.join(" or ")}.`,
    );
  }

  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(
      `${envName} must use ${allowedProtocols.join(" or ")} (received ${parsed.protocol}).`,
    );
  }

  if (!parsed.hostname) {
    throw new Error(`${envName} must include a hostname.`);
  }

  return rawUrl;
}

/**
 * Resolves cache backend configuration from environment variables without ever
 * leaking tokens or passwords in thrown errors:
 * 1. `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` -> Upstash REST
 * 2. `REDIS_URL` (`https://` / `http://`) + `REDIS_TOKEN` / `UPSTASH_REDIS_REST_TOKEN` -> Upstash REST
 * 3. `REDIS_URL` (`redis://` / `rediss://`) -> `ioredis`
 * 4. Unset -> local in-memory dev fallback
 */
export function resolveCacheConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ResolvedCacheConfig {
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const redisUrl = env.REDIS_URL?.trim();
  const redisToken = env.REDIS_TOKEN?.trim();

  if (upstashUrl || (upstashToken && !redisUrl)) {
    if (!upstashUrl || !upstashToken) {
      throw new Error(
        "Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together.",
      );
    }
    return {
      kind: "upstash",
      url: validateUrlWithProtocols(upstashUrl, "UPSTASH_REDIS_REST_URL", [
        "https:",
        "http:",
      ]),
      token: upstashToken,
    };
  }

  if (redisUrl) {
    let parsed: URL;
    try {
      parsed = new URL(redisUrl);
    } catch {
      throw new Error(
        "REDIS_URL is not a valid URL. Expected redis://, rediss://, or https://.",
      );
    }

    if (!parsed.hostname) {
      throw new Error("REDIS_URL must include a hostname.");
    }

    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      const token = redisToken || upstashToken;
      if (!token) {
        throw new Error(
          "REDIS_URL uses HTTP(S) REST transport but neither REDIS_TOKEN nor UPSTASH_REDIS_REST_TOKEN is set.",
        );
      }
      return { kind: "upstash", url: redisUrl, token };
    }

    if (parsed.protocol === "redis:" || parsed.protocol === "rediss:") {
      return { kind: "ioredis", url: redisUrl };
    }

    throw new Error(
      `REDIS_URL must use redis://, rediss://, or https:// (received ${parsed.protocol}).`,
    );
  }

  return { kind: "memory" };
}

export function isRedisConfigured(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  try {
    return resolveCacheConfig(env).kind !== "memory";
  } catch {
    return false;
  }
}

// --- Envelope Helpers ---

function normalizeTtl(ttlSeconds: number, staleTtlSeconds = 0): {
  freshMs: number;
  hardTtlSeconds: number;
  hardExpiryMs: number;
} {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error("Cache ttlSeconds must be a finite positive number.");
  }
  if (!Number.isFinite(staleTtlSeconds) || staleTtlSeconds < 0) {
    throw new Error(
      "Cache staleTtlSeconds must be a finite non-negative number.",
    );
  }

  const freshMs = Math.round(ttlSeconds * 1000);
  const totalSeconds = ttlSeconds + staleTtlSeconds;
  const hardTtlSeconds = Math.max(1, Math.ceil(totalSeconds));
  const hardExpiryMs = Math.round(totalSeconds * 1000);

  return { freshMs, hardTtlSeconds, hardExpiryMs };
}

function createEnvelope<T>(
  data: T,
  options: CacheSetOptions,
): { envelope: CacheEnvelope<T>; hardTtlSeconds: number } {
  const { freshMs, hardTtlSeconds, hardExpiryMs } = normalizeTtl(
    options.ttlSeconds,
    options.staleTtlSeconds ?? 0,
  );
  const nowMs = (options.now ?? new Date()).getTime();

  return {
    envelope: {
      v: CACHE_ENVELOPE_VERSION,
      data,
      cachedAt: new Date(nowMs).toISOString(),
      freshUntil: new Date(nowMs + freshMs).toISOString(),
      expiresAt: new Date(nowMs + hardExpiryMs).toISOString(),
    },
    hardTtlSeconds,
  };
}

function parseEnvelope<T>(raw: string): CacheEnvelope<T> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.v !== CACHE_ENVELOPE_VERSION ||
      typeof candidate.cachedAt !== "string" ||
      typeof candidate.freshUntil !== "string" ||
      typeof candidate.expiresAt !== "string" ||
      !("data" in candidate)
    ) {
      return null;
    }

    if (
      Number.isNaN(Date.parse(candidate.cachedAt)) ||
      Number.isNaN(Date.parse(candidate.freshUntil)) ||
      Number.isNaN(Date.parse(candidate.expiresAt))
    ) {
      return null;
    }

    return parsed as CacheEnvelope<T>;
  } catch {
    return null;
  }
}

// --- Cache Backends ---

interface MemoryEntry {
  value: string;
  expiresAtMs: number;
}

/**
 * Bounded in-memory cache backend with TTL expiration for local dev and tests.
 */
export class MemoryCacheBackend implements CacheBackend {
  readonly kind = "memory" as const;
  private readonly store = new Map<string, MemoryEntry>();
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options?: { maxEntries?: number; now?: () => number }) {
    const maxEntries = options?.maxEntries ?? DEFAULT_MEMORY_MAX_ENTRIES;
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error("MemoryCacheBackend maxEntries must be a positive integer.");
    }
    this.maxEntries = maxEntries;
    this.now = options?.now ?? (() => Date.now());
  }

  get size(): number {
    this.pruneExpired();
    return this.store.size;
  }

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }

    if (entry.expiresAtMs <= this.now()) {
      this.store.delete(key);
      return null;
    }

    // Refresh insertion order for lightweight LRU eviction.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new Error("MemoryCacheBackend ttlSeconds must be > 0.");
    }

    this.store.delete(key);
    if (this.store.size >= this.maxEntries) {
      this.pruneExpired();
    }
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.store.delete(oldestKey);
    }

    this.store.set(key, {
      value,
      expiresAtMs: this.now() + Math.round(ttlSeconds * 1000),
    });
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }
    const currentMs = this.now();
    let deleted = 0;
    for (const key of keys) {
      const entry = this.store.get(key);
      if (entry) {
        this.store.delete(key);
        if (entry.expiresAtMs > currentMs) {
          deleted += 1;
        }
      }
    }
    return deleted;
  }

  async ping(): Promise<string> {
    return "PONG";
  }

  clear(): void {
    this.store.clear();
  }

  private pruneExpired(): void {
    const currentMs = this.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAtMs <= currentMs) {
        this.store.delete(key);
      }
    }
  }
}

class UpstashCacheBackend implements CacheBackend {
  readonly kind = "upstash" as const;
  private readonly client: UpstashRedis;

  constructor(config: { url: string; token: string }) {
    this.client = new UpstashRedis({
      url: config.url,
      token: config.token,
      automaticDeserialization: false,
    });
  }

  async get(key: string): Promise<string | null> {
    const value = await this.client.get<string>(key);
    return typeof value === "string" ? value : null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.client.set(key, value, { ex: Math.max(1, Math.ceil(ttlSeconds)) });
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }
    return this.client.del(...keys);
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }
}

class IoRedisCacheBackend implements CacheBackend {
  readonly kind = "ioredis" as const;
  private readonly client: IoRedis;

  constructor(url: string) {
    this.client = new IoRedis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: DEFAULT_IOREDIS_CONNECT_TIMEOUT_MS,
      retryStrategy: (times) =>
        times > 2 ? null : Math.min(times * 100, 500),
    });

    // Prevent unhandled EventEmitter errors when Redis temporarily disconnects.
    this.client.on("error", () => {});
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.client.set(key, value, "EX", Math.max(1, Math.ceil(ttlSeconds)));
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }
    return this.client.del(...keys);
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async close(): Promise<void> {
    if (this.client.status === "wait" || this.client.status === "end") {
      this.client.disconnect(false);
      return;
    }
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect(false);
    }
  }
}

// --- Cache Client with SWR Envelope & Request Coalescing ---

export class CacheClient {
  private readonly backendImpl: CacheBackend;
  private readonly now: () => Date;
  private readonly inflightFetches = new Map<string, Promise<CacheEnvelope<unknown>>>();
  private readonly inflightRevalidations = new Map<string, Promise<void>>();

  constructor(backend: CacheBackend, options?: { now?: () => Date }) {
    this.backendImpl = backend;
    this.now = options?.now ?? (() => new Date());
  }

  get backend(): CacheBackendKind {
    return this.backendImpl.kind;
  }

  async get<T>(
    key: string,
    options?: { now?: Date },
  ): Promise<CacheReadResult<T> | null> {
    const raw = await this.backendImpl.get(key);
    if (raw === null) {
      return null;
    }

    const envelope = parseEnvelope<T>(raw);
    if (!envelope) {
      // Drop corrupted/legacy entries so subsequent reads recover cleanly.
      await this.backendImpl.del(key).catch(() => {});
      return null;
    }

    const nowMs = (options?.now ?? this.now()).getTime();
    const expiresAtMs = Date.parse(envelope.expiresAt);
    if (nowMs >= expiresAtMs) {
      await this.backendImpl.del(key).catch(() => {});
      return null;
    }

    const freshUntilMs = Date.parse(envelope.freshUntil);
    const isStale = nowMs >= freshUntilMs;

    return {
      data: envelope.data,
      cachedAt: envelope.cachedAt,
      freshUntil: envelope.freshUntil,
      expiresAt: envelope.expiresAt,
      isStale,
      status: isStale ? "stale" : "hit",
      backend: this.backendImpl.kind,
    };
  }

  async set<T>(
    key: string,
    data: T,
    options: CacheSetOptions,
  ): Promise<CacheEnvelope<T>> {
    const { envelope, hardTtlSeconds } = createEnvelope(data, {
      ...options,
      now: options.now ?? this.now(),
    });
    await this.backendImpl.set(key, JSON.stringify(envelope), hardTtlSeconds);
    return envelope;
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }
    return this.backendImpl.del(...keys);
  }

  /**
   * Read-through cache helper with Stale-While-Revalidate (SWR) and per-key
   * in-flight deduplication:
   * - Fresh hit -> returns immediately without invoking `fetcher`.
   * - Stale hit -> returns stale payload immediately (keeping honest `cachedAt`)
   *   and refreshes in the background once per key.
   * - Miss or backend read error -> executes `fetcher`, caches result, and
   *   returns fresh metadata.
   */
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheGetOrSetOptions,
  ): Promise<CacheGetOrSetResult<T>> {
    // Validate TTL bounds upfront even on cache hits so misconfigurations fail fast.
    normalizeTtl(options.ttlSeconds, options.staleTtlSeconds ?? 0);

    const readNow = options.now ?? this.now();
    let cached: CacheReadResult<T> | null = null;
    try {
      cached = await this.get<T>(key, { now: readNow });
    } catch (error) {
      options.onBackendError?.(error);
    }

    if (cached && !cached.isStale) {
      return {
        ...cached,
        status: "hit",
      };
    }

    if (cached && cached.isStale) {
      const revalidationPromise = this.scheduleRevalidation(
        key,
        fetcher,
        options,
      );
      return {
        ...cached,
        status: "stale",
        revalidationPromise,
      };
    }

    const envelope = await this.fetchAndStoreCoalesced(key, fetcher, options);
    return {
      data: envelope.data,
      cachedAt: envelope.cachedAt,
      freshUntil: envelope.freshUntil,
      expiresAt: envelope.expiresAt,
      isStale: false,
      status: "miss",
      backend: this.backendImpl.kind,
    };
  }

  async ping(): Promise<CacheHealthResult> {
    const startMs = Date.now();
    try {
      const reply = await this.backendImpl.ping();
      const latencyMs = Math.max(0, Date.now() - startMs);
      const ok = reply.toUpperCase() === "PONG";
      return ok
        ? { ok: true, backend: this.backendImpl.kind, latencyMs }
        : {
            ok: false,
            backend: this.backendImpl.kind,
            latencyMs,
            error: `Unexpected Redis PING response: ${reply}`,
          };
    } catch (error) {
      return {
        ok: false,
        backend: this.backendImpl.kind,
        latencyMs: Math.max(0, Date.now() - startMs),
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async close(): Promise<void> {
    this.inflightFetches.clear();
    this.inflightRevalidations.clear();
    if (this.backendImpl.close) {
      await this.backendImpl.close();
    }
  }

  private scheduleRevalidation<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheGetOrSetOptions,
  ): Promise<void> {
    const existing = this.inflightRevalidations.get(key);
    if (existing) {
      return existing;
    }

    const task = (async () => {
      try {
        const freshData = await fetcher();
        await this.set(key, freshData, {
          ttlSeconds: options.ttlSeconds,
          staleTtlSeconds: options.staleTtlSeconds,
          now: options.now ?? this.now(),
        });
      } catch (error) {
        options.onRevalidateError?.(error);
      } finally {
        this.inflightRevalidations.delete(key);
      }
    })();

    this.inflightRevalidations.set(key, task);
    return task;
  }

  private async fetchAndStoreCoalesced<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheGetOrSetOptions,
  ): Promise<CacheEnvelope<T>> {
    const existing = this.inflightFetches.get(key);
    if (existing) {
      return existing as Promise<CacheEnvelope<T>>;
    }

    const task = (async (): Promise<CacheEnvelope<T>> => {
      try {
        const freshData = await fetcher();
        const writeNow = options.now ?? this.now();
        const { envelope, hardTtlSeconds } = createEnvelope(freshData, {
          ttlSeconds: options.ttlSeconds,
          staleTtlSeconds: options.staleTtlSeconds,
          now: writeNow,
        });

        try {
          await this.backendImpl.set(
            key,
            JSON.stringify(envelope),
            hardTtlSeconds,
          );
        } catch (error) {
          options.onBackendError?.(error);
        }

        return envelope;
      } finally {
        this.inflightFetches.delete(key);
      }
    })();

    this.inflightFetches.set(key, task as Promise<CacheEnvelope<unknown>>);
    return task;
  }
}

// --- Factory & HMR-Safe Process Singleton ---

interface GlobalCacheState {
  client?: CacheClient;
  memoryBackend?: MemoryCacheBackend;
}

const GLOBAL_CACHE_KEY = Symbol.for("oncrumbs.cache.state");

function getGlobalCacheState(): GlobalCacheState {
  const globalRecord = globalThis as Record<
    symbol,
    GlobalCacheState | undefined
  >;
  if (!globalRecord[GLOBAL_CACHE_KEY]) {
    globalRecord[GLOBAL_CACHE_KEY] = {};
  }
  return globalRecord[GLOBAL_CACHE_KEY];
}

export function createCacheClient(
  backendOrEnv?:
    | CacheBackend
    | Readonly<Record<string, string | undefined>>,
  options?: { now?: () => Date; memoryMaxEntries?: number },
): CacheClient {
  if (
    backendOrEnv &&
    typeof backendOrEnv === "object" &&
    "kind" in backendOrEnv &&
    typeof backendOrEnv.get === "function" &&
    typeof backendOrEnv.set === "function"
  ) {
    return new CacheClient(backendOrEnv as CacheBackend, {
      now: options?.now,
    });
  }

  const config = resolveCacheConfig(
    backendOrEnv as Readonly<Record<string, string | undefined>> | undefined,
  );

  if (config.kind === "upstash") {
    return new CacheClient(new UpstashCacheBackend(config), {
      now: options?.now,
    });
  }

  if (config.kind === "ioredis") {
    return new CacheClient(new IoRedisCacheBackend(config.url), {
      now: options?.now,
    });
  }

  const memoryBackend = new MemoryCacheBackend({
    maxEntries: options?.memoryMaxEntries,
    now: options?.now ? () => options.now!().getTime() : undefined,
  });
  return new CacheClient(memoryBackend, { now: options?.now });
}

/**
 * Returns the process-wide singleton `CacheClient` (HMR-safe via `globalThis`).
 * Falls back cleanly to a bounded in-memory store when Redis env vars are unset.
 */
export function getCache(): CacheClient {
  const state = getGlobalCacheState();
  if (!state.client) {
    const config = resolveCacheConfig();
    if (config.kind === "memory") {
      if (!state.memoryBackend) {
        state.memoryBackend = new MemoryCacheBackend();
      }
      state.client = new CacheClient(state.memoryBackend);
    } else if (config.kind === "upstash") {
      state.client = new CacheClient(new UpstashCacheBackend(config));
    } else {
      state.client = new CacheClient(new IoRedisCacheBackend(config.url));
    }
  }
  return state.client;
}

/**
 * Closes any active Redis connection and resets the singleton cache handle.
 */
export async function closeCache(): Promise<void> {
  const state = getGlobalCacheState();
  const activeClient = state.client;
  state.client = undefined;
  state.memoryBackend?.clear();
  state.memoryBackend = undefined;
  if (activeClient) {
    await activeClient.close();
  }
}

/**
 * Clears in-memory fallback entries without tearing down Redis clients.
 */
export function resetMemoryCache(): void {
  getGlobalCacheState().memoryBackend?.clear();
}
