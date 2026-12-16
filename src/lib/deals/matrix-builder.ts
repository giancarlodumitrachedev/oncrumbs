import { randomUUID } from "node:crypto";
import { and, gte, gt, inArray, notInArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured, type Database } from "@/db";
import {
  cachedFlights,
  cachedHotels,
  cities,
  trapAlerts,
  weekendDeals,
  type CachedFlightRow,
  type CachedHotelRow,
  type NewTrapAlertRow,
  type NewWeekendDealRow,
} from "@/db/schema";
import {
  buildCronFreshnessCacheKey,
  buildDealsCacheKey,
  buildTrapAlertsCacheKey,
  CACHE_TTL_SECONDS,
  getCache,
  type CacheClient,
} from "@/lib/cache";
import { verifyCronRequest } from "@/lib/cron/auth";
import { isEnvValidationError, type EnvInput } from "@/lib/env";
import {
  applyRoccosPick,
  compareDealsByValue,
  scoreDeal,
} from "@/lib/scoring";
import {
  compareTrapAlertsBySeverity,
  detectTrap,
  type TrapDetectionResult,
} from "@/lib/traps";
import {
  CityDestinationSchema,
  FlightOfferSchema,
  GuestCountSchema,
  HotelOfferSchema,
  IataCodeSchema,
  WEEKEND_WINDOWS,
  WeekendDealSchema,
  WeekendWindowSchema,
  type CityDestination,
  type FlightOffer,
  type GuestCount,
  type HotelOffer,
  type HotelTier,
  type TrapAlert,
  type WeekendDeal,
  type WeekendWindow,
} from "@/types/deal";

export const DEFAULT_MATRIX_UPSERT_CHUNK_SIZE = 150;
export const DEFAULT_MATRIX_GUESTS: readonly GuestCount[] = [2, 1];

const TIER_ORDER: Readonly<Record<HotelTier, number>> = {
  budget: 0,
  value: 1,
  upgrade: 2,
};

export interface BuildDealsQueryParams {
  origins?: string[];
  guests: GuestCount[];
  windows: WeekendWindow[];
  includeExpired: boolean;
  skipCacheWarm: boolean;
}

export interface CachedDealsPayload {
  originIata: string;
  weekendId: string;
  weekendWindow: WeekendWindow;
  departDate: string;
  returnDate: string;
  guests: GuestCount;
  deals: WeekendDeal[];
  cachedAt: string;
}

export interface CachedTrapAlertsPayload {
  originIata: string;
  weekendId: string;
  weekendWindow: WeekendWindow;
  departDate: string;
  returnDate: string;
  trapAlerts: TrapAlert[];
  cachedAt: string;
}

export interface DealMatrixFreshnessRecord {
  job: "deals";
  runId: string;
  status: "ok" | "partial";
  builtAt: string;
  durationMs: number;
  originsProcessed: number;
  dealsBuilt: number;
  dealsUpserted: number;
  trapsDetected: number;
  trapsUpserted: number;
  redisKeysWarmed: number;
  redisErrors: number;
}

export interface CombineWeekendMatrixStats {
  flightsLoaded: number;
  hotelsLoaded: number;
  citiesLoaded: number;
  dealsBuilt: number;
  trapsDetected: number;
  roccosPicksAssigned: number;
  soloRoomFallbacksUsed: number;
  skipped: {
    unknownDestinationCity: number;
    windowFiltered: number;
    missingHotels: number;
    invalidFlightOrHotel: number;
    invalidDeal: number;
  };
}

export interface CombineWeekendMatrixResult {
  deals: WeekendDeal[];
  trapAlerts: TrapAlert[];
  dealRows: NewWeekendDealRow[];
  trapRows: NewTrapAlertRow[];
  dealsBySlice: Map<string, CachedDealsPayload>;
  trapsBySlot: Map<string, CachedTrapAlertsPayload>;
  rebuiltOrigins: string[];
  stats: CombineWeekendMatrixStats;
}

export interface BuildDealsSummary {
  ok: boolean;
  runId: string;
  status: "ok" | "partial" | "failed";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  originsProcessed: string[];
  flightsLoaded: number;
  hotelsLoaded: number;
  dealsBuilt: number;
  dealsUpserted: number;
  trapsDetected: number;
  trapsUpserted: number;
  trapsPruned: number;
  roccosPicksAssigned: number;
  soloRoomFallbacksUsed: number;
  redisKeysWarmed: number;
  redisErrors: number;
  freshnessCached: boolean;
  skipped: CombineWeekendMatrixStats["skipped"];
}

export interface DealMatrixLogger {
  info(payload: Record<string, unknown>): void;
  error(payload: Record<string, unknown>): void;
}

export interface DealMatrixRepository {
  getCities(): Promise<CityDestination[]>;
  getCachedFlights(options: {
    origins?: readonly string[];
    minDepartDate: string;
    includeExpired: boolean;
    now: Date;
  }): Promise<CachedFlightRow[]>;
  getCachedHotels(options: {
    minCheckInDate: string;
    includeExpired: boolean;
    now: Date;
  }): Promise<CachedHotelRow[]>;
  upsertWeekendDeals(rows: readonly NewWeekendDealRow[]): Promise<number>;
  upsertTrapAlerts(rows: readonly NewTrapAlertRow[]): Promise<number>;
  pruneResolvedTrapAlerts?(options: {
    origins: readonly string[];
    windows: readonly WeekendWindow[];
    minDepartDate: string;
    activeTrapIds: readonly string[];
  }): Promise<number>;
}

