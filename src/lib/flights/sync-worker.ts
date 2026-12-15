import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured, type Database } from "@/db";
import {
  airports,
  cachedFlights,
  cities,
  type NewCachedFlightRow,
} from "@/db/schema";
import { buildTravelpayoutsFlightLink } from "@/lib/affiliate/flight-links";
import {
  buildCronFreshnessCacheKey,
  CACHE_TTL_SECONDS,
  getCache,
  type CacheClient,
} from "@/lib/cache";
import { verifyCronRequest } from "@/lib/cron/auth";
import {
  getTravelpayoutsEnv,
  isEnvValidationError,
  parseServerEnv,
  type EnvInput,
} from "@/lib/env";
import {
  DEFAULT_WEEKEND_COUNT,
  getBookableWeekendSlots,
  normalizeTravelpayoutsFares,
  toCachedFlightRow,
} from "@/lib/flights/normalize";
import { isHttpError } from "@/lib/http";
import {
  createTravelpayoutsClient,
  isTravelpayoutsApiError,
  type TravelpayoutsClient,
  type TravelpayoutsFareRecord,
} from "@/lib/providers/travelpayouts";
import { IataCodeSchema } from "@/types/deal";

export const DEFAULT_SYNC_CONCURRENCY = 3;
export const MAX_SYNC_CONCURRENCY = 5;
export const DEFAULT_UPSERT_CHUNK_SIZE = 200;
export const DEFAULT_TRAVELPAYOUTS_LIMIT = 1_000;

export interface SyncFlightsQueryParams {
  hubs?: string[];
  batchIndex?: number;
  batchSize?: number;
  concurrency: number;
  weekendCount: number;
  market?: string;
}

export interface HubFlightSyncResult {
  originIata: string;
  status: "ok" | "error";
  monthsQueried: string[];
  apiRequests: number;
  rawFaresFetched: number;
  normalizedFlights: number;
  rowsUpserted: number;
  deduplicatedCount: number;
  rejectedCount: number;
  durationMs: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface FlightSyncFreshnessRecord {
  job: "flights";
  runId: string;
  status: "ok" | "partial";
  syncedAt: string;
  durationMs: number;
  hubsTotal: number;
  hubsSucceeded: number;
  hubsFailed: number;
  rowsUpserted: number;
}

export interface SyncFlightsSummary {
  ok: boolean;
  runId: string;
  status: "ok" | "partial" | "failed";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  monthsQueried: string[];
  hubsTotal: number;
  hubsSucceeded: number;
  hubsFailed: number;
  apiRequestsTotal: number;
  rawFaresTotal: number;
  normalizedFlightsTotal: number;
  rowsUpsertedTotal: number;
  deduplicatedTotal: number;
  rejectedTotal: number;
  freshnessCached: boolean;
  hubs: HubFlightSyncResult[];
}

export interface FlightSyncLogger {
  info(payload: Record<string, unknown>): void;
  error(payload: Record<string, unknown>): void;
}

export interface FlightSyncRepository {
  getLaunchHubIatas(): Promise<string[]>;
  getDestinationIatas(): Promise<string[]>;
  upsertCachedFlights(rows: readonly NewCachedFlightRow[]): Promise<number>;
}

export interface RunFlightSyncDeps {
  repository: FlightSyncRepository;
  travelpayouts: Pick<TravelpayoutsClient, "getPricesForDates">;
  affiliate: {
    marker: string;
    trs?: string;
  };
  cache?: Pick<CacheClient, "set">;
  logger?: FlightSyncLogger;
  now?: () => Date;
  runId?: string;
  signal?: AbortSignal;
}

export interface RunFlightSyncOptions {
  hubs?: readonly string[];
  batchIndex?: number;
  batchSize?: number;
  concurrency?: number;
  weekendCount?: number;
  market?: string;
  limitPerMonth?: number;
}

// --- Query Parsing ---

const PositiveIntStringSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "must be a non-negative integer")
  .transform((value) => Number(value));

