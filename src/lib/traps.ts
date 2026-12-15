import { formatEur } from "@/components/deals/deal-format";
import { WEEKEND_WINDOW_META } from "@/components/search/weekends";
import {
  getStayNights,
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  TRAP_MAX_FLIGHT_EUR,
  TRAP_MIN_HOTEL_NIGHT_EUR,
  TrapAlertSchema,
  WEEKEND_WINDOW_NIGHTS,
  type CityDestination,
  type HotelOffer,
  type TrapAlert,
  type WeekendDeal,
  type WeekendWindow,
} from "@/types/deal";
import {
  calculateDealTotals,
  meetsQualityFloor,
  roundEur,
} from "./scoring";

export interface TrapDetectionConfig {
  /** Maximum round-trip flight price (EUR) to qualify as a cheap-flight lure (SPEC default: €40). */
  maxFlightPriceEur: number;
  /** Minimum median quality hotel nightly rate (EUR) to qualify as a hotel trap (SPEC default: €160/night). */
  minMedianHotelNightEur: number;
  /** Minimum hotel rating included in the quality hotel median (SPEC default: 7.5/10). */
  minQualityRating: number;
  /** Maximum hotel center distance in km included in the quality hotel median (SPEC default: 5 km). */
  maxQualityDistanceKm: number;
}

export const DEFAULT_TRAP_CONFIG: Readonly<TrapDetectionConfig> = {
  maxFlightPriceEur: TRAP_MAX_FLIGHT_EUR,
  minMedianHotelNightEur: TRAP_MIN_HOTEL_NIGHT_EUR,
  minQualityRating: QUALITY_FLOOR_MIN_RATING,
  maxQualityDistanceKm: QUALITY_FLOOR_MAX_DISTANCE_KM,
};

export interface TrapDetectionInput {
  originIata: string;
  destCity: CityDestination;
  weekendWindow: WeekendWindow;
  departDate: string;
  returnDate: string;
  flightPriceEur: number;
  hotels: readonly Pick<
    HotelOffer,
    "pricePerNightEur" | "rating" | "distanceKm"
  >[];
  cachedAt?: string;
}

export interface TrapDetectionResult {
  isTrap: boolean;
  medianHotelNightEur: number | null;
  qualityHotelCount: number;
  severityRatio: number | null;
  totalSoloWeekendEur: number | null;
  trapReason?: string;
  trapAlert?: TrapAlert;
}

export interface RoccoTrapFeedItem {
  alert: TrapAlert;
  originLabel: string;
  alternativeDeal: WeekendDeal | null;
  hook: string;
}

export interface RoccoValueFeedItem {
  deal: WeekendDeal;
  originLabel: string;
  hook: string;
}

export interface RoccoContentFeed {
  topTrapAlerts: RoccoTrapFeedItem[];
  topValueDeals: RoccoValueFeedItem[];
}

export interface BuildRoccoContentFeedOptions {
  deals: readonly WeekendDeal[];
  trapAlerts: readonly TrapAlert[];
  /** Optional map of IATA code (e.g. "MIL") to display city name (e.g. "Milan"). */
  originLabels?: Readonly<Record<string, string>>;
  maxTopTraps?: number;
  maxTopDeals?: number;
}

/**
 * Computes the statistical median of a numeric array without mutating it.
 * Returns `null` for empty inputs.
 */