export interface RunDealMatrixBuildDeps {
  repository: DealMatrixRepository;
  cache?: Pick<CacheClient, "set">;
  logger?: DealMatrixLogger;
  now?: () => Date;
  runId?: string;
}

export interface RunDealMatrixBuildOptions {
  origins?: readonly string[];
  guests?: readonly GuestCount[];
  windows?: readonly WeekendWindow[];
  includeExpired?: boolean;
  skipCacheWarm?: boolean;
}

// --- Deterministic Identifiers & Query Parsing ---

export function buildWeekendDealId(params: {
  originIata: string;
  destCitySlug: string;
  departDate: string;
  weekendWindow: WeekendWindow;
  guests: GuestCount;
}): string {
  const origin = params.originIata.trim().toLowerCase();
  const slug = params.destCitySlug.trim().toLowerCase();
  return `deal-${origin}-${slug}-${params.departDate}-${params.weekendWindow}-g${params.guests}`;
}

const BooleanFlagQuerySchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(
    (value) => value === "1" || value === "true" || value === "0" || value === "false",
    "must be 1, 0, true, or false",
  )
  .transform((value) => value === "1" || value === "true");

const BuildDealsQuerySchema = z.object({
  origins: z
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
    .default([...DEFAULT_MATRIX_GUESTS]),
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
  includeExpired: BooleanFlagQuerySchema.default(false),
  skipCacheWarm: BooleanFlagQuerySchema.default(false),
});

