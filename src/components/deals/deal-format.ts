import {
  calculatePerPersonHotelEur,
  recalculateDealForGuests,
} from "@/components/search/hotel-split";
import {
  formatWeekendDateRange,
  WEEKEND_WINDOW_META,
} from "@/components/search/weekends";
import type { GuestCount, WeekendDeal } from "@/types/deal";

function addThousandsCommas(integerPart: string): string {
  return integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Deterministic, locale-independent EUR formatter so SSR and CSR never drift.
 * Renders whole euros without decimals (€38, €142) and fractional splits with 2 decimals (€104.50).
 */
export function formatEur(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded);
  const sign = isNegative ? "-" : "";

  if (Number.isInteger(abs)) {
    return `${sign}€${addThousandsCommas(String(abs))}`;
  }

  const [whole, cents] = abs.toFixed(2).split(".");
  return `${sign}€${addThousandsCommas(whole)}.${cents}`;
}

export function formatFlightStops(stops: number): string {
  if (stops <= 0) return "Direct";
  if (stops === 1) return "1 stop";
  return `${stops} stops`;
}

export function formatDistanceKm(distanceKm: number): string {
  const rounded = Math.round(distanceKm * 10) / 10;
  return `${rounded.toFixed(1)} km`;
}

export function formatHotelRating(rating: number): string {
  return `${rating.toFixed(1)}/10`;
}

export interface DealDateSummary {
  windowLabel: string;
  rangeLabel: string;
  nights: 2 | 3;
}

export function formatDealDates(
  deal: Pick<WeekendDeal, "weekendWindow" | "departDate" | "returnDate">,
): DealDateSummary {
  const meta = WEEKEND_WINDOW_META[deal.weekendWindow];
  return {
    windowLabel: meta.shortLabel,
    rangeLabel: formatWeekendDateRange(deal.departDate, deal.returnDate),
    nights: meta.nights,
  };
}

export interface DealCardBreakdown {
  deal: WeekendDeal;
  flightEur: number;
  hotelShareEur: number;
  totalPerPersonEur: number;
  totalGroupEur: number;
  flightPriceLabel: string;
  hotelPriceLabel: string;
  hotelStarsLabel: string;
  splitMathText: string;
  splitMathAriaLabel: string;
  totalPriceLabel: string;
  totalAmountLabel: string;
  totalSubline: string;
  stopsLabel: string;
  ratingLabel: string;
  distanceLabel: string;
  dates: DealDateSummary;
}

export function getDealCardBreakdown(
  deal: WeekendDeal,
  guestsOverride?: GuestCount,
): DealCardBreakdown {
  const effectiveDeal =
    guestsOverride !== undefined && guestsOverride !== deal.guests
      ? recalculateDealForGuests(deal, guestsOverride)
      : deal;

  const hotelShareEur = calculatePerPersonHotelEur(
    effectiveDeal.selectedHotel.priceTotalEur,
    effectiveDeal.guests,
  );
  const flightEur = effectiveDeal.flight.priceEur;
  const totalPerPersonEur = effectiveDeal.totalPerPersonEur;
  const totalGroupEur = effectiveDeal.totalGroupEur;

  const flightPriceLabel = formatEur(flightEur);
  const hotelPriceLabel = formatEur(hotelShareEur);
  const hotelStarsLabel = `${effectiveDeal.selectedHotel.stars}★`;
  const totalAmountLabel = formatEur(totalPerPersonEur);
  const totalPriceLabel = `${totalAmountLabel} total`;
  const dates = formatDealDates(effectiveDeal);

  const splitMathText = `Flight ${flightPriceLabel} + ${hotelStarsLabel} Hotel ${hotelPriceLabel}`;
  const splitMathAriaLabel = `Flight ${flightPriceLabel} plus ${effectiveDeal.selectedHotel.stars}-star hotel ${hotelPriceLabel}`;
  const totalSubline =
    effectiveDeal.guests === 2
      ? `per person · ${formatEur(totalGroupEur)} for 2`
      : `1 traveler · ${dates.nights} nights`;

  return {
    deal: effectiveDeal,
    flightEur,
    hotelShareEur,
    totalPerPersonEur,
    totalGroupEur,
    flightPriceLabel,
    hotelPriceLabel,
    hotelStarsLabel,
    splitMathText,
    splitMathAriaLabel,
    totalPriceLabel,
    totalAmountLabel,
    totalSubline,
    stopsLabel: formatFlightStops(effectiveDeal.flight.stops),
    ratingLabel: formatHotelRating(effectiveDeal.selectedHotel.rating),
    distanceLabel: formatDistanceKm(effectiveDeal.selectedHotel.distanceKm),
    dates,
  };
}