const SyncFlightsQuerySchema = z
  .object({
    hubs: z
      .string()
      .trim()
      .min(1)
      .transform((raw) =>
        Array.from(
          new Set(
            raw
              .split(",")
              .map((part) => part.trim().toUpperCase())
              .filter(Boolean),
          ),
        ),
      )
      .pipe(z.array(IataCodeSchema).min(1).max(50))
      .optional(),
    batchIndex: PositiveIntStringSchema.refine(
      (n) => n >= 0 && n <= 100,
      "batchIndex must be between 0 and 100",
    ).optional(),
    batchSize: PositiveIntStringSchema.refine(
      (n) => n >= 1 && n <= 50,
      "batchSize must be between 1 and 50",
    ).optional(),
    concurrency: PositiveIntStringSchema.refine(
      (n) => n >= 1 && n <= MAX_SYNC_CONCURRENCY,
      `concurrency must be between 1 and ${MAX_SYNC_CONCURRENCY}`,
    ).default(DEFAULT_SYNC_CONCURRENCY),
    weekendCount: PositiveIntStringSchema.refine(
      (n) => n >= 1 && n <= 12,
      "weekendCount must be between 1 and 12",
    ).default(DEFAULT_WEEKEND_COUNT),
    market: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z]{2}$/, "market must be a 2-letter ISO code")
      .optional(),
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

export function parseSyncFlightsQuery(
  searchParams: URLSearchParams,
):
  | { ok: true; data: SyncFlightsQueryParams }
  | { ok: false; error: string } {
  const raw: Record<string, string | undefined> = {
    hubs: searchParams.get("hubs") ?? undefined,
    batchIndex: searchParams.get("batchIndex") ?? undefined,
    batchSize: searchParams.get("batchSize") ?? undefined,
    concurrency: searchParams.get("concurrency") ?? undefined,
    weekendCount: searchParams.get("weekendCount") ?? undefined,
    market: searchParams.get("market") ?? undefined,
  };

  const parsed = SyncFlightsQuerySchema.safeParse(raw);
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
 * Builds an idempotent PostgreSQL bulk upsert into `cached_flights` keyed by
 * the unique `(origin_iata, dest_iata, weekend_window, depart_date)` tuple.
 * Preserves existing primary-key `id` on conflict so `weekend_deals.flight_id`
 * foreign keys stay intact until `build-deals` recomputes deals.
 */
export function buildCachedFlightsUpsertQuery(
  executor: InsertExecutor,
  rows: readonly NewCachedFlightRow[],
) {
  return executor
    .insert(cachedFlights)
    .values([...rows])
    .onConflictDoUpdate({
      target: [
        cachedFlights.originIata,
        cachedFlights.destIata,
        cachedFlights.weekendWindow,
        cachedFlights.departDate,
      ],
      set: {
        returnDate: sql.raw(`excluded.${cachedFlights.returnDate.name}`),
        departAt: sql.raw(`excluded.${cachedFlights.departAt.name}`),
        returnAt: sql.raw(`excluded.${cachedFlights.returnAt.name}`),
        airline: sql.raw(`excluded.${cachedFlights.airline.name}`),
        stops: sql.raw(`excluded.${cachedFlights.stops.name}`),
        durationMin: sql.raw(`excluded.${cachedFlights.durationMin.name}`),
        priceEur: sql.raw(`excluded.${cachedFlights.priceEur.name}`),
        affiliateUrl: sql.raw(`excluded.${cachedFlights.affiliateUrl.name}`),
        partnerName: sql.raw(`excluded.${cachedFlights.partnerName.name}`),
        foundAt: sql.raw(`excluded.${cachedFlights.foundAt.name}`),
        expiresAt: sql.raw(`excluded.${cachedFlights.expiresAt.name}`),
        updatedAt: sql`now()`,
      },
    });
}

export function createDrizzleFlightSyncRepository(
  database: Pick<Database, "select" | "insert" | "transaction">,
  chunkSize: number = DEFAULT_UPSERT_CHUNK_SIZE,
): FlightSyncRepository {
  const safeChunkSize = Math.max(1, Math.floor(chunkSize));

  return {
    async getLaunchHubIatas(): Promise<string[]> {
      const rows = await database
        .select({ iata: airports.iata })
        .from(airports)
        .where(eq(airports.isLaunchHub, true));
      return rows.map((row) => row.iata.trim().toUpperCase()).sort();
    },

    async getDestinationIatas(): Promise<string[]> {
      const rows = await database
        .select({ iata: cities.iata })
        .from(cities);
      return Array.from(
        new Set(rows.map((row) => row.iata.trim().toUpperCase())),
      ).sort();
    },

    async upsertCachedFlights(
      rows: readonly NewCachedFlightRow[],
    ): Promise<number> {
      if (rows.length === 0) {
        return 0;
      }

      await database.transaction(async (tx) => {
        for (let offset = 0; offset < rows.length; offset += safeChunkSize) {
          const chunk = rows.slice(offset, offset + safeChunkSize);
          await buildCachedFlightsUpsertQuery(tx, chunk);
        }
      });

      return rows.length;
    },
  };
}

// --- Pure Helpers ---

/**
 * Extracts sorted distinct `YYYY-MM` departure months needed to cover the next
 * `weekendCount` bookable weekends (typically 2 months per 6-weekend window).
 */
export function getDistinctDepartureMonths(
  referenceDate: Date | string,
  weekendCount: number = DEFAULT_WEEKEND_COUNT,
): string[] {
  const slots = getBookableWeekendSlots(referenceDate, weekendCount);
  const months = new Set<string>();
  for (const slot of slots) {
    months.add(slot.departDate.slice(0, 7));
  }
  return Array.from(months).sort();
}

function selectHubsToSync(
  availableLaunchHubs: readonly string[],
  options: RunFlightSyncOptions,
): string[] {
  let targetHubs: string[];

  if (options.hubs && options.hubs.length > 0) {
    const knownSet = new Set(availableLaunchHubs);
    targetHubs = options.hubs
      .map((code) => code.trim().toUpperCase())
      .filter((code) => knownSet.size === 0 || knownSet.has(code));
  } else {
    targetHubs = [...availableLaunchHubs];
  }

  if (options.batchSize !== undefined) {
    const batchIndex = options.batchIndex ?? 0;
    const start = batchIndex * options.batchSize;
    return targetHubs.slice(start, start + options.batchSize);
  }

  return targetHubs;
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
} {
  if (isHttpError(error)) {
    return { code: error.code, message: error.message };
  }
  if (isTravelpayoutsApiError(error)) {
    return { code: error.code, message: error.message };
  }
  if (isEnvValidationError(error)) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof Error) {
    return { code: error.name || "ERROR", message: error.message };
  }
  return { code: "UNKNOWN_ERROR", message: "Unexpected hub sync failure" };
}