export function calculateMedian(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new Error("All values passed to calculateMedian must be finite numbers.");
    }
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return roundEur(sorted[mid]!);
  }

  return roundEur((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Computes the median nightly EUR price across hotels meeting OnCrumbs'
 * quality floor (`>= 7.5/10` and `<= 5 km`). Returns `null` if none qualify.
 */
export function calculateMedianQualityHotelNightEur(
  hotels: readonly Pick<
    HotelOffer,
    "pricePerNightEur" | "rating" | "distanceKm"
  >[],
  configOverrides?: Partial<TrapDetectionConfig>,
): { medianEur: number | null; qualityHotelCount: number } {
  const minRating =
    configOverrides?.minQualityRating ?? DEFAULT_TRAP_CONFIG.minQualityRating;
  const maxDistanceKm =
    configOverrides?.maxQualityDistanceKm ??
    DEFAULT_TRAP_CONFIG.maxQualityDistanceKm;

  const qualityNightlyRates: number[] = [];
  for (const hotel of hotels) {
    if (
      !Number.isFinite(hotel.pricePerNightEur) ||
      hotel.pricePerNightEur <= 0
    ) {
      throw new Error(
        "hotel.pricePerNightEur must be a finite positive number.",
      );
    }

    if (
      meetsQualityFloor(hotel, {
        minRating,
        maxDistanceKm,
      })
    ) {
      qualityNightlyRates.push(hotel.pricePerNightEur);
    }
  }

  return {
    medianEur: calculateMedian(qualityNightlyRates),
    qualityHotelCount: qualityNightlyRates.length,
  };
}

/**
 * Computes the flight-to-hotel trap severity ratio (`medianHotelNightEur / max(flightPriceEur, 1)`).
 * Floors the denominator at €1 so €0 promo fares remain finite and DB-safe.
 */
export function calculateTrapSeverityRatio(
  flightPriceEur: number,
  medianHotelNightEur: number,
): number {
  if (!Number.isFinite(flightPriceEur) || flightPriceEur < 0) {
    throw new Error("flightPriceEur must be a finite non-negative number.");
  }
  if (!Number.isFinite(medianHotelNightEur) || medianHotelNightEur <= 0) {
    throw new Error("medianHotelNightEur must be a finite positive number.");
  }

  const denominator = Math.max(flightPriceEur, 1);
  return roundEur(medianHotelNightEur / denominator);
}

/**
 * Builds deterministic `trap_alerts` primary key IDs matching mock fixtures
 * (e.g. `trap-mil-lon-2027-01-15-fri-sun`).
 */
export function buildTrapAlertId(params: {
  originIata: string;
  destIata: string;
  departDate: string;
  weekendWindow: WeekendWindow;
}): string {
  const origin = params.originIata.trim().toLowerCase();
  const dest = params.destIata.trim().toLowerCase();
  return `trap-${origin}-${dest}-${params.departDate}-${params.weekendWindow}`;
}

/**
 * Formats the TrapAlert headline shown in TrapAlertBanner and stored in `trap_alerts`.
 */
export function formatTrapHeadline(params: {
  cityName: string;
  flightPriceEur: number;
  medianHotelNightEur: number;
  totalSoloWeekendEur: number;
}): string {
  return `Skipped: ${params.cityName}. ${formatEur(params.flightPriceEur)} flight, ${formatEur(params.medianHotelNightEur)}/night hotel = ${formatEur(params.totalSoloWeekendEur)} solo total.`;
}

/**
 * Formats the concise Rocco trap reason attached to trapped WeekendDeals.
 */
export function formatTrapReason(params: {
  cityName: string;
  flightPriceEur: number;
  medianHotelNightEur: number;
}): string {
  return `${formatEur(params.flightPriceEur)} flight, ${formatEur(params.medianHotelNightEur)}/night hotel. Nice try, ${params.cityName}.`;
}

/**
 * Evaluates a weekend route for a cheap-flight / brutal-hotel trap:
 * `flightPriceEur <= €40` AND median quality hotel (`>= 7.5/10`, `<= 5 km`) `>= €160/night`.
 */
export function detectTrap(
  input: TrapDetectionInput,
  configOverrides?: Partial<TrapDetectionConfig>,
): TrapDetectionResult {
  if (!Number.isFinite(input.flightPriceEur) || input.flightPriceEur < 0) {
    throw new Error("flightPriceEur must be a finite non-negative number.");
  }

  const config: TrapDetectionConfig = configOverrides
    ? { ...DEFAULT_TRAP_CONFIG, ...configOverrides }
    : DEFAULT_TRAP_CONFIG;

  const nights = getStayNights(input.departDate, input.returnDate);
  const expectedNights = WEEKEND_WINDOW_NIGHTS[input.weekendWindow];
  if (nights !== expectedNights) {
    throw new Error(
      `Weekend window ${input.weekendWindow} requires ${expectedNights} nights (received ${nights}).`,
    );
  }

  const { medianEur, qualityHotelCount } = calculateMedianQualityHotelNightEur(
    input.hotels,
    config,
  );

  if (medianEur === null) {
    return {
      isTrap: false,
      medianHotelNightEur: null,
      qualityHotelCount: 0,
      severityRatio: null,
      totalSoloWeekendEur: null,
    };
  }

  const flightEur = roundEur(input.flightPriceEur);
  const severityRatio = calculateTrapSeverityRatio(flightEur, medianEur);
  const totalSoloWeekendEur = roundEur(flightEur + medianEur * nights);

  const isTrap =
    flightEur <= config.maxFlightPriceEur &&
    medianEur >= config.minMedianHotelNightEur;

  if (!isTrap) {
    return {
      isTrap: false,
      medianHotelNightEur: medianEur,
      qualityHotelCount,
      severityRatio,
      totalSoloWeekendEur,
    };
  }

  const originIata = input.originIata.trim().toUpperCase();
  const headline = formatTrapHeadline({
    cityName: input.destCity.name,
    flightPriceEur: flightEur,
    medianHotelNightEur: medianEur,
    totalSoloWeekendEur,
  });
  const trapReason = formatTrapReason({
    cityName: input.destCity.name,
    flightPriceEur: flightEur,
    medianHotelNightEur: medianEur,
  });

  const trapAlert = TrapAlertSchema.parse({
    id: buildTrapAlertId({
      originIata,
      destIata: input.destCity.iata,
      departDate: input.departDate,
      weekendWindow: input.weekendWindow,
    }),
    originIata,
    destCity: input.destCity,
    weekendWindow: input.weekendWindow,
    departDate: input.departDate,
    returnDate: input.returnDate,
    flightPriceEur: flightEur,
    medianHotelNightEur: medianEur,
    totalSoloWeekendEur,
    severityRatio,
    headline,
    cachedAt: input.cachedAt ?? new Date().toISOString(),
  });

  return {
    isTrap: true,
    medianHotelNightEur: medianEur,
    qualityHotelCount,
    severityRatio,
    totalSoloWeekendEur,
    trapReason,
    trapAlert,
  };
}

/**
 * Deterministic comparator ranking the most brutal hotel traps first.
 */
export function compareTrapAlertsBySeverity(
  a: TrapAlert,
  b: TrapAlert,
): number {
  return (
    b.severityRatio - a.severityRatio ||
    b.totalSoloWeekendEur - a.totalSoloWeekendEur ||
    a.id.localeCompare(b.id)
  );
}

function resolveOriginLabel(
  originIata: string,
  originLabels?: Readonly<Record<string, string>>,
): string {
  const code = originIata.trim().toUpperCase();
  return originLabels?.[code] ?? code;
}

/**
 * Formats a concise TikTok / IG carousel trap hook for the Rocco Content Feed.
 */
export function formatRoccoTrapHook(params: {
  originLabel: string;
  alert: TrapAlert;
  alternativeDeal: WeekendDeal | null;
}): string {
  const { originLabel, alert, alternativeDeal } = params;
  const base = `${originLabel} to ${alert.destCity.name}: ${formatEur(alert.flightPriceEur)} flight, ${formatEur(alert.medianHotelNightEur)}/night hotel`;

  if (alternativeDeal) {
    return `${base} (${formatEur(alert.totalSoloWeekendEur)} solo). ${alternativeDeal.destCity.name} costs ${formatEur(alternativeDeal.totalPerPersonEur)} total with a ${alternativeDeal.selectedHotel.stars}★ hotel.`;
  }

  return `${base}. Real solo weekend total: ${formatEur(alert.totalSoloWeekendEur)}.`;
}

/**
 * Formats a concise cheapest-weekend hook for the Rocco Content Feed.
 */
export function formatRoccoValueHook(params: {
  originLabel: string;
  deal: WeekendDeal;
}): string {
  const { originLabel, deal } = params;
  const totals = calculateDealTotals({
    flightPriceEur: deal.flight.priceEur,
    hotelTotalEur: deal.selectedHotel.priceTotalEur,
    guests: deal.guests,
  });
  const windowLabel = WEEKEND_WINDOW_META[deal.weekendWindow].shortLabel;

  return `${originLabel} to ${deal.destCity.name} (${windowLabel}): ${formatEur(totals.flightEur)} flight + ${deal.selectedHotel.stars}★ hotel ${formatEur(totals.perPersonHotelEur)} = ${formatEur(totals.totalPerPersonEur)} per person.`;
}

function selectBestAlternativeForTrap(
  alert: TrapAlert,
  eligibleDeals: readonly WeekendDeal[],
): WeekendDeal | null {
  const sameOrigin = eligibleDeals.filter(
    (deal) =>
      deal.originIata.toUpperCase() === alert.originIata.toUpperCase() &&
      deal.destCity.slug !== alert.destCity.slug,
  );
  if (sameOrigin.length === 0) {
    return null;
  }

  const sameWindow = sameOrigin.filter(
    (deal) =>
      deal.weekendWindow === alert.weekendWindow &&
      deal.departDate === alert.departDate,
  );
  const pool = sameWindow.length > 0 ? sameWindow : sameOrigin;

  const sorted = [...pool].sort(
    (a, b) =>
      a.totalPerPersonEur - b.totalPerPersonEur ||
      a.valueScore - b.valueScore ||
      b.selectedHotel.rating - a.selectedHotel.rating ||
      a.id.localeCompare(b.id),
  );
  return sorted[0] ?? null;
}

/**
 * Builds the weekly Rocco Content Feed ranking the worst hotel traps alongside
 * the cheapest non-trap weekend deals and ready-made social hooks.
 */
export function buildRoccoContentFeed(
  options: BuildRoccoContentFeedOptions,
): RoccoContentFeed {
  const maxTopTraps = options.maxTopTraps ?? 5;
  const maxTopDeals = options.maxTopDeals ?? 5;

  const eligibleDeals = options.deals.filter(
    (deal) => !deal.isTrap && meetsQualityFloor(deal.selectedHotel),
  );

  const rankedDeals = [...eligibleDeals]
    .sort(
      (a, b) =>
        a.totalPerPersonEur - b.totalPerPersonEur ||
        a.valueScore - b.valueScore ||
        b.selectedHotel.rating - a.selectedHotel.rating ||
        a.id.localeCompare(b.id),
    )
    .slice(0, Math.max(0, maxTopDeals));

  const topValueDeals: RoccoValueFeedItem[] = rankedDeals.map((deal) => {
    const originLabel = resolveOriginLabel(deal.originIata, options.originLabels);
    return {
      deal,
      originLabel,
      hook: formatRoccoValueHook({ originLabel, deal }),
    };
  });

  const rankedTraps = [...options.trapAlerts]
    .sort(compareTrapAlertsBySeverity)
    .slice(0, Math.max(0, maxTopTraps));

  const topTrapAlerts: RoccoTrapFeedItem[] = rankedTraps.map((alert) => {
    const originLabel = resolveOriginLabel(
      alert.originIata,
      options.originLabels,
    );
    const alternativeDeal = selectBestAlternativeForTrap(alert, eligibleDeals);
    return {
      alert,
      originLabel,
      alternativeDeal,
      hook: formatRoccoTrapHook({ originLabel, alert, alternativeDeal }),
    };
  });

  return {
    topTrapAlerts,
    topValueDeals,
  };
}
