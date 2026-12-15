import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  type FlightOffer,
  type GuestCount,
  type HotelOffer,
  type WeekendDeal,
} from "@/types/deal";

export type QualityFloorViolation =
  | "rating_below_floor"
  | "distance_above_floor";

export interface ScoringConfig {
  /** Bonus subtracted from score when flight has 0 stops (SPEC default: 0; direct flights avoid layoverPenaltyEur). */
  directFlightBonusEur: number;
  /** Penalty added when flight has >= 1 stop (SPEC default: +45). */
  layoverPenaltyEur: number;
  /** Distance from city center in km before distance penalty applies (SPEC default: 3 km). */
  distanceThresholdKm: number;
  /** Penalty per km beyond distanceThresholdKm (SPEC default: 8 EUR/km). */
  distancePenaltyPerKmEur: number;
  /** Hotel rating threshold earning the quality bonus (SPEC default: 8.5/10). */
  highRatingThreshold: number;
  /** Bonus subtracted when hotel rating >= highRatingThreshold (SPEC default: 10). */
  highRatingBonusEur: number;
  /** Minimum rating for the default quality floor (SPEC default: 7.5/10). */
  minQualityRating: number;
  /** Maximum center distance in km for the default quality floor (SPEC default: 5 km). */
  maxQualityDistanceKm: number;
}

export const DEFAULT_SCORING_CONFIG: Readonly<ScoringConfig> = {
  directFlightBonusEur: 0,
  layoverPenaltyEur: 45,
  distanceThresholdKm: 3,
  distancePenaltyPerKmEur: 8,
  highRatingThreshold: 8.5,
  highRatingBonusEur: 10,
  minQualityRating: QUALITY_FLOOR_MIN_RATING,
  maxQualityDistanceKm: QUALITY_FLOOR_MAX_DISTANCE_KM,
};

export interface DealTotals {
  flightEur: number;
  perPersonHotelEur: number;
  totalPerPersonEur: number;
  totalGroupEur: number;
}

export interface QualityFloorOptions {
  extremeBudget?: boolean;
  minRating?: number;
  maxDistanceKm?: number;
}

export interface QualityFloorEvaluation {
  /** Whether the hotel satisfies the strict quality floor (rating >= 7.5 and distance <= 5 km). */
  meetsQualityFloor: boolean;
  /** Whether the hotel passes the active filter (strict floor, or relaxed under extremeBudget). */
  passesFilter: boolean;
  /** Specific floor criteria failed, empty when meetsQualityFloor is true. */
  violations: QualityFloorViolation[];
}

export interface ScoreDealInput {
  flight: Pick<FlightOffer, "priceEur" | "stops">;
  hotel: Pick<HotelOffer, "priceTotalEur" | "rating" | "distanceKm">;
  guests: GuestCount;
}

export interface DealScoreResult extends DealTotals {
  directFlightBonusEur: number;
  layoverPenaltyEur: number;
  distancePenaltyEur: number;
  highRatingBonusEur: number;
  valueScore: number;
  meetsQualityFloor: boolean;
  qualityFloorViolations: QualityFloorViolation[];
}

export interface RoccosPickCandidate {
  id: string;
  valueScore: number;
  totalPerPersonEur: number;
  isTrap: boolean;
  flight: Pick<FlightOffer, "stops">;
  selectedHotel: Pick<HotelOffer, "rating" | "distanceKm">;
}

/**
 * Rounds currency and score values deterministically to 2 decimal places.
 */
export function roundEur(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number.`);
  }
}

function assertFinitePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite positive number.`);
  }
}

function assertGuestCount(guests: number): asserts guests is GuestCount {
  if (guests !== 1 && guests !== 2) {
    throw new Error(`guests must be 1 or 2 (received ${String(guests)}).`);
  }
}

function resolveConfig(overrides?: Partial<ScoringConfig>): ScoringConfig {
  if (!overrides) {
    return DEFAULT_SCORING_CONFIG;
  }
  return {
    ...DEFAULT_SCORING_CONFIG,
    ...overrides,
  };
}

/**
 * Calculates per-person and total group weekend trip costs for 1 solo traveler
 * or 2 travelers splitting one hotel room 50/50.
 */
