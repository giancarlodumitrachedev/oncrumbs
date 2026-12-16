import { randomUUID } from "node:crypto";
import { gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured, type Database } from "@/db";
import {
  cachedHotels,
  cities,
  type NewCachedHotelRow,
} from "@/db/schema";
import {
  createHotelAffiliateUrlBuilder,
  type BuildHotelAffiliateLinkParams,
} from "@/lib/affiliate/hotel-links";
import {
  buildCronFreshnessCacheKey,
  CACHE_TTL_SECONDS,
  getCache,
  type CacheClient,
} from "@/lib/cache";
import { verifyCronRequest } from "@/lib/cron/auth";
import {
  getHotelProviderEnv,
  isEnvValidationError,
  parseServerEnv,
  type EnvInput,
} from "@/lib/env";
import {
  DEFAULT_WEEKEND_COUNT,
  getBookableWeekendSlots,
  type BookableWeekendSlot,
} from "@/lib/flights/normalize";
import {
  curateWeekendHotels,
  toCachedHotelRow,
} from "@/lib/hotels/curate";
import { isHttpError } from "@/lib/http";
import {
  createHotelProviderClient,
  isHotelProviderApiError,
  type HotelApiProvider,
  type HotelProviderClient,
} from "@/lib/providers/hotels";
import {
  CitySlugSchema,
  GuestCountSchema,
  WEEKEND_WINDOWS,
  WeekendWindowSchema,
  type CityDestination,
  type GuestCount,
  type WeekendWindow,
} from "@/types/deal";

export const DEFAULT_HOTEL_SYNC_CONCURRENCY = 2;
export const MAX_HOTEL_SYNC_CONCURRENCY = 5;
export const DEFAULT_HOTEL_SYNC_MIN_DELAY_MS = 250;
export const MAX_HOTEL_SYNC_MIN_DELAY_MS = 10_000;
export const DEFAULT_HOTEL_SYNC_MAX_REQUESTS = 40;
export const MAX_HOTEL_SYNC_MAX_REQUESTS = 500;
export const DEFAULT_HOTEL_SYNC_MAX_DURATION_MS = 45_000;
export const MAX_HOTEL_SYNC_MAX_DURATION_MS = 55_000;
export const DEFAULT_HOTEL_LIMIT_PER_CITY = 30;
export const DEFAULT_HOTEL_UPSERT_CHUNK_SIZE = 150;

export type HotelBudgetExhaustedReason =
  | "max_requests"
  | "max_credits"
  | "max_duration"
  | "rate_limited"
  | "aborted";

export type HotelSyncCity = Pick<
  CityDestination,
  "slug" | "name" | "country" | "iata" | "centerLat" | "centerLng"
>;

export interface SyncHotelsQueryParams {
  cities?: string[];
  batchIndex?: number;
  batchSize?: number;
  weekendCount: number;
  windows: WeekendWindow[];
  guests: GuestCount[];
  concurrency: number;
  minDelayMs: number;
  maxRequests: number;
  maxCredits?: number;
  maxDurationMs: number;
  limitPerCity: number;
  force: boolean;
  allowExtremeBudgetFallback: boolean;
}

export interface HotelSyncTaskResult {
  citySlug: string;
  weekendWindow: WeekendWindow;
  checkInDate: string;
  checkOutDate: string;
  guests: GuestCount;
  status: "ok" | "skipped_fresh" | "skipped_budget" | "error";
  apiRequests: number;
  creditsCharged: number;
  rawHotelsFetched: number;
  curatedHotels: number;
  rowsUpserted: number;
  usedExtremeBudgetFallback: boolean;
  durationMs: number;
  budgetReason?: HotelBudgetExhaustedReason;
  errorCode?: string;
  errorMessage?: string;
}

export interface HotelSyncFreshnessRecord {
  job: "hotels";
  runId: string;
  provider: HotelApiProvider;
  status: "ok" | "partial";
  syncedAt: string;
  durationMs: number;
  tasksPlanned: number;
  tasksSucceeded: number;
  tasksFailed: number;
  tasksSkippedFresh: number;
  tasksSkippedBudget: number;
  rowsUpserted: number;
  apiRequestsTotal: number;
  creditsChargedTotal: number;
}

export interface SyncHotelsSummary {
  ok: boolean;
  runId: string;
  provider: HotelApiProvider;
  status: "ok" | "partial" | "failed";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  citiesTotal: number;
  slotsTotal: number;
  tasksPlanned: number;
  tasksSucceeded: number;
  tasksFailed: number;
  tasksSkippedFresh: number;
  tasksSkippedBudget: number;
  budgetExhausted: boolean;
  budgetExhaustedReason?: HotelBudgetExhaustedReason;
  apiRequestsTotal: number;
  creditsChargedTotal: number;
  rawHotelsTotal: number;
  curatedHotelsTotal: number;
  rowsUpsertedTotal: number;
  freshnessCached: boolean;
  tasks: HotelSyncTaskResult[];
}

export interface HotelSyncLogger {
  info(payload: Record<string, unknown>): void;
  error(payload: Record<string, unknown>): void;
}