const defaultLogger: FlightSyncLogger = {
  info(payload) {
    console.info(JSON.stringify(payload));
  },
  error(payload) {
    console.error(JSON.stringify(payload));
  },
};

// --- Core Flight Sync Worker ---

/**
 * Syncs cached round-trip weekend fares from Travelpayouts across batched
 * European launch hubs into `cached_flights` with strict per-hub error
 * isolation, affiliate deep-link generation, Redis freshness metadata, and
 * structured JSON execution metrics logging.
 */
export async function runFlightSync(
  deps: RunFlightSyncDeps,
  options: RunFlightSyncOptions = {},
): Promise<SyncFlightsSummary> {
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger ?? defaultLogger;
  const runId = deps.runId ?? randomUUID();
  const startedDate = now();
  const startedAtMs = startedDate.getTime();
  const weekendCount = options.weekendCount ?? DEFAULT_WEEKEND_COUNT;
  const concurrency = Math.max(
    1,
    Math.min(
      MAX_SYNC_CONCURRENCY,
      options.concurrency ?? DEFAULT_SYNC_CONCURRENCY,
    ),
  );
  const limitPerMonth = options.limitPerMonth ?? DEFAULT_TRAVELPAYOUTS_LIMIT;

  const [launchHubs, destinationIatas] = await Promise.all([
    deps.repository.getLaunchHubIatas(),
    deps.repository.getDestinationIatas(),
  ]);

  const targetHubs = selectHubsToSync(launchHubs, options);
  const monthsQueried = getDistinctDepartureMonths(startedDate, weekendCount);
  const allowedDestIatas =
    destinationIatas.length > 0 ? new Set(destinationIatas) : undefined;

  const hubResults = await runWithConcurrency(
    targetHubs,
    concurrency,
    async (originIata): Promise<HubFlightSyncResult> => {
      const hubStartMs = now().getTime();
      let apiRequests = 0;
      const rawFares: TravelpayoutsFareRecord[] = [];

      try {
        for (const month of monthsQueried) {
          apiRequests += 1;
          const response = await deps.travelpayouts.getPricesForDates(
            {
              origin: originIata,
              departureAt: month,
              oneWay: false,
              direct: false,
              unique: false,
              sorting: "price",
              limit: limitPerMonth,
              market: options.market,
            },
            { signal: deps.signal },
          );
          rawFares.push(...response.fares);
        }

        const normalized = normalizeTravelpayoutsFares(rawFares, {
          referenceDate: startedDate,
          foundAt: startedDate,
          weekendCount,
          allowedDestIatas,
          buildAffiliateUrl: ({
            fare,
            originIata: origin,
            destIata: dest,
            weekendWindow,
            departDate,
            returnDate,
          }) =>
            buildTravelpayoutsFlightLink({
              originIata: origin,
              destIata: dest,
              departDate,
              returnDate,
              adults: 2,
              searchLinkPath: fare.searchLinkPath,
              marker: deps.affiliate.marker,
              trs: deps.affiliate.trs,
              subId: {
                source: "cron",
                placement: "sync_flights",
                originIata: origin,
                destIata: dest,
                weekendWindow,
              },
            }).url,
        });

        const rows = normalized.flights.map(toCachedFlightRow);
        const rowsUpserted = await deps.repository.upsertCachedFlights(rows);

        const rejectedCount = Object.values(normalized.stats.rejected).reduce(
          (sum, count) => sum + count,
          0,
        );

        return {
          originIata,
          status: "ok",
          monthsQueried,
          apiRequests,
          rawFaresFetched: rawFares.length,
          normalizedFlights: normalized.flights.length,
          rowsUpserted,
          deduplicatedCount: normalized.stats.deduplicatedCount,
          rejectedCount,
          durationMs: Math.max(0, now().getTime() - hubStartMs),
        };
      } catch (error) {
        const safeErr = extractSafeErrorInfo(error);
        logger.error({
          event: "cron.sync_flights.hub_error",
          runId,
          originIata,
          errorCode: safeErr.code,
          errorMessage: safeErr.message,
          apiRequests,
          durationMs: Math.max(0, now().getTime() - hubStartMs),
        });

        return {
          originIata,
          status: "error",
          monthsQueried,
          apiRequests,
          rawFaresFetched: rawFares.length,
          normalizedFlights: 0,
          rowsUpserted: 0,
          deduplicatedCount: 0,
          rejectedCount: 0,
          durationMs: Math.max(0, now().getTime() - hubStartMs),
          errorCode: safeErr.code,
          errorMessage: safeErr.message,
        };
      }
    },
  );

  const finishedDate = now();
  const durationMs = Math.max(0, finishedDate.getTime() - startedAtMs);

  let hubsSucceeded = 0;
  let hubsFailed = 0;
  let apiRequestsTotal = 0;
  let rawFaresTotal = 0;
  let normalizedFlightsTotal = 0;
  let rowsUpsertedTotal = 0;
  let deduplicatedTotal = 0;
  let rejectedTotal = 0;

  for (const result of hubResults) {
    if (result.status === "ok") {
      hubsSucceeded += 1;
    } else {
      hubsFailed += 1;
    }
    apiRequestsTotal += result.apiRequests;
    rawFaresTotal += result.rawFaresFetched;
    normalizedFlightsTotal += result.normalizedFlights;
    rowsUpsertedTotal += result.rowsUpserted;
    deduplicatedTotal += result.deduplicatedCount;
    rejectedTotal += result.rejectedCount;
  }

  const status: SyncFlightsSummary["status"] =
    hubsFailed === 0
      ? "ok"
      : hubsSucceeded > 0
        ? "partial"
        : "failed";

  let freshnessCached = false;
  if (deps.cache && hubsSucceeded > 0 && status !== "failed") {
    const freshnessPayload: FlightSyncFreshnessRecord = {
      job: "flights",
      runId,
      status,
      syncedAt: finishedDate.toISOString(),
      durationMs,
      hubsTotal: targetHubs.length,
      hubsSucceeded,
      hubsFailed,
      rowsUpserted: rowsUpsertedTotal,
    };

    try {
      await deps.cache.set(
        buildCronFreshnessCacheKey("flights"),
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
        event: "cron.sync_flights.freshness_cache_error",
        runId,
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });
    }
  }

  const summary: SyncFlightsSummary = {
    ok: status !== "failed",
    runId,
    status,
    startedAt: startedDate.toISOString(),
    finishedAt: finishedDate.toISOString(),
    durationMs,
    monthsQueried,
    hubsTotal: targetHubs.length,
    hubsSucceeded,
    hubsFailed,
    apiRequestsTotal,
    rawFaresTotal,
    normalizedFlightsTotal,
    rowsUpsertedTotal,
    deduplicatedTotal,
    rejectedTotal,
    freshnessCached,
    hubs: hubResults,
  };

  const logPayload = {
    event: "cron.sync_flights.completed",
    runId: summary.runId,
    status: summary.status,
    durationMs: summary.durationMs,
    monthsQueried: summary.monthsQueried,
    hubsTotal: summary.hubsTotal,
    hubsSucceeded: summary.hubsSucceeded,
    hubsFailed: summary.hubsFailed,
    apiRequestsTotal: summary.apiRequestsTotal,
    rawFaresTotal: summary.rawFaresTotal,
    normalizedFlightsTotal: summary.normalizedFlightsTotal,
    rowsUpsertedTotal: summary.rowsUpsertedTotal,
    freshnessCached: summary.freshnessCached,
    failedHubs: hubResults
      .filter((item) => item.status === "error")
      .map((item) => ({
        originIata: item.originIata,
        errorCode: item.errorCode,
      })),
  };

  if (status === "failed") {
    logger.error(logPayload);
  } else {
    logger.info(logPayload);
  }

  return summary;
}

