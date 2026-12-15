import { getNextBookableWeekends } from "@/components/search/weekends";
import type { NewCachedFlightRow } from "@/db/schema";
import type { TravelpayoutsFareRecord } from "@/lib/providers/travelpayouts";
import { DEFAULT_SCORING_CONFIG, roundEur } from "@/lib/scoring";
import {
  FlightOfferSchema,
  getStayNights,
  IsoDateSchema,
  WEEKEND_WINDOW_NIGHTS,
  WEEKEND_WINDOWS,
  type FlightOffer,
  type WeekendWindow,
} from "@/types/deal";
import type { WeekendId } from "@/types/search";

export const DEFAULT_WEEKEND_COUNT = 6;
export const DEFAULT_MAX_STOPS_PER_LEG = 1;
export const DEFAULT_MAX_LEG_DURATION_MIN = 480;
export const DEFAULT_MAX_ROUND_TRIP_DURATION_MIN = 960;
export const DEFAULT_FLIGHT_CACHE_TTL_HOURS = 4;
export const DEFAULT_FLIGHT_PARTNER_NAME = "Aviasales";
export const DEFAULT_AVIASALES_HOST = "https://www.aviasales.com";

/**
 * Common European carrier IATA codes mapped to clean display names.
 * Unknown codes fall back to the uppercase IATA carrier code.
 */
export const EUROPEAN_AIRLINE_NAMES: Readonly<Record<string, string>> = {
  A3: "Aegean Airlines",
  AF: "Air France",
  AY: "Finnair",
  AZ: "ITA Airways",
  BA: "British Airways",
  BT: "airBaltic",
  DS: "easyJet Switzerland",
  DY: "Norwegian",
  EC: "easyJet Europe",
  EI: "Aer Lingus",
  EN: "Air Dolomiti",
  EW: "Eurowings",
  FI: "Icelandair",
  FR: "Ryanair",
  HV: "Transavia",
  I2: "Iberia Express",
  IB: "Iberia",
  JU: "Air Serbia",
  KL: "KLM",
  LH: "Lufthansa",
  LO: "LOT Polish Airlines",
  LS: "Jet2",
  LX: "SWISS",
  OS: "Austrian Airlines",
  OU: "Croatia Airlines",
  PC: "Pegasus Airlines",
  QS: "Smartwings",
  RK: "Ryanair UK",
  RO: "TAROM",
  SK: "SAS",
  SN: "Brussels Airlines",
  TK: "Turkish Airlines",
  TO: "Transavia France",
  TP: "TAP Air Portugal",
  U2: "easyJet",
  UX: "Air Europa",
  V7: "Volotea",
  VY: "Vueling",
  W4: "Wizz Air Malta",
  W6: "Wizz Air",
  W9: "Wizz Air UK",
};

export interface BookableWeekendSlot {
  id: WeekendId;
  window: WeekendWindow;
  departDate: string;
  returnDate: string;
  nights: 2 | 3;
}

export interface NormalizedWeekendFlight {
  offer: FlightOffer;
  weekendWindow: WeekendWindow;
  weekendId: WeekendId;
  departDate: string;
  returnDate: string;
  nights: 2 | 3;
  originAirport: string;
  destinationAirport: string;
  airlineCode: string;
  flightNumber: string;
  searchLinkPath: string;
  expiresAt: string;
}

export interface NormalizeFlightsStats {
  inputCount: number;
  acceptedCount: number;
  deduplicatedCount: number;
  rejected: {
    oneWayOrMissingReturn: number;
    expired: number;
    invalidRouteOrDates: number;
    outsideWeekendWindows: number;
    excessiveStops: number;
    extremeLayoverDuration: number;
    notInAllowedDestinations: number;
    invalidOffer: number;
  };
}

export interface NormalizeFlightsResult {
  flights: NormalizedWeekendFlight[];
  offers: FlightOffer[];
  weekendSlots: BookableWeekendSlot[];
  stats: NormalizeFlightsStats;
}