export function calculateDealTotals(params: {
  flightPriceEur: number;
  hotelTotalEur: number;
  guests: GuestCount;
}): DealTotals {
  assertFiniteNonNegative(params.flightPriceEur, "flightPriceEur");
  assertFinitePositive(params.hotelTotalEur, "hotelTotalEur");
  assertGuestCount(params.guests);

  const flightEur = roundEur(params.flightPriceEur);
  const perPersonHotelEur = roundEur(params.hotelTotalEur / params.guests);
  const totalPerPersonEur = roundEur(flightEur + perPersonHotelEur);
  const totalGroupEur = roundEur(
    flightEur * params.guests + params.hotelTotalEur,
  );

  return {
    flightEur,
    perPersonHotelEur,
    totalPerPersonEur,
    totalGroupEur,
  };
}

/**
 * Evaluates a hotel against OnCrumbs' default quality floor (>= 7.5/10 rating
 * and <= 5 km from city center), with optional Extreme Budget opt-in bypass.
 */
export function evaluateHotelQualityFloor(
  hotel: Pick<HotelOffer, "rating" | "distanceKm">,
  options?: QualityFloorOptions,
): QualityFloorEvaluation {
  if (!Number.isFinite(hotel.rating) || hotel.rating < 0 || hotel.rating > 10) {
    throw new Error("hotel.rating must be a finite number between 0 and 10.");
  }
  assertFiniteNonNegative(hotel.distanceKm, "hotel.distanceKm");

  const minRating = options?.minRating ?? QUALITY_FLOOR_MIN_RATING;
  const maxDistanceKm = options?.maxDistanceKm ?? QUALITY_FLOOR_MAX_DISTANCE_KM;

  const violations: QualityFloorViolation[] = [];
  if (hotel.rating < minRating) {
    violations.push("rating_below_floor");
  }
  if (hotel.distanceKm > maxDistanceKm) {
    violations.push("distance_above_floor");
  }

  const meetsQualityFloor = violations.length === 0;
  if (options?.extremeBudget) {
    const passesExplicitDistance =
      options.maxDistanceKm === undefined ||
      hotel.distanceKm <= options.maxDistanceKm;
    return {
      meetsQualityFloor,
      passesFilter: passesExplicitDistance,
      violations,
    };
  }

  return {
    meetsQualityFloor,
    passesFilter: meetsQualityFloor,
    violations,
  };
}

export function meetsQualityFloor(
  hotel: Pick<HotelOffer, "rating" | "distanceKm">,
  options?: Omit<QualityFloorOptions, "extremeBudget">,
): boolean {
  return evaluateHotelQualityFloor(hotel, options).meetsQualityFloor;
}

/**
 * Filters a list of hotels according to quality floor rules (auto-excluding
 * hotels < 7.5/10 or > 5 km unless `extremeBudget: true`).
 */
export function filterHotelsByQualityFloor<
  T extends Pick<HotelOffer, "rating" | "distanceKm">,
>(hotels: readonly T[], options?: QualityFloorOptions): T[] {
  return hotels.filter(
    (hotel) => evaluateHotelQualityFloor(hotel, options).passesFilter,
  );
}

/**
 * Computes the SPEC Value Score for a flight + hotel combination (lower is better):
 * `Score = TotalPerPersonEur - directBonus + (stops > 0 ? 45 : 0) + (distanceKm > 3 ? (distanceKm - 3) * 8 : 0) - (rating >= 8.5 ? 10 : 0)`.
 */
