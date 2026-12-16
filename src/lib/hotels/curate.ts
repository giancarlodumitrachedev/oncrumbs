import type { NewCachedHotelRow } from "@/db/schema";
import { classifyWeekendWindow } from "@/lib/flights/normalize";
import type { HotelRateRecord } from "@/lib/providers/hotels";
import {
  DEFAULT_SCORING_CONFIG,
  evaluateHotelQualityFloor,
  roundEur,
  type QualityFloorViolation,
} from "@/lib/scoring";
import {
  CitySlugSchema,
  getStayNights,
  GuestCountSchema,
  HOTEL_TIERS,
  HotelOfferSchema,
  IsoDateSchema,
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  WEEKEND_WINDOW_NIGHTS,
  type CityDestination,
  type GuestCount,
  type HotelOffer,
  type HotelPerks,
  type HotelTier,
  type WeekendWindow,
} from "@/types/deal";

export const DEFAULT_HOTEL_CACHE_TTL_HOURS = 6;
export const DEFAULT_MAX_PERKS = 2;
export const DEFAULT_HOTEL_FALLBACK_HOST = "https://www.booking.com";

const EARTH_RADIUS_KM = 6_371.0088;
const DEG_TO_RAD = Math.PI / 180;
const MAX_PERK_LENGTH = 48;

const TIER_ORDER: Readonly<Record<HotelTier, number>> = {
  budget: 0,
  value: 1,
  upgrade: 2,
};

export interface CurateHotelCandidate extends HotelRateRecord {
  /** Optional precomputed distance from city center in km when coordinates are absent. */
  distanceKm?: number;
}

export interface HotelAffiliateUrlContext {
  rate: HotelRateRecord;
  city: Pick<CityDestination, "slug" | "name" | "country" | "iata">;
  checkInDate: string;
  checkOutDate: string;
  guests: GuestCount;
  tier: HotelTier;
  offerId: string;
}

export interface CurateHotelsOptions {
  /** Target weekend destination city (provides slug, name, and center coordinates). */
  city: Pick<
    CityDestination,
    "slug" | "name" | "country" | "iata" | "centerLat" | "centerLng"
  >;
  /** Check-in date in YYYY-MM-DD format. */
  checkInDate: string;
  /** Check-out date in YYYY-MM-DD format. */
  checkOutDate: string;
  /** Number of adults (1 solo or 2 sharing, default 2). */
  guests?: GuestCount;
  /** Explicit weekend window override; inferred from check-in/check-out dates when omitted. */
  weekendWindow?: WeekendWindow;
  /** Minimum guest rating for the strict quality floor (default 7.5/10). */
  minRating?: number;
  /** Maximum distance from city center in km for the strict quality floor (default 5 km). */
  maxDistanceKm?: number;
  /**
   * When true, relaxes the strict quality floor (`< 7.5/10` or `> 5 km` stays are
   * eligible immediately while preserving `meetsQualityFloor: false`).
   */
  extremeBudget?: boolean;
  /**
   * When true and 0 hotels pass the strict quality floor, automatically falls back
   * to extreme-budget candidates and sets `usedExtremeBudgetFallback: true`.
   */
  allowExtremeBudgetFallback?: boolean;
  /** Optional hard distance ceiling enforced even under Extreme Budget mode. */
  extremeBudgetMaxDistanceKm?: number;
  /** Timestamp recorded as `foundAt` on cached rows (defaults to now). */
  foundAt?: Date | string;
  /** Cache TTL in hours for `expiresAt` (default 6h per SPEC). */
  defaultTtlHours?: number;
  /** Optional hook for Phase 33's hotel affiliate link builder. */
  buildAffiliateUrl?: (context: HotelAffiliateUrlContext) => string;
}

export interface CuratedWeekendHotel {
  offer: HotelOffer;
  provider: HotelRateRecord["provider"];
  providerHotelId: string;
  weekendWindow: WeekendWindow;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guests: GuestCount;
  meetsQualityFloor: boolean;
  qualityFloorViolations: readonly QualityFloorViolation[];
  hotelValueScore: number;
  foundAt: string;
  expiresAt: string;
  sourceUrl?: string;
}