export interface HotelSyncRepository {
  getDestinationCities(): Promise<HotelSyncCity[]>;
  getFreshSlotKeys(now: Date): Promise<Set<string>>;
  upsertCachedHotels(rows: readonly NewCachedHotelRow[]): Promise<number>;
}

export interface HotelSyncAffiliateConfig {
  affiliateId?: string;
  affiliateBaseUrl?: string;
  marker?: string;
  trs?: string;
  programId?: string;
  mode?: BuildHotelAffiliateLinkParams["mode"];
}

export interface RunHotelSyncDeps {
  repository: HotelSyncRepository;
  hotelsClient: Pick<HotelProviderClient, "provider" | "searchRates">;
  affiliate?: HotelSyncAffiliateConfig;
  cache?: Pick<CacheClient, "set">;
  logger?: HotelSyncLogger;
  now?: () => Date;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  runId?: string;
  signal?: AbortSignal;
}

export interface RunHotelSyncOptions {
  cities?: readonly string[];
  batchIndex?: number;
  batchSize?: number;
  weekendCount?: number;
  windows?: readonly WeekendWindow[];
  guests?: readonly GuestCount[];
  concurrency?: number;
  minDelayMs?: number;
  maxRequests?: number;
  maxCredits?: number;
  maxDurationMs?: number;
  limitPerCity?: number;
  force?: boolean;
  allowExtremeBudgetFallback?: boolean;
}

// --- Slot Keys & Query Parsing ---

export function buildHotelSlotKey(params: {
  citySlug: string;
  weekendWindow: WeekendWindow;
  checkInDate: string;
  guests: GuestCount;
}): string {
  return `${params.citySlug.trim().toLowerCase()}|${params.weekendWindow}|${params.checkInDate}|${params.guests}`;
}

const NonNegativeIntStringSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "must be a non-negative integer")
  .transform((value) => Number(value));

const BooleanFlagQuerySchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(
    (value) => value === "1" || value === "true" || value === "0" || value === "false",
    "must be 1, 0, true, or false",
  )
  .transform((value) => value === "1" || value === "true");

const SyncHotelsQuerySchema = z
  .object({
    cities: z
      .string()
      .trim()
      .min(1)
      .transform((raw) =>
        Array.from(
          new Set(
            raw
              .split(",")
              .map((part) => part.trim().toLowerCase())
              .filter(Boolean),
          ),
        ),
      )
      .pipe(z.array(CitySlugSchema).min(1).max(50))
      .optional(),
    batchIndex: NonNegativeIntStringSchema.refine(
      (n) => n >= 0 && n <= 100,
      "batchIndex must be between 0 and 100",
    ).optional(),
    batchSize: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= 50,
      "batchSize must be between 1 and 50",
    ).optional(),
    weekendCount: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= 12,
      "weekendCount must be between 1 and 12",
    ).default(DEFAULT_WEEKEND_COUNT),
    windows: z
      .string()
      .trim()
      .min(1)
      .transform((raw) =>
        Array.from(
          new Set(
            raw
              .split(",")
              .map((part) => part.trim().toLowerCase())
              .filter(Boolean),
          ),
        ),
      )
      .pipe(z.array(WeekendWindowSchema).min(1).max(WEEKEND_WINDOWS.length))
      .default([...WEEKEND_WINDOWS]),
    guests: z
      .string()
      .trim()
      .min(1)
      .transform((raw) =>
        Array.from(
          new Set(
            raw
              .split(",")
              .map((part) => Number(part.trim()))
              .filter((value) => !Number.isNaN(value)),
          ),
        ),
      )
      .pipe(z.array(GuestCountSchema).min(1).max(2))
      .default([2]),
    concurrency: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= MAX_HOTEL_SYNC_CONCURRENCY,
      `concurrency must be between 1 and ${MAX_HOTEL_SYNC_CONCURRENCY}`,
    ).default(DEFAULT_HOTEL_SYNC_CONCURRENCY),
    minDelayMs: NonNegativeIntStringSchema.refine(
      (n) => n >= 0 && n <= MAX_HOTEL_SYNC_MIN_DELAY_MS,
      `minDelayMs must be between 0 and ${MAX_HOTEL_SYNC_MIN_DELAY_MS}`,
    ).default(DEFAULT_HOTEL_SYNC_MIN_DELAY_MS),
    maxRequests: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= MAX_HOTEL_SYNC_MAX_REQUESTS,
      `maxRequests must be between 1 and ${MAX_HOTEL_SYNC_MAX_REQUESTS}`,
    ).default(DEFAULT_HOTEL_SYNC_MAX_REQUESTS),
    maxCredits: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= 50_000,
      "maxCredits must be between 1 and 50000",
    ).optional(),
    maxDurationMs: NonNegativeIntStringSchema.refine(
      (n) => n >= 1_000 && n <= MAX_HOTEL_SYNC_MAX_DURATION_MS,
      `maxDurationMs must be between 1000 and ${MAX_HOTEL_SYNC_MAX_DURATION_MS}`,
    ).default(DEFAULT_HOTEL_SYNC_MAX_DURATION_MS),
    limitPerCity: NonNegativeIntStringSchema.refine(
      (n) => n >= 1 && n <= 100,
      "limitPerCity must be between 1 and 100",
    ).default(DEFAULT_HOTEL_LIMIT_PER_CITY),
    force: BooleanFlagQuerySchema.default(false),
    allowExtremeBudgetFallback: BooleanFlagQuerySchema.default(false),
  })
  .superRefine((query, ctx) => {
    if (query.batchIndex !== undefined && query.batchSize === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["batchSize"],
        message: "batchSize is required when batchIndex is specified",
      });
    }
  });