export function parseBuildDealsQuery(
  searchParams: URLSearchParams,
):
  | { ok: true; data: BuildDealsQueryParams }
  | { ok: false; error: string } {
  const raw: Record<string, string | undefined> = {
    origins: searchParams.get("origins") ?? undefined,
    guests: searchParams.get("guests") ?? undefined,
    windows: searchParams.get("windows") ?? undefined,
    includeExpired: searchParams.get("includeExpired") ?? undefined,
    skipCacheWarm: searchParams.get("skipCacheWarm") ?? undefined,
  };

  const parsed = BuildDealsQuerySchema.safeParse(raw);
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

// --- Drizzle Upsert Query Builders & Repository ---

type InsertExecutor = Pick<Database, "insert">;

/**
 * Builds an idempotent PostgreSQL bulk upsert into `weekend_deals` keyed by
 * `(origin_iata, dest_city_slug, weekend_window, depart_date, guests)`.
 * Preserves existing primary-key `id` so `outbound_clicks.deal_id` stays intact.
 */
export function buildWeekendDealsUpsertQuery(
  executor: InsertExecutor,
  rows: readonly NewWeekendDealRow[],
) {
  return executor
    .insert(weekendDeals)
    .values([...rows])
    .onConflictDoUpdate({
      target: [
        weekendDeals.originIata,
        weekendDeals.destCitySlug,
        weekendDeals.weekendWindow,
        weekendDeals.departDate,
        weekendDeals.guests,
      ],
      set: {
        returnDate: sql.raw(`excluded.${weekendDeals.returnDate.name}`),
        flightId: sql.raw(`excluded.${weekendDeals.flightId.name}`),
        selectedHotelId: sql.raw(
          `excluded.${weekendDeals.selectedHotelId.name}`,
        ),
        hotelIds: sql.raw(`excluded.${weekendDeals.hotelIds.name}`),
        totalPerPersonEur: sql.raw(
          `excluded.${weekendDeals.totalPerPersonEur.name}`,
        ),
        totalGroupEur: sql.raw(`excluded.${weekendDeals.totalGroupEur.name}`),
        valueScore: sql.raw(`excluded.${weekendDeals.valueScore.name}`),
        isRoccosPick: sql.raw(`excluded.${weekendDeals.isRoccosPick.name}`),
        isTrap: sql.raw(`excluded.${weekendDeals.isTrap.name}`),
        trapReason: sql.raw(`excluded.${weekendDeals.trapReason.name}`),
        cachedAt: sql.raw(`excluded.${weekendDeals.cachedAt.name}`),
        updatedAt: sql`now()`,
      },
    });
}

/**
 * Builds an idempotent PostgreSQL bulk upsert into `trap_alerts` keyed by
 * `(origin_iata, dest_city_slug, weekend_window, depart_date)`.
 */
export function buildTrapAlertsUpsertQuery(
  executor: InsertExecutor,
  rows: readonly NewTrapAlertRow[],
) {
  return executor
    .insert(trapAlerts)
    .values([...rows])
    .onConflictDoUpdate({
      target: [
        trapAlerts.originIata,
        trapAlerts.destCitySlug,
        trapAlerts.weekendWindow,
        trapAlerts.departDate,
      ],
      set: {
        returnDate: sql.raw(`excluded.${trapAlerts.returnDate.name}`),
        flightPriceEur: sql.raw(`excluded.${trapAlerts.flightPriceEur.name}`),
        medianHotelNightEur: sql.raw(
          `excluded.${trapAlerts.medianHotelNightEur.name}`,
        ),
        totalSoloWeekendEur: sql.raw(
          `excluded.${trapAlerts.totalSoloWeekendEur.name}`,
        ),
        severityRatio: sql.raw(`excluded.${trapAlerts.severityRatio.name}`),
        headline: sql.raw(`excluded.${trapAlerts.headline.name}`),
        cachedAt: sql.raw(`excluded.${trapAlerts.cachedAt.name}`),
        updatedAt: sql`now()`,
      },
    });
}

export function createDrizzleDealMatrixRepository(
  database: Pick<Database, "select" | "insert" | "delete" | "transaction">,
  chunkSize: number = DEFAULT_MATRIX_UPSERT_CHUNK_SIZE,
): DealMatrixRepository {
  const safeChunkSize = Math.max(1, Math.floor(chunkSize));

  return {
    async getCities(): Promise<CityDestination[]> {
      const rows = await database.select().from(cities);
      const parsed: CityDestination[] = [];
      for (const row of rows) {
        const result = CityDestinationSchema.safeParse({
          slug: row.slug.trim().toLowerCase(),
          name: row.name.trim(),
          country: row.country.trim(),
          iata: row.iata.trim().toUpperCase(),
          imageUrl: row.imageUrl.trim(),
          centerLat: row.centerLat,
          centerLng: row.centerLng,
          avgWeekendTotalEur: row.avgWeekendTotalEur,
        });
        if (result.success) {
          parsed.push(result.data);
        }
      }
      return parsed;
    },

    async getCachedFlights(options): Promise<CachedFlightRow[]> {
      const conditions = [gte(cachedFlights.departDate, options.minDepartDate)];
      if (!options.includeExpired) {
        conditions.push(gt(cachedFlights.expiresAt, options.now));
      }
      if (options.origins && options.origins.length > 0) {
        conditions.push(inArray(cachedFlights.originIata, [...options.origins]));
      }

      return database
        .select()
        .from(cachedFlights)
        .where(and(...conditions));
    },

    async getCachedHotels(options): Promise<CachedHotelRow[]> {
      const conditions = [gte(cachedHotels.checkInDate, options.minCheckInDate)];
      if (!options.includeExpired) {
        conditions.push(gt(cachedHotels.expiresAt, options.now));
      }

      return database
        .select()
        .from(cachedHotels)
        .where(and(...conditions));
    },

    async upsertWeekendDeals(
      rows: readonly NewWeekendDealRow[],
    ): Promise<number> {
      if (rows.length === 0) {
        return 0;
      }

      await database.transaction(async (tx) => {
        for (let offset = 0; offset < rows.length; offset += safeChunkSize) {
          const chunk = rows.slice(offset, offset + safeChunkSize);
          await buildWeekendDealsUpsertQuery(tx, chunk);
        }
      });

      return rows.length;
    },

    async upsertTrapAlerts(rows: readonly NewTrapAlertRow[]): Promise<number> {
      if (rows.length === 0) {
        return 0;
      }

      await database.transaction(async (tx) => {
        for (let offset = 0; offset < rows.length; offset += safeChunkSize) {
          const chunk = rows.slice(offset, offset + safeChunkSize);
          await buildTrapAlertsUpsertQuery(tx, chunk);
        }
      });

      return rows.length;
    },

    async pruneResolvedTrapAlerts(options): Promise<number> {
      if (options.origins.length === 0 || options.windows.length === 0) {
        return 0;
      }

      const conditions = [
        inArray(trapAlerts.originIata, [...options.origins]),
        inArray(trapAlerts.weekendWindow, [...options.windows]),
        gte(trapAlerts.departDate, options.minDepartDate),
      ];
      if (options.activeTrapIds.length > 0) {
        conditions.push(notInArray(trapAlerts.id, [...options.activeTrapIds]));
      }

      const deleted = await database
        .delete(trapAlerts)
        .where(and(...conditions))
        .returning({ id: trapAlerts.id });

      return deleted.length;
    },
  };
}

// --- Pure Matrix Combiner (cached_flights + cached_hotels -> deals + traps) ---

function mapFlightRowToOffer(row: CachedFlightRow): FlightOffer | null {
  const parsed = FlightOfferSchema.safeParse({
    id: row.id,
    originIata: row.originIata.trim().toUpperCase(),
    destIata: row.destIata.trim().toUpperCase(),
    departAt: row.departAt.toISOString(),
    returnAt: row.returnAt.toISOString(),
    airline: row.airline.trim(),
    stops: row.stops,
    durationMin: row.durationMin,
    priceEur: row.priceEur,
    affiliateUrl: row.affiliateUrl.trim(),
    partnerName: row.partnerName.trim(),
    foundAt: row.foundAt.toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

function mapHotelRowToOffer(row: CachedHotelRow): HotelOffer | null {
  const parsed = HotelOfferSchema.safeParse({
    id: row.id,
    citySlug: row.citySlug.trim().toLowerCase(),
    name: row.name.trim(),
    stars: row.stars,
    rating: row.rating,
    reviewCount: row.reviewCount,
    distanceKm: row.distanceKm,
    perks: row.perks,
    priceTotalEur: row.priceTotalEur,
    pricePerNightEur: row.pricePerNightEur,
    affiliateUrl: row.affiliateUrl.trim(),
    partnerName: row.partnerName.trim(),
    tier: row.tier,
  });
  return parsed.success ? parsed.data : null;
}

function buildHotelLookupKey(params: {
  citySlug: string;
  weekendWindow: WeekendWindow;
  checkInDate: string;
  guests: GuestCount;
}): string {
  return `${params.citySlug}|${params.weekendWindow}|${params.checkInDate}|${params.guests}`;
}

function buildDealSliceKey(params: {
  originIata: string;
  departDate: string;
  weekendWindow: WeekendWindow;
  guests: GuestCount;
}): string {
  return `${params.originIata}|${params.departDate}_${params.weekendWindow}|${params.guests}`;
}

function buildTrapSlotKey(params: {
  originIata: string;
  departDate: string;
  weekendWindow: WeekendWindow;
}): string {
  return `${params.originIata}|${params.departDate}_${params.weekendWindow}`;
}

function toWeekendDealRow(deal: WeekendDeal, cachedAtDate: Date): NewWeekendDealRow {
  return {
    id: deal.id,
    originIata: deal.originIata,
    destCitySlug: deal.destCity.slug,
    weekendWindow: deal.weekendWindow,
    departDate: deal.departDate,
    returnDate: deal.returnDate,
    guests: deal.guests,
    flightId: deal.flight.id,
    selectedHotelId: deal.selectedHotel.id,
    hotelIds: deal.hotels.map((hotel) => hotel.id),
    totalPerPersonEur: deal.totalPerPersonEur,
    totalGroupEur: deal.totalGroupEur,
    valueScore: deal.valueScore,
    isRoccosPick: deal.isRoccosPick,
    isTrap: deal.isTrap,
    trapReason: deal.trapReason ?? null,
    cachedAt: cachedAtDate,
  };
}

function toTrapAlertRow(alert: TrapAlert, cachedAtDate: Date): NewTrapAlertRow {
  return {
    id: alert.id,
    originIata: alert.originIata,
    destCitySlug: alert.destCity.slug,
    weekendWindow: alert.weekendWindow,
    departDate: alert.departDate,
    returnDate: alert.returnDate,
    flightPriceEur: alert.flightPriceEur,
    medianHotelNightEur: alert.medianHotelNightEur,
    totalSoloWeekendEur: alert.totalSoloWeekendEur,
    severityRatio: alert.severityRatio,
    headline: alert.headline,
    cachedAt: cachedAtDate,
  };
}

/**
 * Purely joins cached flights and curated cached hotels via `scoring.ts` and
 * `traps.ts`, assigns `Rocco's Pick` per `(origin, departDate, window, guests)`
 * slice, and builds PostgreSQL rows + pre-sorted Redis Tier-1 payloads.
 */
export function combineWeekendMatrix(input: {
  cities: readonly CityDestination[];
  flights: readonly CachedFlightRow[];
  hotels: readonly CachedHotelRow[];
  guestsList?: readonly GuestCount[];
  windows?: readonly WeekendWindow[];
  cachedAt: Date;
}): CombineWeekendMatrixResult {
  const cachedAtIso = input.cachedAt.toISOString();
  const guestsList: GuestCount[] =
    input.guestsList && input.guestsList.length > 0
      ? [...input.guestsList]
      : [...DEFAULT_MATRIX_GUESTS];
  const allowedWindows = new Set<WeekendWindow>(
    input.windows && input.windows.length > 0 ? input.windows : WEEKEND_WINDOWS,
  );

  const stats: CombineWeekendMatrixStats = {
    flightsLoaded: input.flights.length,
    hotelsLoaded: input.hotels.length,
    citiesLoaded: input.cities.length,
    dealsBuilt: 0,
    trapsDetected: 0,
    roccosPicksAssigned: 0,
    soloRoomFallbacksUsed: 0,
    skipped: {
      unknownDestinationCity: 0,
      windowFiltered: 0,
      missingHotels: 0,
      invalidFlightOrHotel: 0,
      invalidDeal: 0,
    },
  };

  // Index destination cities by uppercase IATA
  const citiesByIata = new Map<string, CityDestination[]>();
  for (const city of input.cities) {
    const iata = city.iata.trim().toUpperCase();
    const bucket = citiesByIata.get(iata);
    if (bucket) {
      bucket.push(city);
    } else {
      citiesByIata.set(iata, [city]);
    }
  }

  // Index validated cached hotels by (citySlug, weekendWindow, checkInDate, guests)
  const hotelsBySlot = new Map<string, Map<HotelTier, HotelOffer>>();
  for (const hotelRow of input.hotels) {
    if (!allowedWindows.has(hotelRow.weekendWindow)) {
      continue;
    }
    if (hotelRow.guests !== 1 && hotelRow.guests !== 2) {
      stats.skipped.invalidFlightOrHotel += 1;
      continue;
    }
    const offer = mapHotelRowToOffer(hotelRow);
    if (!offer) {
      stats.skipped.invalidFlightOrHotel += 1;
      continue;
    }

    const key = buildHotelLookupKey({
      citySlug: offer.citySlug,
      weekendWindow: hotelRow.weekendWindow,
      checkInDate: hotelRow.checkInDate,
      guests: hotelRow.guests,
    });
    let tierMap = hotelsBySlot.get(key);
    if (!tierMap) {
      tierMap = new Map<HotelTier, HotelOffer>();
      hotelsBySlot.set(key, tierMap);
    }
    const existing = tierMap.get(offer.tier);
    if (!existing || offer.priceTotalEur < existing.priceTotalEur) {
      tierMap.set(offer.tier, offer);
    }
  }

  const getHotelsForSlot = (
    citySlug: string,
    weekendWindow: WeekendWindow,
    checkInDate: string,
    guests: GuestCount,
  ): { offers: HotelOffer[]; usedSoloFallback: boolean } => {
    const exactKey = buildHotelLookupKey({
      citySlug,
      weekendWindow,
      checkInDate,
      guests,
    });
    const exactMap = hotelsBySlot.get(exactKey);
    if (exactMap && exactMap.size > 0) {
      return {
        offers: Array.from(exactMap.values()).sort(
          (a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier],
        ),
        usedSoloFallback: false,
      };
    }

    if (guests === 1) {
      const doubleRoomKey = buildHotelLookupKey({
        citySlug,
        weekendWindow,
        checkInDate,
        guests: 2,
      });
      const doubleMap = hotelsBySlot.get(doubleRoomKey);
      if (doubleMap && doubleMap.size > 0) {
        return {
          offers: Array.from(doubleMap.values()).sort(
            (a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier],
          ),
          usedSoloFallback: true,
        };
      }
    }

    return { offers: [], usedSoloFallback: false };
  };

  // Evaluate deals and traps
  const rawDealsBySlice = new Map<string, WeekendDeal[]>();
  const sliceMeta = new Map<
    string,
    {
      originIata: string;
      weekendWindow: WeekendWindow;
      departDate: string;
      returnDate: string;
      guests: GuestCount;
    }
  >();
  const trapResultCache = new Map<string, TrapDetectionResult>();
  const trapAlertsById = new Map<string, TrapAlert>();
  const rebuiltOriginsSet = new Set<string>();

  for (const flightRow of input.flights) {
    if (!allowedWindows.has(flightRow.weekendWindow)) {
      stats.skipped.windowFiltered += 1;
      continue;
    }

    const flightOffer = mapFlightRowToOffer(flightRow);
    if (!flightOffer) {
      stats.skipped.invalidFlightOrHotel += 1;
      continue;
    }

    rebuiltOriginsSet.add(flightOffer.originIata);
    const matchingCities = (citiesByIata.get(flightOffer.destIata) ?? []).filter(
      (city) => city.iata !== flightOffer.originIata,
    );

    if (matchingCities.length === 0) {
      stats.skipped.unknownDestinationCity += 1;
      continue;
    }

    for (const destCity of matchingCities) {
      // Detect hotel trap once per guest-independent route+weekend using 2-guest room baseline (or solo if only solo exists)
      const routeTrapKey = `${flightOffer.originIata}|${destCity.slug}|${flightRow.weekendWindow}|${flightRow.departDate}`;
      let trapResult = trapResultCache.get(routeTrapKey);

      for (const guests of guestsList) {
        const { offers: hotelOffers, usedSoloFallback } = getHotelsForSlot(
          destCity.slug,
          flightRow.weekendWindow,
          flightRow.departDate,
          guests,
        );

        if (hotelOffers.length === 0) {
          stats.skipped.missingHotels += 1;
          continue;
        }

        if (usedSoloFallback) {
          stats.soloRoomFallbacksUsed += 1;
        }

        if (!trapResult) {
          const roomBaseline = getHotelsForSlot(
            destCity.slug,
            flightRow.weekendWindow,
            flightRow.departDate,
            2,
          );
          const trapHotels =
            roomBaseline.offers.length > 0 ? roomBaseline.offers : hotelOffers;

          trapResult = detectTrap({
            originIata: flightOffer.originIata,
            destCity,
            weekendWindow: flightRow.weekendWindow,
            departDate: flightRow.departDate,
            returnDate: flightRow.returnDate,
            flightPriceEur: flightOffer.priceEur,
            hotels: trapHotels,
            cachedAt: cachedAtIso,
          });
          trapResultCache.set(routeTrapKey, trapResult);

          if (trapResult.isTrap && trapResult.trapAlert) {
            trapAlertsById.set(trapResult.trapAlert.id, trapResult.trapAlert);
          }
        }

        const selectedHotel =
          hotelOffers.find((hotel) => hotel.tier === "value") ?? hotelOffers[0];

        const scored = scoreDeal({
          flight: flightOffer,
          hotel: selectedHotel,
          guests,
        });

        const dealId = buildWeekendDealId({
          originIata: flightOffer.originIata,
          destCitySlug: destCity.slug,
          departDate: flightRow.departDate,
          weekendWindow: flightRow.weekendWindow,
          guests,
        });

        const parsedDeal = WeekendDealSchema.safeParse({
          id: dealId,
          originIata: flightOffer.originIata,
          destCity,
          weekendWindow: flightRow.weekendWindow,
          departDate: flightRow.departDate,
          returnDate: flightRow.returnDate,
          guests,
          flight: flightOffer,
          hotels: hotelOffers,
          selectedHotel,
          totalPerPersonEur: scored.totalPerPersonEur,
          totalGroupEur: scored.totalGroupEur,
          valueScore: scored.valueScore,
          isRoccosPick: false,
          isTrap: trapResult.isTrap,
          ...(trapResult.isTrap && trapResult.trapReason
            ? { trapReason: trapResult.trapReason }
            : {}),
          cachedAt: cachedAtIso,
        });

        if (!parsedDeal.success) {
          stats.skipped.invalidDeal += 1;
          continue;
        }

        const sliceKey = buildDealSliceKey({
          originIata: flightOffer.originIata,
          departDate: flightRow.departDate,
          weekendWindow: flightRow.weekendWindow,
          guests,
        });

        const bucket = rawDealsBySlice.get(sliceKey);
        if (bucket) {
          bucket.push(parsedDeal.data);
        } else {
          rawDealsBySlice.set(sliceKey, [parsedDeal.data]);
          sliceMeta.set(sliceKey, {
            originIata: flightOffer.originIata,
            weekendWindow: flightRow.weekendWindow,
            departDate: flightRow.departDate,
            returnDate: flightRow.returnDate,
            guests,
          });
        }
      }
    }
  }

  // Apply Rocco's Pick per (origin, departDate, weekendWindow, guests) slice and sort by Rocco's Value
  const finalDeals: WeekendDeal[] = [];
  const dealsBySlice = new Map<string, CachedDealsPayload>();

  for (const [sliceKey, sliceDeals] of rawDealsBySlice.entries()) {
    const withPick = applyRoccosPick(sliceDeals).sort(compareDealsByValue);
    if (withPick.some((deal) => deal.isRoccosPick)) {
      stats.roccosPicksAssigned += 1;
    }

    finalDeals.push(...withPick);
    const meta = sliceMeta.get(sliceKey)!;
    dealsBySlice.set(sliceKey, {
      originIata: meta.originIata,
      weekendId: `${meta.departDate}_${meta.weekendWindow}`,
      weekendWindow: meta.weekendWindow,
      departDate: meta.departDate,
      returnDate: meta.returnDate,
      guests: meta.guests,
      deals: withPick,
      cachedAt: cachedAtIso,
    });
  }

  // Group trap alerts by (origin, departDate, weekendWindow) sorted by worst severity first
  const allTraps = Array.from(trapAlertsById.values()).sort(
    compareTrapAlertsBySeverity,
  );
  const trapsBySlot = new Map<string, CachedTrapAlertsPayload>();

  // Ensure every built (origin, departDate, window) slot gets a traps cache entry (even [] when no traps exist!)
  for (const meta of sliceMeta.values()) {
    const slotKey = buildTrapSlotKey({
      originIata: meta.originIata,
      departDate: meta.departDate,
      weekendWindow: meta.weekendWindow,
    });
    if (!trapsBySlot.has(slotKey)) {
      trapsBySlot.set(slotKey, {
        originIata: meta.originIata,
        weekendId: `${meta.departDate}_${meta.weekendWindow}`,
        weekendWindow: meta.weekendWindow,
        departDate: meta.departDate,
        returnDate: meta.returnDate,
        trapAlerts: [],
        cachedAt: cachedAtIso,
      });
    }
  }

  for (const alert of allTraps) {
    const slotKey = buildTrapSlotKey({
      originIata: alert.originIata,
      departDate: alert.departDate,
      weekendWindow: alert.weekendWindow,
    });
    const entry = trapsBySlot.get(slotKey);
    if (entry) {
      entry.trapAlerts.push(alert);
    } else {
      trapsBySlot.set(slotKey, {
        originIata: alert.originIata,
        weekendId: `${alert.departDate}_${alert.weekendWindow}`,
        weekendWindow: alert.weekendWindow,
        departDate: alert.departDate,
        returnDate: alert.returnDate,
        trapAlerts: [alert],
        cachedAt: cachedAtIso,
      });
    }
  }

  for (const entry of trapsBySlot.values()) {
    entry.trapAlerts.sort(compareTrapAlertsBySeverity);
  }

  stats.dealsBuilt = finalDeals.length;
  stats.trapsDetected = allTraps.length;

  return {
    deals: finalDeals,
    trapAlerts: allTraps,
    dealRows: finalDeals.map((deal) => toWeekendDealRow(deal, input.cachedAt)),
    trapRows: allTraps.map((alert) => toTrapAlertRow(alert, input.cachedAt)),
    dealsBySlice,
    trapsBySlot,
    rebuiltOrigins: Array.from(rebuiltOriginsSet).sort(),
    stats,
  };
}

// --- Redis Pre-Warming & Worker Orchestration ---

function extractSafeErrorInfo(error: unknown): {
  code: string;
  message: string;
} {
  if (isEnvValidationError(error)) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof Error) {
    return { code: error.name || "ERROR", message: error.message };
  }
  return { code: "UNKNOWN_ERROR", message: "Unexpected deal matrix build failure" };
}

const defaultLogger: DealMatrixLogger = {
  info(payload) {
    console.info(JSON.stringify(payload));
  },
  error(payload) {
    console.error(JSON.stringify(payload));
  },
};

async function prewarmRedisMatrix(params: {
  cache: Pick<CacheClient, "set">;
  combined: CombineWeekendMatrixResult;
  builtAt: Date;
  runId: string;
  logger: DealMatrixLogger;
}): Promise<{ warmed: number; errors: number }> {
  const { cache, combined, builtAt, runId, logger } = params;
  let warmed = 0;
  let errors = 0;

  // Track nearest upcoming weekend per (origin, window, guests) and (origin, window) for default keys
  const nearestDealsByOriginWindowGuests = new Map<string, CachedDealsPayload>();
  const nearestTrapsByOriginWindow = new Map<string, CachedTrapAlertsPayload>();

  const writeKey = async (
    key: string,
    payload: unknown,
    ttlSeconds: number,
    staleTtlSeconds: number,
  ) => {
    try {
      await cache.set(key, payload, {
        ttlSeconds,
        staleTtlSeconds,
        now: builtAt,
      });
      warmed += 1;
    } catch (error) {
      errors += 1;
      const safeErr = extractSafeErrorInfo(error);
      logger.error({
        event: "cron.build_deals.cache_warm_error",
        runId,
        cacheKey: key,
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });
    }
  };

  for (const payload of combined.dealsBySlice.values()) {
    const exactKey = buildDealsCacheKey({
      origin: payload.originIata,
      weekend: payload.weekendId,
      guests: payload.guests,
    });
    await writeKey(
      exactKey,
      payload,
      CACHE_TTL_SECONDS.dealsFresh,
      CACHE_TTL_SECONDS.dealsStale,
    );

    const defaultBucketKey = `${payload.originIata}|${payload.weekendWindow}|${payload.guests}`;
    const currentNearest = nearestDealsByOriginWindowGuests.get(defaultBucketKey);
    if (!currentNearest || payload.departDate < currentNearest.departDate) {
      nearestDealsByOriginWindowGuests.set(defaultBucketKey, payload);
    }
  }

  for (const payload of nearestDealsByOriginWindowGuests.values()) {
    const windowDefaultKey = buildDealsCacheKey({
      origin: payload.originIata,
      weekend: payload.weekendWindow,
      guests: payload.guests,
    });
    await writeKey(
      windowDefaultKey,
      payload,
      CACHE_TTL_SECONDS.dealsFresh,
      CACHE_TTL_SECONDS.dealsStale,
    );
  }

  for (const payload of combined.trapsBySlot.values()) {
    const exactKey = buildTrapAlertsCacheKey({
      origin: payload.originIata,
      weekend: payload.weekendId,
    });
    await writeKey(
      exactKey,
      payload,
      CACHE_TTL_SECONDS.trapsFresh,
      CACHE_TTL_SECONDS.trapsStale,
    );

    const defaultBucketKey = `${payload.originIata}|${payload.weekendWindow}`;
    const currentNearest = nearestTrapsByOriginWindow.get(defaultBucketKey);
    if (!currentNearest || payload.departDate < currentNearest.departDate) {
      nearestTrapsByOriginWindow.set(defaultBucketKey, payload);
    }
  }

  for (const payload of nearestTrapsByOriginWindow.values()) {
    const windowDefaultKey = buildTrapAlertsCacheKey({
      origin: payload.originIata,
      weekend: payload.weekendWindow,
    });
    await writeKey(
      windowDefaultKey,
      payload,
      CACHE_TTL_SECONDS.trapsFresh,
      CACHE_TTL_SECONDS.trapsStale,
    );
  }

  return { warmed, errors };
}

/**
 * Executes the Weekend Matrix Combiner: loads active `cached_flights` +
 * `cached_hotels`, joins & scores them with `scoring.ts` and `traps.ts`,
 * upserts `weekend_deals` + `trap_alerts` in PostgreSQL, prunes resolved traps,
 * and pre-warms Redis Tier-1 keys + `cron:freshness:deals`.
 */
export async function runDealMatrixBuild(
  deps: RunDealMatrixBuildDeps,
  options: RunDealMatrixBuildOptions = {},
): Promise<BuildDealsSummary> {
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger ?? defaultLogger;
  const runId = deps.runId ?? randomUUID();
  const startedDate = now();
  const startedAtMs = startedDate.getTime();
  const minDepartDate = startedDate.toISOString().slice(0, 10);
  const includeExpired = options.includeExpired ?? false;
  const skipCacheWarm = options.skipCacheWarm ?? false;

  const [allCities, flights, hotels] = await Promise.all([
    deps.repository.getCities(),
    deps.repository.getCachedFlights({
      origins: options.origins,
      minDepartDate,
      includeExpired,
      now: startedDate,
    }),
    deps.repository.getCachedHotels({
      minCheckInDate: minDepartDate,
      includeExpired,
      now: startedDate,
    }),
  ]);

  const combined = combineWeekendMatrix({
    cities: allCities,
    flights,
    hotels,
    guestsList: options.guests,
    windows: options.windows,
    cachedAt: startedDate,
  });

  const [dealsUpserted, trapsUpserted] = await Promise.all([
    deps.repository.upsertWeekendDeals(combined.dealRows),
    deps.repository.upsertTrapAlerts(combined.trapRows),
  ]);

  const originsToPrune =
    options.origins && options.origins.length > 0
      ? [...options.origins]
      : combined.rebuiltOrigins;
  const windowsToPrune =
    options.windows && options.windows.length > 0
      ? [...options.windows]
      : [...WEEKEND_WINDOWS];
  const trapsPruned = deps.repository.pruneResolvedTrapAlerts
    ? await deps.repository.pruneResolvedTrapAlerts({
        origins: originsToPrune,
        windows: windowsToPrune,
        minDepartDate,
        activeTrapIds: combined.trapAlerts.map((alert) => alert.id),
      })
    : 0;

  let redisKeysWarmed = 0;
  let redisErrors = 0;
  if (deps.cache && !skipCacheWarm) {
    const warmResult = await prewarmRedisMatrix({
      cache: deps.cache,
      combined,
      builtAt: startedDate,
      runId,
      logger,
    });
    redisKeysWarmed = warmResult.warmed;
    redisErrors = warmResult.errors;
  }

  const finishedDate = now();
  const durationMs = Math.max(0, finishedDate.getTime() - startedAtMs);
  const status: BuildDealsSummary["status"] =
    redisErrors > 0 ? "partial" : "ok";

  let freshnessCached = false;
  if (deps.cache) {
    const freshnessPayload: DealMatrixFreshnessRecord = {
      job: "deals",
      runId,
      status,
      builtAt: finishedDate.toISOString(),
      durationMs,
      originsProcessed: combined.rebuiltOrigins.length,
      dealsBuilt: combined.stats.dealsBuilt,
      dealsUpserted,
      trapsDetected: combined.stats.trapsDetected,
      trapsUpserted,
      redisKeysWarmed,
      redisErrors,
    };

    try {
      await deps.cache.set(
        buildCronFreshnessCacheKey("deals"),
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
        event: "cron.build_deals.freshness_cache_error",
        runId,
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });
    }
  }

  const summary: BuildDealsSummary = {
    ok: true,
    runId,
    status,
    startedAt: startedDate.toISOString(),
    finishedAt: finishedDate.toISOString(),
    durationMs,
    originsProcessed: combined.rebuiltOrigins,
    flightsLoaded: combined.stats.flightsLoaded,
    hotelsLoaded: combined.stats.hotelsLoaded,
    dealsBuilt: combined.stats.dealsBuilt,
    dealsUpserted,
    trapsDetected: combined.stats.trapsDetected,
    trapsUpserted,
    trapsPruned,
    roccosPicksAssigned: combined.stats.roccosPicksAssigned,
    soloRoomFallbacksUsed: combined.stats.soloRoomFallbacksUsed,
    redisKeysWarmed,
    redisErrors,
    freshnessCached,
    skipped: combined.stats.skipped,
  };

  logger.info({
    event: "cron.build_deals.completed",
    runId: summary.runId,
    status: summary.status,
    durationMs: summary.durationMs,
    originsProcessed: summary.originsProcessed,
    flightsLoaded: summary.flightsLoaded,
    hotelsLoaded: summary.hotelsLoaded,
    dealsBuilt: summary.dealsBuilt,
    dealsUpserted: summary.dealsUpserted,
    trapsDetected: summary.trapsDetected,
    trapsUpserted: summary.trapsUpserted,
    trapsPruned: summary.trapsPruned,
    redisKeysWarmed: summary.redisKeysWarmed,
    redisErrors: summary.redisErrors,
    freshnessCached: summary.freshnessCached,
  });

  return summary;
}

// --- Route Handler Factory (Dependency-Injectable for Integration Tests) ---

export interface BuildDealsRouteOverrides {
  env?: EnvInput;
  repository?: DealMatrixRepository;
  cache?: Pick<CacheClient, "set">;
  logger?: DealMatrixLogger;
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
 * Creates a Next.js App Router GET/POST handler for `/api/cron/build-deals`.
 */
export function createBuildDealsHandler(overrides?: BuildDealsRouteOverrides) {
  return async function handleBuildDeals(
    request: Request,
  ): Promise<NextResponse> {
    const auth = verifyCronRequest(request, overrides?.env);
    if (!auth.ok) {
      return jsonNoStore({ ok: false, error: auth.error }, auth.status);
    }

    const requestUrl = new URL(request.url);
    const parsedQuery = parseBuildDealsQuery(requestUrl.searchParams);
    if (!parsedQuery.ok) {
      return jsonNoStore({ ok: false, error: parsedQuery.error }, 400);
    }

    const rawEnv = overrides?.env;
    let repository = overrides?.repository;

    if (!repository) {
      if (!isDatabaseConfigured(rawEnv ?? process.env)) {
        return jsonNoStore(
          {
            ok: false,
            error: "DATABASE_URL is not configured for deal matrix build.",
          },
          503,
        );
      }
      try {
        repository = createDrizzleDealMatrixRepository(getDb());
      } catch {
        return jsonNoStore(
          { ok: false, error: "Failed to initialize deal matrix database client." },
          500,
        );
      }
    }

    try {
      const summary = await runDealMatrixBuild(
        {
          repository,
          cache: overrides?.cache ?? getCache(),
          logger: overrides?.logger,
          now: overrides?.now,
          runId: overrides?.runId,
        },
        parsedQuery.data,
      );

      const httpStatus = summary.status === "ok" ? 200 : 207;
      return jsonNoStore(summary, httpStatus);
    } catch (error) {
      const safeErr = extractSafeErrorInfo(error);
      (overrides?.logger ?? defaultLogger).error({
        event: "cron.build_deals.fatal_error",
        errorCode: safeErr.code,
        errorMessage: safeErr.message,
      });

      return jsonNoStore(
        {
          ok: false,
          status: "failed",
          errorCode: safeErr.code,
          error: "Deal matrix builder encountered a fatal error.",
        },
        500,
      );
    }
  };
}