export interface AffiliateUrlBuilderContext {
  fare: TravelpayoutsFareRecord;
  originIata: string;
  destIata: string;
  weekendWindow: WeekendWindow;
  departDate: string;
  returnDate: string;
}

export interface NormalizeFlightsOptions {
  /** Reference date used to compute the next bookable weekend slots (defaults to now). */
  referenceDate?: Date | string;
  /** Number of upcoming weekends to match per window (default 6). */
  weekendCount?: number;
  /** Timestamp recorded as `FlightOffer.foundAt` (defaults to `referenceDate` or now). */
  foundAt?: Date | string;
  /** Fallback TTL in hours when upstream `expiresAt` is absent (default 4h). */
  defaultTtlHours?: number;
  /** Maximum stops allowed on either outbound or return leg (default 1). */
  maxStopsPerLeg?: number;
  /** Maximum duration in minutes allowed for a single leg (default 480 = 8h). */
  maxLegDurationMin?: number;
  /** Maximum total round-trip duration in minutes when per-leg durations are unavailable (default 960 = 16h). */
  maxRoundTripDurationMin?: number;
  /** Stop penalty in EUR used when choosing the best duplicate fare for a route/window (default 45, matching SPEC Value Score). */
  dedupeStopPenaltyEur?: number;
  /** Optional allowlist of destination city IATA codes (case-insensitive). */
  allowedDestIatas?: ReadonlySet<string> | readonly string[];
  /** Optional airport-to-metro IATA alias overrides (e.g. `{ BGY: "MIL", STN: "LON" }`). */
  iataAliasMap?: Readonly<Record<string, string>>;
  /** Optional partner label (default `"Aviasales"`). */
  partnerName?: string;
  /** Optional affiliate link builder hook (wired to Phase 29's `sub_id` builder in Phase 30). */
  buildAffiliateUrl?: (context: AffiliateUrlBuilderContext) => string;
}

// --- Date & Weekend Window Matching ---

/**
 * Extracts the airport wall-clock calendar date (`YYYY-MM-DD`) directly from an
 * ISO-8601 date or datetime string without timezone conversion.
 */
