import { calculatePerPersonHotelEur } from "@/components/search/hotel-split";
import {
  formatWeekendDateRange,
  WEEKEND_WINDOW_META,
} from "@/components/search/weekends";
import {
  getStayNights,
  WEEKEND_WINDOW_NIGHTS,
  type GuestCount,
  type TrapAlert,
} from "@/types/deal";
import { ANYWHERE_DESTINATION } from "@/types/search";
import { formatEur } from "./deal-format";

function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Selects the worst cheap-flight / expensive-hotel trap for the active route.
 * Ranks by highest severityRatio, then highest solo weekend total, then id.
 */
export function selectWorstTrapAlert(
  trapAlerts: readonly TrapAlert[],
  originIata?: string,
  destination?: string,
): TrapAlert | null {
  const normalizedOrigin = originIata?.trim().toUpperCase();
  const normalizedDest = destination?.trim().toLowerCase();
  const filterByDestination =
    Boolean(normalizedDest) &&
    normalizedDest !== ANYWHERE_DESTINATION.toLowerCase();

  let worst: TrapAlert | null = null;

  for (const alert of trapAlerts) {
    if (
      normalizedOrigin &&
      alert.originIata.toUpperCase() !== normalizedOrigin
    ) {
      continue;
    }

    if (
      filterByDestination &&
      alert.destCity.slug.toLowerCase() !== normalizedDest &&
      alert.destCity.iata.toLowerCase() !== normalizedDest
    ) {
      continue;
    }

    if (!worst) {
      worst = alert;
      continue;
    }

    if (alert.severityRatio !== worst.severityRatio) {
      if (alert.severityRatio > worst.severityRatio) {
        worst = alert;
      }
      continue;
    }

    if (alert.totalSoloWeekendEur !== worst.totalSoloWeekendEur) {
      if (alert.totalSoloWeekendEur > worst.totalSoloWeekendEur) {
        worst = alert;
      }
      continue;
    }

    if (alert.id.localeCompare(worst.id) < 0) {
      worst = alert;
    }
  }

  return worst;
}

export interface TrapAlertSummary {
  cityName: string;
  nights: number;
  flightPriceLabel: string;
  hotelNightLabel: string;
  primaryTotalEur: number;
  primaryTotalLabel: string;
  detailLine: string;
  dateRangeLabel: string;
  isoDateRange: string;
}

export function getTrapAlertSummary(
  alert: TrapAlert,
  guests: GuestCount = 2,
): TrapAlertSummary {
  const computedNights = getStayNights(alert.departDate, alert.returnDate);
  const nights =
    computedNights > 0
      ? computedNights
      : WEEKEND_WINDOW_NIGHTS[alert.weekendWindow];
  const hotelStayEur = roundEur(alert.medianHotelNightEur * nights);
  const soloTotalEur = alert.totalSoloWeekendEur;
  const sharingPerPersonEur = roundEur(
    alert.flightPriceEur + calculatePerPersonHotelEur(hotelStayEur, 2),
  );
  const sharingGroupEur = roundEur(sharingPerPersonEur * 2);

  const flightPriceLabel = formatEur(alert.flightPriceEur);
  const hotelNightLabel = formatEur(alert.medianHotelNightEur);
  const soloTotalLabel = formatEur(soloTotalEur);

  const primaryTotalEur = guests === 1 ? soloTotalEur : sharingPerPersonEur;
  const primaryTotalLabel =
    guests === 1
      ? `${soloTotalLabel} total`
      : `${formatEur(sharingPerPersonEur)} per person`;

  const detailLine =
    guests === 1
      ? `${nights} nights solo. Nice try, ${alert.destCity.name}.`
      : `${formatEur(sharingGroupEur)} for 2 (${soloTotalLabel} solo). Nice try, ${alert.destCity.name}.`;

  const windowLabel = WEEKEND_WINDOW_META[alert.weekendWindow].shortLabel;
  const rangeLabel = formatWeekendDateRange(alert.departDate, alert.returnDate);

  return {
    cityName: alert.destCity.name,
    nights,
    flightPriceLabel,
    hotelNightLabel,
    primaryTotalEur,
    primaryTotalLabel,
    detailLine,
    dateRangeLabel: `${windowLabel}, ${rangeLabel}`,
    isoDateRange: `${alert.departDate}/${alert.returnDate}`,
  };
}