export interface CurateHotelsStats {
  inputCount: number;
  deduplicatedCount: number;
  qualityEligibleCount: number;
  extremeBudgetEligibleCount: number;
  selectedCount: number;
  rejected: {
    invalidPriceOrName: number;
    missingCoordinates: number;
    missingRating: number;
    belowQualityFloor: number;
    invalidOffer: number;
  };
}

export interface CurateHotelsResult {
  citySlug: string;
  weekendWindow: WeekendWindow;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guests: GuestCount;
  /** Curated top-3 (or fewer) hotel tiers ordered `budget`, `value`, `upgrade`. */
  hotels: CuratedWeekendHotel[];
  /** Validated `HotelOffer` objects ready for `WeekendDeal.hotels`. */
  offers: HotelOffer[];
  /** Default selected hotel (`value` tier when present, else first curated offer). */
  selectedOffer: HotelOffer | null;
  /** True when the curated set relies on Extreme Budget fallback (`meetsQualityFloor: false`). */
  usedExtremeBudgetFallback: boolean;
  /** All deduplicated, distance-scored quality candidates (useful for trap median math). */
  qualityPoolCount: number;
  stats: CurateHotelsStats;
}

// --- Pure Geo, Perk & Scoring Utilities ---

export function roundDistanceKm(distanceKm: number): number {
  return Math.round((distanceKm + Number.EPSILON) * 100) / 100;
}

function assertValidCoordinates(
  lat: number,
  lng: number,
  label: string,
): void {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error(`${label} latitude must be between -90 and 90.`);
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error(`${label} longitude must be between -180 and 180.`);
  }
}

/**
 * Computes great-circle Haversine distance in kilometers between two
 * `(lat, lng)` points, rounded to 2 decimal places (`0.01 km`).
 */
export function calculateDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  assertValidCoordinates(from.lat, from.lng, "Origin");
  assertValidCoordinates(to.lat, to.lng, "Target");

  const dLat = (to.lat - from.lat) * DEG_TO_RAD;
  const dLng = (to.lng - from.lng) * DEG_TO_RAD;
  const lat1 = from.lat * DEG_TO_RAD;
  const lat2 = to.lat * DEG_TO_RAD;

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;
  const clampedA = Math.min(1, Math.max(0, a));
  const centralAngle = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));

  return roundDistanceKm(EARTH_RADIUS_KM * centralAngle);
}

interface AmenityMatcher {
  pattern: RegExp;
  label: string;
}

const PRIORITY_AMENITY_MATCHERS: readonly AmenityMatcher[] = [
  {
    pattern: /\b(free[\s_-]?cancel|refundable|cancel[\s_-]?free)\b/i,
    label: "Free cancellation",
  },
  {
    pattern: /\b(breakfast|bed[\s_-]?&?[\s_-]?breakfast)\b/i,
    label: "Breakfast included",
  },
  {
    pattern: /\b(late[\s_-]?check[\s_-]?out)\b/i,
    label: "Late check-out",
  },
  {
    pattern: /\b(early[\s_-]?check[\s_-]?in)\b/i,
    label: "Early check-in",
  },
  {
    pattern: /\b(luggage|baggage)[\s_-]?storage\b/i,
    label: "Luggage storage",
  },
  {
    pattern: /\b(airport[\s_-]?(shuttle|transfer))\b/i,
    label: "Airport shuttle",
  },
  {
    pattern: /\b(24[\s_-]?(h|hr|hour)[\s_-]?(front[\s_-]?desk|reception))\b/i,
    label: "24h front desk",
  },
  {
    pattern: /\b(wi[\s_-]?fi|wireless[\s_-]?internet)\b/i,
    label: "Free Wi-Fi",
  },
  {
    pattern: /\b(air[\s_-]?conditioning|a\/c)\b/i,
    label: "Air conditioning",
  },
  {
    pattern: /\b(rooftop|roof[\s_-]?terrace)\b/i,
    label: "Rooftop terrace",
  },
  {
    pattern: /\b(spa|sauna|wellness)\b/i,
    label: "Spa access",
  },
  {
    pattern: /\b(swimming[\s_-]?pool|pool)\b/i,
    label: "Pool",
  },
  {
    pattern: /\b(fitness|gym)\b/i,
    label: "Fitness room",
  },
  {
    pattern: /\b(kitchenette|kitchen)\b/i,
    label: "Kitchenette",
  },
  {
    pattern: /\b(balcony)\b/i,
    label: "Private balcony",
  },
  {
    pattern: /\b(parking)\b/i,
    label: "Parking available",
  },
  {
    pattern: /\b(pet[\s_-]?friendly|pets[\s_-]?allowed)\b/i,
    label: "Pet friendly",
  },
];