export function parseSyncHotelsQuery(
  searchParams: URLSearchParams,
):
  | { ok: true; data: SyncHotelsQueryParams }
  | { ok: false; error: string } {
  const raw: Record<string, string | undefined> = {
    cities: searchParams.get("cities") ?? undefined,
    batchIndex: searchParams.get("batchIndex") ?? undefined,
    batchSize: searchParams.get("batchSize") ?? undefined,
    weekendCount: searchParams.get("weekendCount") ?? undefined,
    windows: searchParams.get("windows") ?? undefined,
    guests: searchParams.get("guests") ?? undefined,
    concurrency: searchParams.get("concurrency") ?? undefined,
    minDelayMs: searchParams.get("minDelayMs") ?? undefined,
    maxRequests: searchParams.get("maxRequests") ?? undefined,
    maxCredits: searchParams.get("maxCredits") ?? undefined,
    maxDurationMs: searchParams.get("maxDurationMs") ?? undefined,
    limitPerCity: searchParams.get("limitPerCity") ?? undefined,
    force: searchParams.get("force") ?? undefined,
    allowExtremeBudgetFallback:
      searchParams.get("allowExtremeBudgetFallback") ?? undefined,
  };

  const parsed = SyncHotelsQuerySchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const key = issue.path.length > 0 ? issue.path.join(".") : "query";
        return `${key}: ${issue.message}`;
      })
      .join("; ");
    return { ok: false, error: `Invalid query parameters: ${details}` };
  }

  return { ok: true, data: parsed.data };
}

// --- Drizzle Repository & Batch Upsert Builder ---

type InsertExecutor = Pick<Database, "insert">;

/**
 * Builds an idempotent PostgreSQL bulk upsert into `cached_hotels` keyed by
 * the unique `(city_slug, weekend_window, check_in_date, guests, tier)` tuple.
 * Preserves existing primary-key `id` on conflict so `weekend_deals.selected_hotel_id`
 * foreign keys stay intact until `build-deals` recomputes deals.
 */
export function buildCachedHotelsUpsertQuery(
  executor: InsertExecutor,
  rows: readonly NewCachedHotelRow[],
) {
  return executor
    .insert(cachedHotels)
    .values([...rows])
    .onConflictDoUpdate({
      target: [
        cachedHotels.citySlug,
        cachedHotels.weekendWindow,
        cachedHotels.checkInDate,
        cachedHotels.guests,
        cachedHotels.tier,
      ],
      set: {
        checkOutDate: sql.raw(`excluded.${cachedHotels.checkOutDate.name}`),
        name: sql.raw(`excluded.${cachedHotels.name.name}`),
        stars: sql.raw(`excluded.${cachedHotels.stars.name}`),
        rating: sql.raw(`excluded.${cachedHotels.rating.name}`),
        reviewCount: sql.raw(`excluded.${cachedHotels.reviewCount.name}`),
        distanceKm: sql.raw(`excluded.${cachedHotels.distanceKm.name}`),
        perks: sql.raw(`excluded.${cachedHotels.perks.name}`),
        priceTotalEur: sql.raw(`excluded.${cachedHotels.priceTotalEur.name}`),
        pricePerNightEur: sql.raw(
          `excluded.${cachedHotels.pricePerNightEur.name}`,
        ),
        affiliateUrl: sql.raw(`excluded.${cachedHotels.affiliateUrl.name}`),
        partnerName: sql.raw(`excluded.${cachedHotels.partnerName.name}`),
        meetsQualityFloor: sql.raw(
          `excluded.${cachedHotels.meetsQualityFloor.name}`,
        ),
        foundAt: sql.raw(`excluded.${cachedHotels.foundAt.name}`),
        expiresAt: sql.raw(`excluded.${cachedHotels.expiresAt.name}`),
        updatedAt: sql`now()`,
      },
    });
}