// --- Route Handler Factory (Dependency-Injectable for Integration Tests) ---

export interface FlightSyncRouteOverrides {
  env?: EnvInput;
  repository?: FlightSyncRepository;
  travelpayouts?: Pick<TravelpayoutsClient, "getPricesForDates">;
  cache?: Pick<CacheClient, "set">;
  logger?: FlightSyncLogger;
  now?: () => Date;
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
 * Creates a Next.js App Router GET/POST handler for `/api/cron/sync-flights`.
 */
export function createFlightSyncHandler(overrides?: FlightSyncRouteOverrides) {
  return async function handleSyncFlights(
    request: Request,
  ): Promise<NextResponse> {
    const auth = verifyCronRequest(request, overrides?.env);
    if (!auth.ok) {
      return jsonNoStore({ ok: false, error: auth.error }, auth.status);
    }

    const requestUrl = new URL(request.url);
    const parsedQuery = parseSyncFlightsQuery(requestUrl.searchParams);
    if (!parsedQuery.ok) {
      return jsonNoStore({ ok: false, error: parsedQuery.error }, 400);
    }

    const rawEnv = overrides?.env;
    let affiliateConfig: { marker: string; trs?: string };
    let travelpayoutsClient = overrides?.travelpayouts;
    let repository = overrides?.repository;

    try {
      const tpEnv = getTravelpayoutsEnv(rawEnv);
      affiliateConfig = { marker: tpEnv.marker, trs: tpEnv.trs };

      if (!travelpayoutsClient) {
        const serverEnv = parseServerEnv(rawEnv ?? process.env);
        travelpayoutsClient = createTravelpayoutsClient({
          token: tpEnv.token,
          baseUrl: tpEnv.baseUrl,
          timeoutMs: serverEnv.UPSTREAM_HTTP_TIMEOUT_MS,
          maxRetries: serverEnv.UPSTREAM_HTTP_MAX_RETRIES,
        });
      }

      if (!repository) {
        if (!isDatabaseConfigured(rawEnv ?? process.env)) {
          return jsonNoStore(
            {
              ok: false,
              error: "DATABASE_URL is not configured for flight sync.",
            },
            503,
          );
        }
        repository = createDrizzleFlightSyncRepository(getDb());
      }
    } catch (error) {
      if (isEnvValidationError(error)) {
        return jsonNoStore(
          {
            ok: false,
            error: "Required flight sync environment variables are missing or invalid.",
            missingKeys: error.missingKeys,
          },
          503,
        );
      }
      return jsonNoStore(
        { ok: false, error: "Failed to initialize flight sync dependencies." },
        500,
      );
    }

    try {
      const summary = await runFlightSync(
        {
          repository,
          travelpayouts: travelpayoutsClient,
          affiliate: affiliateConfig,
          cache: overrides?.cache ?? getCache(),
          logger: overrides?.logger,
          now: overrides?.now,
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
        event: "cron.sync_flights.fatal_error",
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });

      return jsonNoStore(
        {
          ok: false,
          status: "failed",
          errorCode: safeErr.code,
          error: "Flight sync worker encountered a fatal error.",
        },
        500,
      );
    }
  };
}