function extractBoardPerk(boardName: string | undefined): string | null {
  if (!boardName) {
    return null;
  }
  const normalized = boardName.trim().toLowerCase();
  if (!normalized || normalized === "room only") {
    return null;
  }
  if (normalized.includes("all inclusive")) {
    return "All inclusive";
  }
  if (normalized.includes("full board")) {
    return "Full board";
  }
  if (normalized.includes("half board")) {
    return "Half board";
  }
  if (normalized.includes("breakfast")) {
    return "Breakfast included";
  }
  return null;
}

/**
 * Extracts 1 to 2 concise, factual hotel perks (`<= 48` chars each) prioritized
 * for weekend travelers (cancellation, meals, conveniences, then location/rate
 * fallback so `HotelPerksSchema` is always satisfied honestly).
 */
export function extractHotelPerks(input: {
  freeCancellation?: boolean;
  boardName?: string;
  taxesIncluded?: boolean;
  amenities?: readonly string[];
  distanceKm: number;
}): HotelPerks {
  const perks: string[] = [];
  const seen = new Set<string>();

  const pushPerk = (label: string | null | undefined) => {
    if (!label || perks.length >= DEFAULT_MAX_PERKS) {
      return;
    }
    const trimmed = label.trim().slice(0, MAX_PERK_LENGTH);
    if (!trimmed) {
      return;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      perks.push(trimmed);
    }
  };

  if (input.freeCancellation === true) {
    pushPerk("Free cancellation");
  }

  pushPerk(extractBoardPerk(input.boardName));

  const normalizedAmenities = (input.amenities ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (perks.length < DEFAULT_MAX_PERKS && normalizedAmenities.length > 0) {
    for (const matcher of PRIORITY_AMENITY_MATCHERS) {
      if (perks.length >= DEFAULT_MAX_PERKS) {
        break;
      }
      if (normalizedAmenities.some((amenity) => matcher.pattern.test(amenity))) {
        pushPerk(matcher.label);
      }
    }
  }

  if (perks.length === 0) {
    if (input.distanceKm <= 1) {
      pushPerk("Central location");
    } else if (input.distanceKm <= 2.5) {
      pushPerk("Near city center");
    } else if (input.taxesIncluded === true) {
      pushPerk("Taxes included");
    } else if (input.boardName?.trim().toLowerCase() === "room only") {
      pushPerk("Room only");
    } else {
      pushPerk("Standard room");
    }
  }

  return perks.length === 2 ? [perks[0], perks[1]] : [perks[0]];
}

/**
 * Computes the standalone hotel portion of the SPEC Value Score (lower is better)
 * so the curated `value` pick aligns identically with `scoreDeal` in `scoring.ts`.
 */
export function calculateHotelValueScore(params: {
  priceTotalEur: number;
  guests: GuestCount;
  distanceKm: number;
  rating: number;
}): number {
  const perPersonHotelEur = roundEur(params.priceTotalEur / params.guests);
  const distancePenaltyEur =
    params.distanceKm > DEFAULT_SCORING_CONFIG.distanceThresholdKm
      ? roundEur(
          (params.distanceKm - DEFAULT_SCORING_CONFIG.distanceThresholdKm) *
            DEFAULT_SCORING_CONFIG.distancePenaltyPerKmEur,
        )
      : 0;
  const highRatingBonusEur =
    params.rating >= DEFAULT_SCORING_CONFIG.highRatingThreshold
      ? DEFAULT_SCORING_CONFIG.highRatingBonusEur
      : 0;

  return roundEur(perPersonHotelEur + distancePenaltyEur - highRatingBonusEur);
}

/**
 * Deterministic hotel offer ID aligned with `cached_hotels`'s 5-column unique key
 * `(city_slug, weekend_window, check_in_date, guests, tier)`.
 */
export function buildHotelOfferId(params: {
  citySlug: string;
  checkInDate: string;
  weekendWindow: WeekendWindow;
  guests: GuestCount;
  tier: HotelTier;
}): string {
  const slug = CitySlugSchema.parse(params.citySlug.trim().toLowerCase());
  const checkIn = IsoDateSchema.parse(params.checkInDate);
  const guests = GuestCountSchema.parse(params.guests);
  return `htl-${slug}-${checkIn}-${params.weekendWindow}-g${guests}-${params.tier}`;
}

function resolveHotelStars(
  rawStars: number | undefined,
  rating: number,
): number {
  if (
    rawStars !== undefined &&
    Number.isFinite(rawStars) &&
    rawStars >= 1 &&
    rawStars <= 5
  ) {
    return Math.round(rawStars);
  }
  if (rating >= 9.0) {
    return 4;
  }
  if (rating >= 8.0) {
    return 3;
  }
  return 2;
}

function isSafeHttpUrl(raw: string | undefined): raw is string {
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function buildFallbackHotelAffiliateUrl(
  context: HotelAffiliateUrlContext,
): string {
  if (isSafeHttpUrl(context.rate.sourceUrl)) {
    return context.rate.sourceUrl.trim();
  }
  const url = new URL("/searchresults.html", DEFAULT_HOTEL_FALLBACK_HOST);
  url.searchParams.set("ss", `${context.rate.name}, ${context.city.name}`);
  url.searchParams.set("checkin", context.checkInDate);
  url.searchParams.set("checkout", context.checkOutDate);
  url.searchParams.set("group_adults", String(context.guests));
  url.searchParams.set("selected_currency", "EUR");
  return url.toString();
}

function normalizePropertyNameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveTimestampIso(
  input: Date | string | undefined,
  label: string,
): string {
  if (input === undefined) {
    return new Date().toISOString();
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} must be a valid Date or ISO timestamp.`);
  }
  return date.toISOString();
}

// --- Internal Evaluated Candidate & Tier Selection ---

interface EvaluatedHotelCandidate {
  rate: CurateHotelCandidate;
  name: string;
  stars: number;
  rating: number;
  reviewCount: number;
  distanceKm: number;
  priceTotalEur: number;
  pricePerNightEur: number;
  meetsQualityFloor: boolean;
  qualityFloorViolations: readonly QualityFloorViolation[];
  hotelValueScore: number;
  upgradeQualityScore: number;
}

function calculateUpgradeQualityScore(params: {
  rating: number;
  stars: number;
  distanceKm: number;
}): number {
  const distancePenalty = Math.max(0, params.distanceKm - 1.5) * 0.6;
  return (
    Math.round(
      (params.rating * 3 + params.stars - distancePenalty + Number.EPSILON) * 100,
    ) / 100
  );
}

function compareBetterDuplicate(
  a: EvaluatedHotelCandidate,
  b: EvaluatedHotelCandidate,
): number {
  if (a.priceTotalEur !== b.priceTotalEur) {
    return a.priceTotalEur - b.priceTotalEur;
  }
  const aFree = a.rate.freeCancellation ? 1 : 0;
  const bFree = b.rate.freeCancellation ? 1 : 0;
  if (aFree !== bFree) {
    return bFree - aFree;
  }
  if (a.rating !== b.rating) {
    return b.rating - a.rating;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  return a.rate.providerHotelId.localeCompare(b.rate.providerHotelId);
}

function compareBudgetCandidates(
  a: EvaluatedHotelCandidate,
  b: EvaluatedHotelCandidate,
): number {
  if (a.priceTotalEur !== b.priceTotalEur) {
    return a.priceTotalEur - b.priceTotalEur;
  }
  if (a.meetsQualityFloor !== b.meetsQualityFloor) {
    return a.meetsQualityFloor ? -1 : 1;
  }
  if (a.rating !== b.rating) {
    return b.rating - a.rating;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  if (a.stars !== b.stars) {
    return b.stars - a.stars;
  }
  return a.rate.providerHotelId.localeCompare(b.rate.providerHotelId);
}

function compareValueCandidates(
  a: EvaluatedHotelCandidate,
  b: EvaluatedHotelCandidate,
): number {
  if (a.hotelValueScore !== b.hotelValueScore) {
    return a.hotelValueScore - b.hotelValueScore;
  }
  if (a.rating !== b.rating) {
    return b.rating - a.rating;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  if (a.priceTotalEur !== b.priceTotalEur) {
    return a.priceTotalEur - b.priceTotalEur;
  }
  return a.rate.providerHotelId.localeCompare(b.rate.providerHotelId);
}

function compareUpgradeCandidates(
  a: EvaluatedHotelCandidate,
  b: EvaluatedHotelCandidate,
): number {
  if (a.upgradeQualityScore !== b.upgradeQualityScore) {
    return b.upgradeQualityScore - a.upgradeQualityScore;
  }
  if (a.rating !== b.rating) {
    return b.rating - a.rating;
  }
  if (a.stars !== b.stars) {
    return b.stars - a.stars;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  if (a.priceTotalEur !== b.priceTotalEur) {
    return a.priceTotalEur - b.priceTotalEur;
  }
  return a.rate.providerHotelId.localeCompare(b.rate.providerHotelId);
}

function preferQualityPool(
  candidates: readonly EvaluatedHotelCandidate[],
): EvaluatedHotelCandidate[] {
  const qualityOnly = candidates.filter((item) => item.meetsQualityFloor);
  return qualityOnly.length > 0 ? qualityOnly : [...candidates];
}

function selectTieredCandidates(
  pool: readonly EvaluatedHotelCandidate[],
): Array<{ tier: HotelTier; candidate: EvaluatedHotelCandidate }> {
  if (pool.length === 0) {
    return [];
  }

  if (pool.length === 1) {
    return [{ tier: "value", candidate: pool[0] }];
  }

  if (pool.length === 2) {
    const [valuePick] = [...preferQualityPool(pool)].sort(compareValueCandidates);
    const otherPick = pool.find((item) => item !== valuePick)!;
    const otherTier: HotelTier =
      otherPick.priceTotalEur < valuePick.priceTotalEur ? "budget" : "upgrade";

    return [
      { tier: "value" as const, candidate: valuePick },
      { tier: otherTier, candidate: otherPick },
    ].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
  }

  // N >= 3: pick distinct Budget, Value, and Upgrade picks.
  const budgetPick = [...pool].sort(compareBudgetCandidates)[0];
  const afterBudget = pool.filter((item) => item !== budgetPick);

  const valueBasePool = preferQualityPool(afterBudget);
  const nonDominatedForValue = valueBasePool.filter(
    (item) =>
      item.rating > budgetPick.rating ||
      item.distanceKm < budgetPick.distanceKm ||
      item.stars > budgetPick.stars,
  );
  const valuePool =
    nonDominatedForValue.length >= 2 ? nonDominatedForValue : valueBasePool;
  let valuePick = [...valuePool].sort(compareValueCandidates)[0];

  const afterValue = afterBudget.filter((item) => item !== valuePick);
  const upgradeBasePool = preferQualityPool(afterValue);
  const atOrAboveValuePrice = upgradeBasePool.filter(
    (item) => item.priceTotalEur >= valuePick.priceTotalEur,
  );
  const upgradePool =
    atOrAboveValuePrice.length > 0 ? atOrAboveValuePrice : upgradeBasePool;
  let upgradePick = [...upgradePool].sort(compareUpgradeCandidates)[0];

  // Maintain monotonic price progression when Value also beats/matches Upgrade on rating.
  if (
    upgradePick.priceTotalEur < valuePick.priceTotalEur &&
    valuePick.rating >= upgradePick.rating
  ) {
    const temp = valuePick;
    valuePick = upgradePick;
    upgradePick = temp;
  }

  return [
    { tier: "budget", candidate: budgetPick },
    { tier: "value", candidate: valuePick },
    { tier: "upgrade", candidate: upgradePick },
  ];
}

function deduplicateEvaluatedCandidates(
  candidates: readonly EvaluatedHotelCandidate[],
): { unique: EvaluatedHotelCandidate[]; deduplicatedCount: number } {
  const byProviderId = new Map<string, EvaluatedHotelCandidate>();
  let deduplicatedCount = 0;

  for (const candidate of candidates) {
    const idKey = `${candidate.rate.provider}:${candidate.rate.providerHotelId.trim().toLowerCase()}`;
    const existing = byProviderId.get(idKey);
    if (!existing) {
      byProviderId.set(idKey, candidate);
    } else {
      deduplicatedCount += 1;
      if (compareBetterDuplicate(candidate, existing) < 0) {
        byProviderId.set(idKey, candidate);
      }
    }
  }

  const byNameAndArea = new Map<string, EvaluatedHotelCandidate>();
  for (const candidate of byProviderId.values()) {
    const nameKey = normalizePropertyNameKey(candidate.name);
    const areaKey =
      candidate.rate.latitude !== undefined &&
      candidate.rate.longitude !== undefined
        ? `${candidate.rate.latitude.toFixed(2)},${candidate.rate.longitude.toFixed(2)}`
        : `${candidate.distanceKm.toFixed(1)}`;
    const compositeKey = `${nameKey}|${areaKey}`;
    const existing = byNameAndArea.get(compositeKey);
    if (!existing) {
      byNameAndArea.set(compositeKey, candidate);
    } else {
      deduplicatedCount += 1;
      if (compareBetterDuplicate(candidate, existing) < 0) {
        byNameAndArea.set(compositeKey, candidate);
      }
    }
  }

  return {
    unique: Array.from(byNameAndArea.values()),
    deduplicatedCount,
  };
}

// --- Main Curator Entry Point ---

/**
 * Filters raw provider hotel rates through OnCrumbs' quality floor (`>= 7.5/10`
 * rating and `<= 5 km` from city center, with optional Extreme Budget fallback),
 * computes exact center distances and concise perks (`1–2` max), and selects
 * distinct `budget`, `value`, and `upgrade` picks validated against `HotelOfferSchema`.
 */
export function curateWeekendHotels(
  rawRates: readonly CurateHotelCandidate[],
  options: CurateHotelsOptions,
): CurateHotelsResult {
  const citySlug = CitySlugSchema.parse(options.city.slug.trim().toLowerCase());
  const checkInDate = IsoDateSchema.parse(options.checkInDate);
  const checkOutDate = IsoDateSchema.parse(options.checkOutDate);
  const guests = GuestCountSchema.parse(options.guests ?? 2);
  const nights = getStayNights(checkInDate, checkOutDate);

  if (nights <= 0) {
    throw new Error("checkOutDate must be after checkInDate.");
  }

  const inferredWindow = classifyWeekendWindow(checkInDate, checkOutDate);
  const weekendWindow = options.weekendWindow ?? inferredWindow;
  if (!weekendWindow) {
    throw new Error(
      `Dates ${checkInDate} -> ${checkOutDate} do not match a weekend window (fri-sun, sat-mon, or fri-mon).`,
    );
  }
  if (nights !== WEEKEND_WINDOW_NIGHTS[weekendWindow]) {
    throw new Error(
      `Weekend window ${weekendWindow} requires ${WEEKEND_WINDOW_NIGHTS[weekendWindow]} nights, got ${nights}.`,
    );
  }

  assertValidCoordinates(
    options.city.centerLat,
    options.city.centerLng,
    `City ${citySlug}`,
  );

  const minRating = options.minRating ?? QUALITY_FLOOR_MIN_RATING;
  const maxDistanceKm = options.maxDistanceKm ?? QUALITY_FLOOR_MAX_DISTANCE_KM;
  const defaultTtlHours = options.defaultTtlHours ?? DEFAULT_HOTEL_CACHE_TTL_HOURS;
  if (!Number.isFinite(defaultTtlHours) || defaultTtlHours <= 0) {
    throw new Error("defaultTtlHours must be a finite positive number.");
  }

  const foundAtIso = resolveTimestampIso(options.foundAt, "foundAt");
  const expiresAtIso = new Date(
    Date.parse(foundAtIso) + defaultTtlHours * 3_600_000,
  ).toISOString();

  const stats: CurateHotelsStats = {
    inputCount: rawRates.length,
    deduplicatedCount: 0,
    qualityEligibleCount: 0,
    extremeBudgetEligibleCount: 0,
    selectedCount: 0,
    rejected: {
      invalidPriceOrName: 0,
      missingCoordinates: 0,
      missingRating: 0,
      belowQualityFloor: 0,
      invalidOffer: 0,
    },
  };

  const evaluated: EvaluatedHotelCandidate[] = [];

  for (const rate of rawRates) {
    const name = rate.name.trim();
    const priceTotalEur = roundEur(rate.priceTotalEur);
    if (!name || !Number.isFinite(priceTotalEur) || priceTotalEur <= 0) {
      stats.rejected.invalidPriceOrName += 1;
      continue;
    }

    let distanceKm: number;
    if (
      rate.latitude !== undefined &&
      rate.longitude !== undefined &&
      Number.isFinite(rate.latitude) &&
      Number.isFinite(rate.longitude)
    ) {
      if (
        rate.latitude < -90 ||
        rate.latitude > 90 ||
        rate.longitude < -180 ||
        rate.longitude > 180
      ) {
        stats.rejected.missingCoordinates += 1;
        continue;
      }
      distanceKm = calculateDistanceKm(
        { lat: options.city.centerLat, lng: options.city.centerLng },
        { lat: rate.latitude, lng: rate.longitude },
      );
    } else if (
      rate.distanceKm !== undefined &&
      Number.isFinite(rate.distanceKm) &&
      rate.distanceKm >= 0
    ) {
      distanceKm = roundDistanceKm(rate.distanceKm);
    } else {
      stats.rejected.missingCoordinates += 1;
      continue;
    }

    if (
      rate.rating === undefined ||
      !Number.isFinite(rate.rating) ||
      rate.rating < 0 ||
      rate.rating > 10
    ) {
      stats.rejected.missingRating += 1;
      continue;
    }

    const rating = Math.round(rate.rating * 10) / 10;
    const stars = resolveHotelStars(rate.stars, rating);
    const reviewCount =
      rate.reviewCount !== undefined &&
      Number.isInteger(rate.reviewCount) &&
      rate.reviewCount >= 0
        ? rate.reviewCount
        : 0;
    const pricePerNightEur = roundEur(priceTotalEur / nights);

    const floor = evaluateHotelQualityFloor(
      { rating, distanceKm },
      { minRating, maxDistanceKm },
    );

    evaluated.push({
      rate,
      name,
      stars,
      rating,
      reviewCount,
      distanceKm,
      priceTotalEur,
      pricePerNightEur,
      meetsQualityFloor: floor.meetsQualityFloor,
      qualityFloorViolations: floor.violations,
      hotelValueScore: calculateHotelValueScore({
        priceTotalEur,
        guests,
        distanceKm,
        rating,
      }),
      upgradeQualityScore: calculateUpgradeQualityScore({
        rating,
        stars,
        distanceKm,
      }),
    });
  }

  const { unique, deduplicatedCount } = deduplicateEvaluatedCandidates(evaluated);
  stats.deduplicatedCount = deduplicatedCount;

  const qualityCandidates = unique.filter((item) => item.meetsQualityFloor);
  const extremeBudgetCandidates = unique.filter(
    (item) =>
      options.extremeBudgetMaxDistanceKm === undefined ||
      item.distanceKm <= options.extremeBudgetMaxDistanceKm,
  );

  stats.qualityEligibleCount = qualityCandidates.length;
  stats.extremeBudgetEligibleCount = extremeBudgetCandidates.length;

  let activePool: EvaluatedHotelCandidate[];
  let usedExtremeBudgetFallback = false;

  if (options.extremeBudget) {
    activePool = extremeBudgetCandidates;
    usedExtremeBudgetFallback =
      qualityCandidates.length === 0 && extremeBudgetCandidates.length > 0;
    stats.rejected.belowQualityFloor =
      unique.length - extremeBudgetCandidates.length;
  } else if (qualityCandidates.length > 0) {
    activePool = qualityCandidates;
    stats.rejected.belowQualityFloor =
      unique.length - qualityCandidates.length;
  } else if (
    options.allowExtremeBudgetFallback &&
    extremeBudgetCandidates.length > 0
  ) {
    activePool = extremeBudgetCandidates;
    usedExtremeBudgetFallback = true;
    stats.rejected.belowQualityFloor =
      unique.length - extremeBudgetCandidates.length;
  } else {
    activePool = [];
    stats.rejected.belowQualityFloor = unique.length;
  }

  const picked = selectTieredCandidates(activePool);
  const hotels: CuratedWeekendHotel[] = [];

  for (const { tier, candidate } of picked) {
    const offerId = buildHotelOfferId({
      citySlug,
      checkInDate,
      weekendWindow,
      guests,
      tier,
    });
    const affiliateContext: HotelAffiliateUrlContext = {
      rate: candidate.rate,
      city: options.city,
      checkInDate,
      checkOutDate,
      guests,
      tier,
      offerId,
    };
    const affiliateUrl = options.buildAffiliateUrl
      ? options.buildAffiliateUrl(affiliateContext)
      : buildFallbackHotelAffiliateUrl(affiliateContext);

    const perks = extractHotelPerks({
      freeCancellation: candidate.rate.freeCancellation,
      boardName: candidate.rate.boardName,
      taxesIncluded: candidate.rate.taxesIncluded,
      amenities: candidate.rate.amenities,
      distanceKm: candidate.distanceKm,
    });

    const offerCandidate = {
      id: offerId,
      citySlug,
      name: candidate.name,
      stars: candidate.stars,
      rating: candidate.rating,
      reviewCount: candidate.reviewCount,
      distanceKm: candidate.distanceKm,
      perks,
      priceTotalEur: candidate.priceTotalEur,
      pricePerNightEur: candidate.pricePerNightEur,
      affiliateUrl,
      partnerName: candidate.rate.partnerName.trim() || "Booking.com",
      tier,
    };

    const parsedOffer = HotelOfferSchema.safeParse(offerCandidate);
    if (!parsedOffer.success) {
      stats.rejected.invalidOffer += 1;
      continue;
    }

    hotels.push({
      offer: parsedOffer.data,
      provider: candidate.rate.provider,
      providerHotelId: candidate.rate.providerHotelId,
      weekendWindow,
      checkInDate,
      checkOutDate,
      nights,
      guests,
      meetsQualityFloor: candidate.meetsQualityFloor,
      qualityFloorViolations: candidate.qualityFloorViolations,
      hotelValueScore: candidate.hotelValueScore,
      foundAt: foundAtIso,
      expiresAt: expiresAtIso,
      ...(candidate.rate.sourceUrl ? { sourceUrl: candidate.rate.sourceUrl } : {}),
    });
  }

  hotels.sort((a, b) => TIER_ORDER[a.offer.tier] - TIER_ORDER[b.offer.tier]);
  stats.selectedCount = hotels.length;

  const offers = hotels.map((item) => item.offer);
  const selectedOffer =
    offers.find((offer) => offer.tier === "value") ?? offers[0] ?? null;

  return {
    citySlug,
    weekendWindow,
    checkInDate,
    checkOutDate,
    nights,
    guests,
    hotels,
    offers,
    selectedOffer,
    usedExtremeBudgetFallback:
      usedExtremeBudgetFallback ||
      hotels.some((hotel) => !hotel.meetsQualityFloor),
    qualityPoolCount: qualityCandidates.length,
    stats,
  };
}

/**
 * Converts a curated weekend hotel into a Drizzle `cached_hotels` insert row
 * ready for upsert in Phase 34's hotel sync worker.
 */
export function toCachedHotelRow(
  hotel: CuratedWeekendHotel,
): NewCachedHotelRow {
  return {
    id: hotel.offer.id,
    citySlug: hotel.offer.citySlug,
    weekendWindow: hotel.weekendWindow,
    checkInDate: hotel.checkInDate,
    checkOutDate: hotel.checkOutDate,
    guests: hotel.guests,
    tier: hotel.offer.tier,
    name: hotel.offer.name,
    stars: hotel.offer.stars,
    rating: hotel.offer.rating,
    reviewCount: hotel.offer.reviewCount,
    distanceKm: hotel.offer.distanceKm,
    perks: hotel.offer.perks,
    priceTotalEur: hotel.offer.priceTotalEur,
    pricePerNightEur: hotel.offer.pricePerNightEur,
    affiliateUrl: hotel.offer.affiliateUrl,
    partnerName: hotel.offer.partnerName,
    meetsQualityFloor: hotel.meetsQualityFloor,
    foundAt: new Date(hotel.foundAt),
    expiresAt: new Date(hotel.expiresAt),
  };
}

export { HOTEL_TIERS };