export function extractIsoCalendarDate(isoDateOrTimestamp: string): string | null {
  const candidate = isoDateOrTimestamp.trim().slice(0, 10);
  const parsed = IsoDateSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function getUtcDayOfWeek(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * Classifies a `(departDate, returnDate)` pair into one of the three OnCrumbs
 * weekend windows (`fri-sun`, `sat-mon`, or `fri-mon`), or returns `null` if
 * it does not match a valid weekend shape.
 */
export function classifyWeekendWindow(
  departDateOrTimestamp: string,
  returnDateOrTimestamp: string,
): WeekendWindow | null {
  const departDate = extractIsoCalendarDate(departDateOrTimestamp);
  const returnDate = extractIsoCalendarDate(returnDateOrTimestamp);
  if (!departDate || !returnDate) {
    return null;
  }

  const nights = getStayNights(departDate, returnDate);
  const departWeekday = getUtcDayOfWeek(departDate); // 5 = Fri, 6 = Sat

  if (departWeekday === 5 && nights === WEEKEND_WINDOW_NIGHTS["fri-sun"]) {
    return "fri-sun";
  }
  if (departWeekday === 6 && nights === WEEKEND_WINDOW_NIGHTS["sat-mon"]) {
    return "sat-mon";
  }
  if (departWeekday === 5 && nights === WEEKEND_WINDOW_NIGHTS["fri-mon"]) {
    return "fri-mon";
  }

  return null;
}

const WINDOW_SORT_ORDER: Readonly<Record<WeekendWindow, number>> = {
  "fri-sun": 0,
  "sat-mon": 1,
  "fri-mon": 2,
};

/**
 * Generates all upcoming bookable weekend slots across `fri-sun`, `sat-mon`,
 * and `fri-mon` for the next `weekendCount` weekends (default 6 -> 18 slots),
 * matching the exact UTC schedule used by the frontend `WeekendPicker`.
 */
export function getBookableWeekendSlots(
  referenceDate?: Date | string,
  weekendCount = DEFAULT_WEEKEND_COUNT,
): BookableWeekendSlot[] {
  if (!Number.isInteger(weekendCount) || weekendCount < 1) {
    throw new Error("weekendCount must be a positive integer.");
  }

  const slots: BookableWeekendSlot[] = [];
  for (const window of WEEKEND_WINDOWS) {
    const options = getNextBookableWeekends(window, referenceDate, weekendCount);
    for (const option of options) {
      slots.push({
        id: option.id,
        window: option.window,
        departDate: option.departDate,
        returnDate: option.returnDate,
        nights: option.nights,
      });
    }
  }

  return slots.sort((a, b) => {
    const dateDiff = a.departDate.localeCompare(b.departDate);
    if (dateDiff !== 0) return dateDiff;
    return WINDOW_SORT_ORDER[a.window] - WINDOW_SORT_ORDER[b.window];
  });
}

function buildSlotLookupKey(departDate: string, returnDate: string): string {
  return `${departDate}|${returnDate}`;
}

/**
 * Matches a departure/return date or timestamp against the upcoming bookable
 * weekend slots. Returns the exact matching `BookableWeekendSlot` or `null`.
 */
export function matchBookableWeekendSlot(
  departDateOrTimestamp: string,
  returnDateOrTimestamp: string,
  slots: readonly BookableWeekendSlot[],
): BookableWeekendSlot | null {
  const departDate = extractIsoCalendarDate(departDateOrTimestamp);
  const returnDate = extractIsoCalendarDate(returnDateOrTimestamp);
  if (!departDate || !returnDate) {
    return null;
  }

  for (const slot of slots) {
    if (slot.departDate === departDate && slot.returnDate === returnDate) {
      return slot;
    }
  }
  return null;
}

// --- Field Mapping, Layover Filtering & Deduplication Helpers ---

export function resolveAirlineDisplayName(airlineCode: string): string {
  const normalized = airlineCode.trim().toUpperCase();
  return EUROPEAN_AIRLINE_NAMES[normalized] ?? normalized;
}

export function buildFlightOfferId(params: {
  originIata: string;
  destIata: string;
  departDate: string;
  weekendWindow: WeekendWindow;
}): string {
  return `flt-${params.originIata.toLowerCase()}-${params.destIata.toLowerCase()}-${params.departDate}-${params.weekendWindow}`;
}

export function buildRouteWindowKey(params: {
  originIata: string;
  destIata: string;
  weekendWindow: WeekendWindow;
  departDate: string;
}): string {
  return `${params.originIata}|${params.destIata}|${params.weekendWindow}|${params.departDate}`;
}

export function buildFallbackAviasalesUrl(searchLinkPath: string): string {
  const safePath = `/${searchLinkPath.trim().replace(/^\/+/, "")}`;
  const url = new URL(safePath, DEFAULT_AVIASALES_HOST);
  if (url.origin !== DEFAULT_AVIASALES_HOST) {
    throw new Error("Resolved Aviasales URL origin mismatch.");
  }
  if (!url.searchParams.has("currency")) {
    url.searchParams.set("currency", "EUR");
  }
  return url.toString();
}

function normalizeIataWithAlias(
  rawIata: string,
  aliasMap?: Readonly<Record<string, string>>,
): string {
  const upper = rawIata.trim().toUpperCase();
  if (!aliasMap) {
    return upper;
  }
  const mapped = aliasMap[upper];
  return mapped ? mapped.trim().toUpperCase() : upper;
}

function normalizeIsoTimestamp(value: Date | string | undefined, fallback: Date): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    const parsedMs = Date.parse(value);
    if (!Number.isNaN(parsedMs)) {
      return new Date(parsedMs).toISOString();
    }
  }
  return fallback.toISOString();
}

interface LegDurationAssessment {
  displayDurationMin: number;
  exceedsLimit: boolean;
}