export function scoreDeal(
  input: ScoreDealInput,
  configOverrides?: Partial<ScoringConfig>,
): DealScoreResult {
  if (!Number.isInteger(input.flight.stops) || input.flight.stops < 0) {
    throw new Error("flight.stops must be a non-negative integer.");
  }

  const config = resolveConfig(configOverrides);
  const totals = calculateDealTotals({
    flightPriceEur: input.flight.priceEur,
    hotelTotalEur: input.hotel.priceTotalEur,
    guests: input.guests,
  });

  const quality = evaluateHotelQualityFloor(input.hotel, {
    minRating: config.minQualityRating,
    maxDistanceKm: config.maxQualityDistanceKm,
  });

  const directFlightBonusEur =
    input.flight.stops === 0 ? roundEur(config.directFlightBonusEur) : 0;
  const layoverPenaltyEur =
    input.flight.stops > 0 ? roundEur(config.layoverPenaltyEur) : 0;
  const distancePenaltyEur =
    input.hotel.distanceKm > config.distanceThresholdKm
      ? roundEur(
          (input.hotel.distanceKm - config.distanceThresholdKm) *
            config.distancePenaltyPerKmEur,
        )
      : 0;
  const highRatingBonusEur =
    input.hotel.rating >= config.highRatingThreshold
      ? roundEur(config.highRatingBonusEur)
      : 0;

  const valueScore = roundEur(
    totals.totalPerPersonEur -
      directFlightBonusEur +
      layoverPenaltyEur +
      distancePenaltyEur -
      highRatingBonusEur,
  );

  return {
    ...totals,
    directFlightBonusEur,
    layoverPenaltyEur,
    distancePenaltyEur,
    highRatingBonusEur,
    valueScore,
    meetsQualityFloor: quality.meetsQualityFloor,
    qualityFloorViolations: quality.violations,
  };
}

/**
 * Convenience wrapper returning just the numeric SPEC Value Score.
 */
export function calculateValueScore(
  input: ScoreDealInput,
  configOverrides?: Partial<ScoringConfig>,
): number {
  return scoreDeal(input, configOverrides).valueScore;
}

/**
 * Deterministic comparator for ranking deals by Rocco's Value (lowest score wins).
 */
export function compareDealsByValue(
  a: RoccosPickCandidate,
  b: RoccosPickCandidate,
): number {
  return (
    a.valueScore - b.valueScore ||
    a.flight.stops - b.flight.stops ||
    a.totalPerPersonEur - b.totalPerPersonEur ||
    b.selectedHotel.rating - a.selectedHotel.rating ||
    a.selectedHotel.distanceKm - b.selectedHotel.distanceKm ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Selects the single `Rocco's Pick` deal ID from a set of candidate deals.
 * Auto-excludes hotel-trap deals and deals whose selected hotel fails the
 * default quality floor (`>= 7.5/10` and `<= 5 km`). Returns `null` if none qualify.
 */
export function selectRoccosPickId(
  deals: readonly RoccosPickCandidate[],
  configOverrides?: Partial<ScoringConfig>,
): string | null {
  const config = resolveConfig(configOverrides);
  const eligible = deals.filter(
    (deal) =>
      !deal.isTrap &&
      meetsQualityFloor(deal.selectedHotel, {
        minRating: config.minQualityRating,
        maxDistanceKm: config.maxQualityDistanceKm,
      }),
  );

  if (eligible.length === 0) {
    return null;
  }

  const ranked = [...eligible].sort(compareDealsByValue);
  return ranked[0]?.id ?? null;
}

/**
 * Purely returns a new array of deals with `isRoccosPick` set strictly on the
 * winning eligible deal (and `false` on every other deal).
 */
export function applyRoccosPick<
  T extends RoccosPickCandidate & { isRoccosPick: boolean },
>(deals: readonly T[], configOverrides?: Partial<ScoringConfig>): T[] {
  const winnerId = selectRoccosPickId(deals, configOverrides);
  return deals.map((deal) => ({
    ...deal,
    isRoccosPick: winnerId !== null && deal.id === winnerId,
  }));
}

/**
 * Applies `isRoccosPick` independently per `(originIata, guests)` slice,
 * useful for batch matrix builders covering multiple departure hubs.
 */
export function applyRoccosPickByOrigin<
  T extends Pick<
    WeekendDeal,
    | "id"
    | "originIata"
    | "guests"
    | "valueScore"
    | "totalPerPersonEur"
    | "isTrap"
    | "isRoccosPick"
    | "flight"
    | "selectedHotel"
  >,
>(deals: readonly T[], configOverrides?: Partial<ScoringConfig>): T[] {
  const groups = new Map<string, T[]>();
  for (const deal of deals) {
    const key = `${deal.originIata}:${deal.guests}`;
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(deal);
    } else {
      groups.set(key, [deal]);
    }
  }

  const winnerIds = new Set<string>();
  for (const bucket of groups.values()) {
    const winnerId = selectRoccosPickId(bucket, configOverrides);
    if (winnerId !== null) {
      winnerIds.add(winnerId);
    }
  }

  return deals.map((deal) => ({
    ...deal,
    isRoccosPick: winnerIds.has(deal.id),
  }));
}