export function createDrizzleHotelSyncRepository(
  database: Pick<Database, "select" | "insert" | "transaction">,
  chunkSize: number = DEFAULT_HOTEL_UPSERT_CHUNK_SIZE,
): HotelSyncRepository {
  const safeChunkSize = Math.max(1, Math.floor(chunkSize));

  return {
    async getDestinationCities(): Promise<HotelSyncCity[]> {
      const rows = await database
        .select({
          slug: cities.slug,
          name: cities.name,
          country: cities.country,
          iata: cities.iata,
          centerLat: cities.centerLat,
          centerLng: cities.centerLng,
        })
        .from(cities);

      return rows
        .map((row) => ({
          slug: row.slug.trim().toLowerCase(),
          name: row.name.trim(),
          country: row.country.trim(),
          iata: row.iata.trim().toUpperCase(),
          centerLat: row.centerLat,
          centerLng: row.centerLng,
        }))
        .sort((a, b) => a.slug.localeCompare(b.slug));
    },

    async getFreshSlotKeys(now: Date): Promise<Set<string>> {
      const rows = await database
        .select({
          citySlug: cachedHotels.citySlug,
          weekendWindow: cachedHotels.weekendWindow,
          checkInDate: cachedHotels.checkInDate,
          guests: cachedHotels.guests,
        })
        .from(cachedHotels)
        .where(gt(cachedHotels.expiresAt, now));

      const keys = new Set<string>();
      for (const row of rows) {
        if (row.guests === 1 || row.guests === 2) {
          keys.add(
            buildHotelSlotKey({
              citySlug: row.citySlug,
              weekendWindow: row.weekendWindow,
              checkInDate: row.checkInDate,
              guests: row.guests,
            }),
          );
        }
      }
      return keys;
    },

    async upsertCachedHotels(
      rows: readonly NewCachedHotelRow[],
    ): Promise<number> {
      if (rows.length === 0) {
        return 0;
      }

      await database.transaction(async (tx) => {
        for (let offset = 0; offset < rows.length; offset += safeChunkSize) {
          const chunk = rows.slice(offset, offset + safeChunkSize);
          await buildCachedHotelsUpsertQuery(tx, chunk);
        }
      });

      return rows.length;
    },
  };
}

// --- Quota Budget & Dispatch Pacing Controller ---

function defaultSleepWithAbort(
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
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

class HotelSyncQuotaController {
  private reservedRequests = 0;
  private creditsUsed = 0;
  private stopReason: HotelBudgetExhaustedReason | undefined;
  private nextDispatchAtMs = 0;
  private paceQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly config: {
      startedAtMs: number;
      maxRequests: number;
      maxCredits?: number;
      maxDurationMs: number;
      minDelayMs: number;
      now: () => Date;
      sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
      signal?: AbortSignal;
    },
  ) {}

  get exhaustedReason(): HotelBudgetExhaustedReason | undefined {
    return this.stopReason;
  }

  get postWaitStopReason(): HotelBudgetExhaustedReason | undefined {
    if (this.config.signal?.aborted) {
      this.stopReason = "aborted";
      return "aborted";
    }
    if (this.stopReason && this.stopReason !== "max_requests") {
      return this.stopReason;
    }
    const elapsedMs = Math.max(
      0,
      this.config.now().getTime() - this.config.startedAtMs,
    );
    if (elapsedMs >= this.config.maxDurationMs) {
      this.stopReason = "max_duration";
      return "max_duration";
    }
    return undefined;
  }

  markRateLimited(): void {
    if (!this.stopReason) {
      this.stopReason = "rate_limited";
    }
  }

  recordCredits(credits: number): void {
    if (Number.isFinite(credits) && credits > 0) {
      this.creditsUsed += credits;
      if (
        this.config.maxCredits !== undefined &&
        this.creditsUsed >= this.config.maxCredits &&
        !this.stopReason
      ) {
        this.stopReason = "max_credits";
      }
    }
  }

  /**
   * Atomically reserves a single upstream API request slot or returns the exact
   * budget exhaustion reason without dispatching an upstream call.
   */
  tryReserveRequest():
    | { allowed: true }
    | { allowed: false; reason: HotelBudgetExhaustedReason } {
    if (this.stopReason) {
      return { allowed: false, reason: this.stopReason };
    }
    if (this.config.signal?.aborted) {
      this.stopReason = "aborted";
      return { allowed: false, reason: "aborted" };
    }
    const elapsedMs = Math.max(
      0,
      this.config.now().getTime() - this.config.startedAtMs,
    );
    if (elapsedMs >= this.config.maxDurationMs) {
      this.stopReason = "max_duration";
      return { allowed: false, reason: "max_duration" };
    }
    if (
      this.config.maxCredits !== undefined &&
      this.creditsUsed >= this.config.maxCredits
    ) {
      this.stopReason = "max_credits";
      return { allowed: false, reason: "max_credits" };
    }
    if (this.reservedRequests >= this.config.maxRequests) {
      this.stopReason = "max_requests";
      return { allowed: false, reason: "max_requests" };
    }

    this.reservedRequests += 1;
    return { allowed: true };
  }

  /**
   * Serializes request start timestamps so upstream calls never burst faster
   * than `1 / minDelayMs` even under concurrent worker pools.
   */
  async waitForDispatchSlot(): Promise<void> {
    if (this.config.minDelayMs <= 0) {
      return;
    }

    const previous = this.paceQueue;
    let release!: () => void;
    this.paceQueue = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    try {
      const currentMs = this.config.now().getTime();
      const waitMs = Math.max(0, this.nextDispatchAtMs - currentMs);
      if (waitMs > 0) {
        await this.config.sleep(waitMs, this.config.signal);
      }
      this.nextDispatchAtMs =
        this.config.now().getTime() + this.config.minDelayMs;
    } finally {
      release();
    }
  }
}