function assessLegDurations(
  fare: TravelpayoutsFareRecord,
  maxLegDurationMin: number,
  maxRoundTripDurationMin: number,
): LegDurationAssessment | null {
  const hasTo = fare.durationToMin !== undefined && fare.durationToMin > 0;
  const hasBack = fare.durationBackMin !== undefined && fare.durationBackMin > 0;

  if (hasTo && hasBack) {
    const toMin = fare.durationToMin as number;
    const backMin = fare.durationBackMin as number;
    const worstLeg = Math.max(toMin, backMin);
    return {
      displayDurationMin: toMin,
      exceedsLimit:
        worstLeg > maxLegDurationMin ||
        toMin + backMin > maxRoundTripDurationMin,
    };
  }

  if (hasTo) {
    const toMin = fare.durationToMin as number;
    return {
      displayDurationMin: toMin,
      exceedsLimit:
        toMin > maxLegDurationMin ||
        (fare.durationMin > 0 && fare.durationMin > maxRoundTripDurationMin),
    };
  }

  if (hasBack) {
    const backMin = fare.durationBackMin as number;
    return {
      displayDurationMin: backMin,
      exceedsLimit:
        backMin > maxLegDurationMin ||
        (fare.durationMin > 0 && fare.durationMin > maxRoundTripDurationMin),
    };
  }

  if (fare.durationMin <= 0) {
    return null;
  }

  // `grouped_prices` supplies total round-trip duration without per-leg split.
  const estimatedLegMin = Math.max(1, Math.round(fare.durationMin / 2));
  return {
    displayDurationMin: estimatedLegMin,
    exceedsLimit:
      fare.durationMin > maxRoundTripDurationMin ||
      estimatedLegMin > maxLegDurationMin,
  };
}

function compareNormalizedFlights(
  a: NormalizedWeekendFlight,
  b: NormalizedWeekendFlight,
  stopPenaltyEur: number,
): number {
  const scoreA = a.offer.priceEur + (a.offer.stops > 0 ? stopPenaltyEur : 0);
  const scoreB = b.offer.priceEur + (b.offer.stops > 0 ? stopPenaltyEur : 0);
  if (scoreA !== scoreB) return scoreA - scoreB;

  if (a.offer.priceEur !== b.offer.priceEur) {
    return a.offer.priceEur - b.offer.priceEur;
  }

  if (a.offer.stops !== b.offer.stops) {
    return a.offer.stops - b.offer.stops;
  }

  if (a.offer.durationMin !== b.offer.durationMin) {
    return a.offer.durationMin - b.offer.durationMin;
  }

  const departDiff = a.offer.departAt.localeCompare(b.offer.departAt);
  if (departDiff !== 0) return departDiff;

  return a.offer.airline.localeCompare(b.offer.airline);
}

// --- Main Normalizer Pipeline ---

/**
 * Normalizes raw Travelpayouts v3 fares into validated `FlightOffer` records
 * matched strictly to the next bookable European weekend windows (`fri-sun`,
 * `sat-mon`, `fri-mon`), rejecting expired fares, extreme layovers/stops, and
 * deduplicating competing fares per `(origin, dest, weekendWindow, departDate)`.
 */