// --- Pure Planning & Helper Utilities ---

interface PlannedHotelSyncTask {
  city: HotelSyncCity;
  slot: BookableWeekendSlot;
  guests: GuestCount;
  slotKey: string;
}

function selectCitiesToSync(
  availableCities: readonly HotelSyncCity[],
  options: RunHotelSyncOptions,
): HotelSyncCity[] {
  let target: HotelSyncCity[];

  if (options.cities && options.cities.length > 0) {
    const requested = new Set(
      options.cities.map((slug) => slug.trim().toLowerCase()),
    );
    target = availableCities.filter((city) => requested.has(city.slug));
  } else {
    target = [...availableCities];
  }

  if (options.batchSize !== undefined) {
    const batchIndex = options.batchIndex ?? 0;
    const start = batchIndex * options.batchSize;
    return target.slice(start, start + options.batchSize);
  }

  return target;
}

function buildSyncTaskPlan(params: {
  cities: readonly HotelSyncCity[];
  slots: readonly BookableWeekendSlot[];
  guests: readonly GuestCount[];
}): PlannedHotelSyncTask[] {
  // Iterate slots outer -> cities inner so nearest upcoming weekends populate across all cities first.
  const plan: PlannedHotelSyncTask[] = [];
  for (const slot of params.slots) {
    for (const guestCount of params.guests) {
      for (const city of params.cities) {
        plan.push({
          city,
          slot,
          guests: guestCount,
          slotKey: buildHotelSlotKey({
            citySlug: city.slug,
            weekendWindow: slot.window,
            checkInDate: slot.departDate,
            guests: guestCount,
          }),
        });
      }
    }
  }
  return plan;
}

async function runWithConcurrency<TInput, TOutput>(
  items: readonly TInput[],
  concurrency: number,
  worker: (item: TInput, index: number) => Promise<TOutput>,
): Promise<TOutput[]> {
  const safeConcurrency = Math.max(
    1,
    Math.min(concurrency, items.length || 1),
  );
  const results = new Array<TOutput>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const currentIndex = cursor;
      cursor += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from({ length: safeConcurrency }, () => next()),
  );
  return results;
}

function extractSafeErrorInfo(error: unknown): {
  code: string;
  message: string;
  isRateLimited: boolean;
} {
  if (isHttpError(error)) {
    return {
      code: error.code,
      message: error.message,
      isRateLimited: error.status === 429,
    };
  }
  if (isHotelProviderApiError(error)) {
    return {
      code: error.code,
      message: error.message,
      isRateLimited: false,
    };
  }
  if (isEnvValidationError(error)) {
    return { code: error.code, message: error.message, isRateLimited: false };
  }
  if (error instanceof Error) {
    return {
      code: error.name || "ERROR",
      message: error.message,
      isRateLimited: false,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: "Unexpected hotel sync failure",
    isRateLimited: false,
  };
}

const defaultLogger: HotelSyncLogger = {
  info(payload) {
    console.info(JSON.stringify(payload));
  },
  error(payload) {
    console.error(JSON.stringify(payload));
  },
};

// --- Core Rate-Limited Hotel Sync Worker ---

/**
 * Syncs weekend hotel rates across batched EU destinations and upcoming weekend
 * slots into `cached_hotels` with bounded concurrency, request pacing, hard
 * request/credit/duration quota budgets, freshness skipping, per-task error
 * isolation, and structured JSON metrics logging.
 */
export async function runHotelSync(
  deps: RunHotelSyncDeps,
  options: RunHotelSyncOptions = {},
): Promise<SyncHotelsSummary> {
  const now = deps.now ?? (() => new Date());
  const sleep = deps.sleep ?? defaultSleepWithAbort;
  const logger = deps.logger ?? defaultLogger;
  const runId = deps.runId ?? randomUUID();
  const startedDate = now();
  const startedAtMs = startedDate.getTime();

  const weekendCount = options.weekendCount ?? DEFAULT_WEEKEND_COUNT;
  const allowedWindows = new Set<WeekendWindow>(
    options.windows && options.windows.length > 0
      ? options.windows
      : WEEKEND_WINDOWS,
  );
  const guestsList: GuestCount[] =
    options.guests && options.guests.length > 0 ? [...options.guests] : [2];
  const concurrency = Math.max(
    1,
    Math.min(
      MAX_HOTEL_SYNC_CONCURRENCY,
      options.concurrency ?? DEFAULT_HOTEL_SYNC_CONCURRENCY,
    ),
  );
  const minDelayMs = Math.max(
    0,
    Math.min(
      MAX_HOTEL_SYNC_MIN_DELAY_MS,
      options.minDelayMs ?? DEFAULT_HOTEL_SYNC_MIN_DELAY_MS,
    ),
  );
  const maxRequests = Math.max(
    1,
    Math.min(
      MAX_HOTEL_SYNC_MAX_REQUESTS,
      options.maxRequests ?? DEFAULT_HOTEL_SYNC_MAX_REQUESTS,
    ),
  );
  const maxDurationMs = Math.max(
    1_000,
    Math.min(
      MAX_HOTEL_SYNC_MAX_DURATION_MS,
      options.maxDurationMs ?? DEFAULT_HOTEL_SYNC_MAX_DURATION_MS,
    ),
  );
  const limitPerCity = options.limitPerCity ?? DEFAULT_HOTEL_LIMIT_PER_CITY;
  const force = options.force ?? false;
  const allowExtremeBudgetFallback = options.allowExtremeBudgetFallback ?? false;

  const [allCities, freshSlotKeys] = await Promise.all([
    deps.repository.getDestinationCities(),
    force
      ? Promise.resolve(new Set<string>())
      : deps.repository.getFreshSlotKeys(startedDate),
  ]);

  const targetCities = selectCitiesToSync(allCities, options);
  const allSlots = getBookableWeekendSlots(startedDate, weekendCount).filter(
    (slot) => allowedWindows.has(slot.window),
  );
  const taskPlan = buildSyncTaskPlan({
    cities: targetCities,
    slots: allSlots,
    guests: guestsList,
  });

  const quota = new HotelSyncQuotaController({
    startedAtMs,
    maxRequests,
    maxCredits: options.maxCredits,
    maxDurationMs,
    minDelayMs,
    now,
    sleep,
    signal: deps.signal,
  });

  const taskResults = await runWithConcurrency(
    taskPlan,
    concurrency,
    async (task): Promise<HotelSyncTaskResult> => {
      const taskStartMs = now().getTime();

      if (!force && freshSlotKeys.has(task.slotKey)) {
        return {
          citySlug: task.city.slug,
          weekendWindow: task.slot.window,
          checkInDate: task.slot.departDate,
          checkOutDate: task.slot.returnDate,
          guests: task.guests,
          status: "skipped_fresh",
          apiRequests: 0,
          creditsCharged: 0,
          rawHotelsFetched: 0,
          curatedHotels: 0,
          rowsUpserted: 0,
          usedExtremeBudgetFallback: false,
          durationMs: 0,
        };
      }

      const reservation = quota.tryReserveRequest();
      if (!reservation.allowed) {
        return {
          citySlug: task.city.slug,
          weekendWindow: task.slot.window,
          checkInDate: task.slot.departDate,
          checkOutDate: task.slot.returnDate,
          guests: task.guests,
          status: "skipped_budget",
          apiRequests: 0,
          creditsCharged: 0,
          rawHotelsFetched: 0,
          curatedHotels: 0,
          rowsUpserted: 0,
          usedExtremeBudgetFallback: false,
          durationMs: 0,
          budgetReason: reservation.reason,
        };
      }

      let apiRequests = 0;
      let creditsCharged = 0;

      try {
        await quota.waitForDispatchSlot();
        const postWaitReason = quota.postWaitStopReason;
        if (postWaitReason) {
          return {
            citySlug: task.city.slug,
            weekendWindow: task.slot.window,
            checkInDate: task.slot.departDate,
            checkOutDate: task.slot.returnDate,
            guests: task.guests,
            status: "skipped_budget",
            apiRequests: 0,
            creditsCharged: 0,
            rawHotelsFetched: 0,
            curatedHotels: 0,
            rowsUpserted: 0,
            usedExtremeBudgetFallback: false,
            durationMs: Math.max(0, now().getTime() - taskStartMs),
            budgetReason: postWaitReason,
          };
        }
        apiRequests = 1;

        const searchResult = await deps.hotelsClient.searchRates(
          {
            cityName: task.city.name,
            country: task.city.country,
            latitude: task.city.centerLat,
            longitude: task.city.centerLng,
            checkIn: task.slot.departDate,
            checkOut: task.slot.returnDate,
            guests: task.guests,
            limit: limitPerCity,
          },
          { signal: deps.signal },
        );

        creditsCharged = searchResult.creditsCharged ?? 0;
        quota.recordCredits(
          creditsCharged > 0
            ? creditsCharged
            : options.maxCredits !== undefined
              ? 1
              : 0,
        );

        const buildAffiliateUrl = createHotelAffiliateUrlBuilder({
          affiliateId: deps.affiliate?.affiliateId,
          affiliateBaseUrl: deps.affiliate?.affiliateBaseUrl,
          marker: deps.affiliate?.marker,
          trs: deps.affiliate?.trs,
          programId: deps.affiliate?.programId,
          mode: deps.affiliate?.mode,
          defaultSubIdParts: {
            source: "cron",
            placement: "sync_hotels",
            weekendWindow: task.slot.window,
          },
        });

        const curated = curateWeekendHotels(searchResult.hotels, {
          city: task.city,
          checkInDate: task.slot.departDate,
          checkOutDate: task.slot.returnDate,
          guests: task.guests,
          weekendWindow: task.slot.window,
          allowExtremeBudgetFallback,
          foundAt: now(),
          buildAffiliateUrl,
        });

        const rows = curated.hotels.map(toCachedHotelRow);
        const rowsUpserted = await deps.repository.upsertCachedHotels(rows);

        return {
          citySlug: task.city.slug,
          weekendWindow: task.slot.window,
          checkInDate: task.slot.departDate,
          checkOutDate: task.slot.returnDate,
          guests: task.guests,
          status: "ok",
          apiRequests,
          creditsCharged,
          rawHotelsFetched: searchResult.hotels.length,
          curatedHotels: curated.hotels.length,
          rowsUpserted,
          usedExtremeBudgetFallback: curated.usedExtremeBudgetFallback,
          durationMs: Math.max(0, now().getTime() - taskStartMs),
        };
      } catch (error) {
        const safeErr = extractSafeErrorInfo(error);
        if (safeErr.isRateLimited) {
          quota.markRateLimited();
        }

        logger.error({
          event: "cron.sync_hotels.task_error",
          runId,
          provider: deps.hotelsClient.provider,
          citySlug: task.city.slug,
          weekendWindow: task.slot.window,
          checkInDate: task.slot.departDate,
          guests: task.guests,
          errorCode: safeErr.code,
          errorMessage: safeErr.message,
          rateLimited: safeErr.isRateLimited,
          apiRequests,
          durationMs: Math.max(0, now().getTime() - taskStartMs),
        });

        return {
          citySlug: task.city.slug,
          weekendWindow: task.slot.window,
          checkInDate: task.slot.departDate,
          checkOutDate: task.slot.returnDate,
          guests: task.guests,
          status: "error",
          apiRequests,
          creditsCharged,
          rawHotelsFetched: 0,
          curatedHotels: 0,
          rowsUpserted: 0,
          usedExtremeBudgetFallback: false,
          durationMs: Math.max(0, now().getTime() - taskStartMs),
          errorCode: safeErr.code,
          errorMessage: safeErr.message,
        };
      }
    },
  );

  const finishedDate = now();
  const durationMs = Math.max(0, finishedDate.getTime() - startedAtMs);

  let tasksSucceeded = 0;
  let tasksFailed = 0;
  let tasksSkippedFresh = 0;
  let tasksSkippedBudget = 0;
  let apiRequestsTotal = 0;
  let creditsChargedTotal = 0;
  let rawHotelsTotal = 0;
  let curatedHotelsTotal = 0;
  let rowsUpsertedTotal = 0;

  for (const item of taskResults) {
    if (item.status === "ok") {
      tasksSucceeded += 1;
    } else if (item.status === "error") {
      tasksFailed += 1;
    } else if (item.status === "skipped_fresh") {
      tasksSkippedFresh += 1;
    } else {
      tasksSkippedBudget += 1;
    }

    apiRequestsTotal += item.apiRequests;
    creditsChargedTotal += item.creditsCharged;
    rawHotelsTotal += item.rawHotelsFetched;
    curatedHotelsTotal += item.curatedHotels;
    rowsUpsertedTotal += item.rowsUpserted;
  }

  const budgetExhaustedReason = quota.exhaustedReason;
  const budgetExhausted =
    budgetExhaustedReason !== undefined || tasksSkippedBudget > 0;

  const status: SyncHotelsSummary["status"] =
    tasksFailed === 0
      ? "ok"
      : tasksSucceeded > 0 || tasksSkippedFresh > 0
        ? "partial"
        : "failed";

  let freshnessCached = false;
  if (deps.cache && tasksSucceeded > 0 && status !== "failed") {
    const freshnessPayload: HotelSyncFreshnessRecord = {
      job: "hotels",
      runId,
      provider: deps.hotelsClient.provider,
      status,
      syncedAt: finishedDate.toISOString(),
      durationMs,
      tasksPlanned: taskPlan.length,
      tasksSucceeded,
      tasksFailed,
      tasksSkippedFresh,
      tasksSkippedBudget,
      rowsUpserted: rowsUpsertedTotal,
      apiRequestsTotal,
      creditsChargedTotal,
    };

    try {
      await deps.cache.set(
        buildCronFreshnessCacheKey("hotels"),
        freshnessPayload,
        {
          ttlSeconds: CACHE_TTL_SECONDS.cronFreshness,
          now: finishedDate,
        },
      );
      freshnessCached = true;
    } catch (cacheError) {
      const safeErr = extractSafeErrorInfo(cacheError);
      logger.error({
        event: "cron.sync_hotels.freshness_cache_error",
        runId,
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });
    }
  }

  const summary: SyncHotelsSummary = {
    ok: status !== "failed",
    runId,
    provider: deps.hotelsClient.provider,
    status,
    startedAt: startedDate.toISOString(),
    finishedAt: finishedDate.toISOString(),
    durationMs,
    citiesTotal: targetCities.length,
    slotsTotal: allSlots.length,
    tasksPlanned: taskPlan.length,
    tasksSucceeded,
    tasksFailed,
    tasksSkippedFresh,
    tasksSkippedBudget,
    budgetExhausted,
    ...(budgetExhaustedReason ? { budgetExhaustedReason } : {}),
    apiRequestsTotal,
    creditsChargedTotal,
    rawHotelsTotal,
    curatedHotelsTotal,
    rowsUpsertedTotal,
    freshnessCached,
    tasks: taskResults,
  };

  const logPayload = {
    event: "cron.sync_hotels.completed",
    runId: summary.runId,
    provider: summary.provider,
    status: summary.status,
    durationMs: summary.durationMs,
    citiesTotal: summary.citiesTotal,
    slotsTotal: summary.slotsTotal,
    tasksPlanned: summary.tasksPlanned,
    tasksSucceeded: summary.tasksSucceeded,
    tasksFailed: summary.tasksFailed,
    tasksSkippedFresh: summary.tasksSkippedFresh,
    tasksSkippedBudget: summary.tasksSkippedBudget,
    budgetExhausted: summary.budgetExhausted,
    ...(summary.budgetExhaustedReason
      ? { budgetExhaustedReason: summary.budgetExhaustedReason }
      : {}),
    apiRequestsTotal: summary.apiRequestsTotal,
    creditsChargedTotal: summary.creditsChargedTotal,
    rowsUpsertedTotal: summary.rowsUpsertedTotal,
    freshnessCached: summary.freshnessCached,
  };

  if (status === "failed") {
    logger.error(logPayload);
  } else {
    logger.info(logPayload);
  }

  return summary;
}

// --- Route Handler Factory (Dependency-Injectable for Integration Tests) ---

export interface HotelSyncRouteOverrides {
  env?: EnvInput;
  repository?: HotelSyncRepository;
  hotelsClient?: Pick<HotelProviderClient, "provider" | "searchRates">;
  affiliate?: HotelSyncAffiliateConfig;
  cache?: Pick<CacheClient, "set">;
  logger?: HotelSyncLogger;
  now?: () => Date;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  runId?: string;
}

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Creates a Next.js App Router GET/POST handler for `/api/cron/sync-hotels`.
 */
export function createHotelSyncHandler(overrides?: HotelSyncRouteOverrides) {
  return async function handleSyncHotels(
    request: Request,
  ): Promise<NextResponse> {
    const auth = verifyCronRequest(request, overrides?.env);
    if (!auth.ok) {
      return jsonNoStore({ ok: false, error: auth.error }, auth.status);
    }

    const requestUrl = new URL(request.url);
    const parsedQuery = parseSyncHotelsQuery(requestUrl.searchParams);
    if (!parsedQuery.ok) {
      return jsonNoStore({ ok: false, error: parsedQuery.error }, 400);
    }

    const rawEnv = overrides?.env;
    let hotelsClient = overrides?.hotelsClient;
    let repository = overrides?.repository;
    let affiliateConfig = overrides?.affiliate;

    try {
      const serverEnv = parseServerEnv(rawEnv ?? process.env);

      if (!hotelsClient) {
        const hotelEnv = getHotelProviderEnv(rawEnv);
        hotelsClient = createHotelProviderClient({
          provider: hotelEnv.provider,
          apiKey: hotelEnv.apiKey,
          baseUrl: hotelEnv.baseUrl,
          timeoutMs: serverEnv.UPSTREAM_HTTP_TIMEOUT_MS,
          maxRetries: serverEnv.UPSTREAM_HTTP_MAX_RETRIES,
        });
      }

      if (!affiliateConfig) {
        affiliateConfig = {
          affiliateId: serverEnv.HOTEL_AFFILIATE_ID,
          affiliateBaseUrl: serverEnv.HOTEL_AFFILIATE_BASE_URL,
          marker: serverEnv.TRAVELPAYOUTS_MARKER,
          trs: serverEnv.TRAVELPAYOUTS_TRS,
        };
      }

      if (!repository) {
        if (!isDatabaseConfigured(rawEnv ?? process.env)) {
          return jsonNoStore(
            {
              ok: false,
              error: "DATABASE_URL is not configured for hotel sync.",
            },
            503,
          );
        }
        repository = createDrizzleHotelSyncRepository(getDb());
      }
    } catch (error) {
      if (isEnvValidationError(error)) {
        return jsonNoStore(
          {
            ok: false,
            error:
              "Required hotel sync environment variables are missing or invalid.",
            missingKeys: error.missingKeys,
          },
          503,
        );
      }
      return jsonNoStore(
        { ok: false, error: "Failed to initialize hotel sync dependencies." },
        500,
      );
    }

    try {
      const summary = await runHotelSync(
        {
          repository,
          hotelsClient,
          affiliate: affiliateConfig,
          cache: overrides?.cache ?? getCache(),
          logger: overrides?.logger,
          now: overrides?.now,
          sleep: overrides?.sleep,
          runId: overrides?.runId,
          signal: request.signal,
        },
        parsedQuery.data,
      );

      const httpStatus =
        summary.status === "ok"
          ? 200
          : summary.status === "partial"
            ? 207
            : 502;

      return jsonNoStore(summary, httpStatus);
    } catch (error) {
      const safeErr = extractSafeErrorInfo(error);
      (overrides?.logger ?? defaultLogger).error({
        event: "cron.sync_hotels.fatal_error",
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });

      return jsonNoStore(
        {
          ok: false,
          status: "failed",
          errorCode: safeErr.code,
          error: "Hotel sync worker encountered a fatal error.",
        },
        500,
      );
    }
  };
}