export function normalizeTravelpayoutsFares(
  rawFares: readonly TravelpayoutsFareRecord[],
  options: NormalizeFlightsOptions = {},
): NormalizeFlightsResult {
  const nowDate =
    options.referenceDate instanceof Date
      ? options.referenceDate
      : typeof options.referenceDate === "string" &&
          !Number.isNaN(Date.parse(options.referenceDate))
        ? new Date(options.referenceDate)
        : new Date();

  const weekendCount = options.weekendCount ?? DEFAULT_WEEKEND_COUNT;
  const maxStopsPerLeg = options.maxStopsPerLeg ?? DEFAULT_MAX_STOPS_PER_LEG;
  const maxLegDurationMin =
    options.maxLegDurationMin ?? DEFAULT_MAX_LEG_DURATION_MIN;
  const maxRoundTripDurationMin =
    options.maxRoundTripDurationMin ?? DEFAULT_MAX_ROUND_TRIP_DURATION_MIN;
  const dedupeStopPenaltyEur =
    options.dedupeStopPenaltyEur ?? DEFAULT_SCORING_CONFIG.layoverPenaltyEur;
  const defaultTtlHours =
    options.defaultTtlHours ?? DEFAULT_FLIGHT_CACHE_TTL_HOURS;
  const partnerName = options.partnerName ?? DEFAULT_FLIGHT_PARTNER_NAME;

  const foundAtIso = normalizeIsoTimestamp(options.foundAt, nowDate);
  const foundAtMs = Date.parse(foundAtIso);
  const fallbackExpiresAtIso = new Date(
    foundAtMs + Math.max(1, defaultTtlHours) * 60 * 60 * 1_000,
  ).toISOString();

  const weekendSlots = getBookableWeekendSlots(nowDate, weekendCount);
  const slotByPair = new Map<string, BookableWeekendSlot>();
  for (const slot of weekendSlots) {
    slotByPair.set(buildSlotLookupKey(slot.departDate, slot.returnDate), slot);
  }

  const allowedDestinations = options.allowedDestIatas
    ? new Set(
        Array.from(options.allowedDestIatas, (code) =>
          code.trim().toUpperCase(),
        ),
      )
    : null;

  const stats: NormalizeFlightsStats = {
    inputCount: rawFares.length,
    acceptedCount: 0,
    deduplicatedCount: 0,
    rejected: {
      oneWayOrMissingReturn: 0,
      expired: 0,
      invalidRouteOrDates: 0,
      outsideWeekendWindows: 0,
      excessiveStops: 0,
      extremeLayoverDuration: 0,
      notInAllowedDestinations: 0,
      invalidOffer: 0,
    },
  };

  const bestByRouteWindow = new Map<string, NormalizedWeekendFlight>();

  for (const fare of rawFares) {
    if (!fare.returnAt) {
      stats.rejected.oneWayOrMissingReturn += 1;
      continue;
    }

    const departMs = Date.parse(fare.departureAt);
    const returnMs = Date.parse(fare.returnAt);
    if (
      Number.isNaN(departMs) ||
      Number.isNaN(returnMs) ||
      returnMs <= departMs
    ) {
      stats.rejected.invalidRouteOrDates += 1;
      continue;
    }

    if (fare.expiresAt) {
      const expiresMs = Date.parse(fare.expiresAt);
      if (!Number.isNaN(expiresMs) && expiresMs <= foundAtMs) {
        stats.rejected.expired += 1;
        continue;
      }
    }

    const originIata = normalizeIataWithAlias(fare.origin, options.iataAliasMap);
    const destIata = normalizeIataWithAlias(
      fare.destination,
      options.iataAliasMap,
    );
    if (originIata === destIata) {
      stats.rejected.invalidRouteOrDates += 1;
      continue;
    }

    if (allowedDestinations && !allowedDestinations.has(destIata)) {
      stats.rejected.notInAllowedDestinations += 1;
      continue;
    }

    const departDate = extractIsoCalendarDate(fare.departureAt);
    const returnDate = extractIsoCalendarDate(fare.returnAt);
    if (!departDate || !returnDate) {
      stats.rejected.invalidRouteOrDates += 1;
      continue;
    }

    const slot = slotByPair.get(buildSlotLookupKey(departDate, returnDate));
    if (!slot) {
      stats.rejected.outsideWeekendWindows += 1;
      continue;
    }

    const outboundStops = fare.transfers;
    const returnStops = fare.returnTransfers ?? 0;
    const worstLegStops = Math.max(outboundStops, returnStops);
    if (worstLegStops > maxStopsPerLeg) {
      stats.rejected.excessiveStops += 1;
      continue;
    }

    const durationAssessment = assessLegDurations(
      fare,
      maxLegDurationMin,
      maxRoundTripDurationMin,
    );
    if (!durationAssessment || durationAssessment.exceedsLimit) {
      stats.rejected.extremeLayoverDuration += 1;
      continue;
    }

    const affiliateUrl = options.buildAffiliateUrl
      ? options.buildAffiliateUrl({
          fare,
          originIata,
          destIata,
          weekendWindow: slot.window,
          departDate: slot.departDate,
          returnDate: slot.returnDate,
        })
      : buildFallbackAviasalesUrl(fare.searchLinkPath);

    const offerCandidate: FlightOffer = {
      id: buildFlightOfferId({
        originIata,
        destIata,
        departDate: slot.departDate,
        weekendWindow: slot.window,
      }),
      originIata,
      destIata,
      departAt: fare.departureAt,
      returnAt: fare.returnAt,
      airline: resolveAirlineDisplayName(fare.airline),
      stops: worstLegStops,
      durationMin: durationAssessment.displayDurationMin,
      priceEur: roundEur(fare.priceEur),
      affiliateUrl,
      partnerName,
      foundAt: foundAtIso,
    };

    const validatedOffer = FlightOfferSchema.safeParse(offerCandidate);
    if (!validatedOffer.success) {
      stats.rejected.invalidOffer += 1;
      continue;
    }

    const expiresAt =
      fare.expiresAt && !Number.isNaN(Date.parse(fare.expiresAt))
        ? new Date(Date.parse(fare.expiresAt)).toISOString()
        : fallbackExpiresAtIso;

    const normalized: NormalizedWeekendFlight = {
      offer: validatedOffer.data,
      weekendWindow: slot.window,
      weekendId: slot.id,
      departDate: slot.departDate,
      returnDate: slot.returnDate,
      nights: slot.nights,
      originAirport: fare.originAirport,
      destinationAirport: fare.destinationAirport,
      airlineCode: fare.airline.trim().toUpperCase(),
      flightNumber: fare.flightNumber,
      searchLinkPath: fare.searchLinkPath,
      expiresAt,
    };

    const routeKey = buildRouteWindowKey({
      originIata,
      destIata,
      weekendWindow: slot.window,
      departDate: slot.departDate,
    });

    const existing = bestByRouteWindow.get(routeKey);
    if (!existing) {
      bestByRouteWindow.set(routeKey, normalized);
    } else {
      stats.deduplicatedCount += 1;
      if (compareNormalizedFlights(normalized, existing, dedupeStopPenaltyEur) < 0) {
        bestByRouteWindow.set(routeKey, normalized);
      }
    }
  }

  const flights = Array.from(bestByRouteWindow.values()).sort((a, b) => {
    const dateDiff = a.departDate.localeCompare(b.departDate);
    if (dateDiff !== 0) return dateDiff;
    const winDiff =
      WINDOW_SORT_ORDER[a.weekendWindow] - WINDOW_SORT_ORDER[b.weekendWindow];
    if (winDiff !== 0) return winDiff;
    const originDiff = a.offer.originIata.localeCompare(b.offer.originIata);
    if (originDiff !== 0) return originDiff;
    if (a.offer.priceEur !== b.offer.priceEur) {
      return a.offer.priceEur - b.offer.priceEur;
    }
    return a.offer.destIata.localeCompare(b.offer.destIata);
  });

  stats.acceptedCount = flights.length;

  return {
    flights,
    offers: flights.map((item) => item.offer),
    weekendSlots,
    stats,
  };
}

/**
 * Converts a normalized weekend flight into a Drizzle `cached_flights` insert
 * row ready for upsert in Phase 30's flight sync worker.
 */
export function toCachedFlightRow(
  flight: NormalizedWeekendFlight,
): NewCachedFlightRow {
  return {
    id: flight.offer.id,
    originIata: flight.offer.originIata,
    destIata: flight.offer.destIata,
    weekendWindow: flight.weekendWindow,
    departDate: flight.departDate,
    returnDate: flight.returnDate,
    departAt: new Date(flight.offer.departAt),
    returnAt: new Date(flight.offer.returnAt),
    airline: flight.offer.airline,
    stops: flight.offer.stops,
    durationMin: flight.offer.durationMin,
    priceEur: flight.offer.priceEur,
    affiliateUrl: flight.offer.affiliateUrl,
    partnerName: flight.offer.partnerName,
    foundAt: new Date(flight.offer.foundAt),
    expiresAt: new Date(flight.expiresAt),
  };
}
