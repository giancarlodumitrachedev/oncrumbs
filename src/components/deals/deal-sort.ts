import { recalculateDealForGuests } from "@/components/search/hotel-split";
import type { GuestCount, WeekendDeal } from "@/types/deal";
import {
  ANYWHERE_DESTINATION,
  DEAL_SORT_OPTIONS,
  type DealSortOption,
  type DestinationQuery,
} from "@/types/search";

export interface DealSortOptionItem {
  value: DealSortOption;
  label: string;
}

export const DEAL_SORT_LABELS: Record<DealSortOption, string> = {
  value: "Rocco's Value",
  cheapest: "Cheapest Total",
  rating: "Best Hotel Rating",
};

export const DEAL_SORT_ITEMS: readonly DealSortOptionItem[] =
  DEAL_SORT_OPTIONS.map((value) => ({
    value,
    label: DEAL_SORT_LABELS[value],
  }));

/**
 * Deterministic reference timestamp for Phase 12 mock fixtures (18m after MOCK_CACHED_AT)
 * so static prerendering and client hydration render the exact same freshness badge.
 */
export const MOCK_FRESHNESS_REFERENCE_ISO = "2026-12-11T23:00:00.000Z";

function toTimestampMs(value: Date | string): number {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

/**
 * Formats cache age relative to `referenceNow` as a concise transactional freshness label
 * (e.g., "Updated just now", "Updated 18m ago", "Updated 2h ago").
 */
export function formatFreshnessLabel(
  cachedAt: string,
  referenceNow: Date | string = MOCK_FRESHNESS_REFERENCE_ISO,
): string {
  const cachedMs = Date.parse(cachedAt);
  const nowMs = toTimestampMs(referenceNow);

  if (!Number.isFinite(cachedMs) || !Number.isFinite(nowMs)) {
    return "Updated recently";
  }

  const diffMs = Math.max(0, nowMs - cachedMs);
  const minutes = Math.floor(diffMs / 60_000);

  if (minutes < 1) {
    return "Updated just now";
  }
  if (minutes < 60) {
    return `Updated ${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Updated ${hours}h ago`;
  }

  const days = Math.floor(hours / 24);
  return `Updated ${days}d ago`;
}

export function formatResultCount(count: number): string {
  return count === 1 ? "1 weekend deal" : `${count} weekend deals`;
}

/**
 * Filters deals by origin airport and destination query ("ANYWHERE", city slug, or IATA code).
 */
export function filterDealsByRoute(
  deals: readonly WeekendDeal[],
  originIata: string,
  destination: DestinationQuery = ANYWHERE_DESTINATION,
): WeekendDeal[] {
  const normalizedOrigin = originIata.trim().toUpperCase();
  const byOrigin = deals.filter(
    (deal) => deal.originIata.toUpperCase() === normalizedOrigin,
  );

  if (destination === ANYWHERE_DESTINATION) {
    return byOrigin;
  }

  const destLower = destination.toLowerCase();
  const destUpper = destination.toUpperCase();

  return byOrigin.filter(
    (deal) =>
      deal.destCity.slug.toLowerCase() === destLower ||
      deal.destCity.iata.toUpperCase() === destUpper,
  );
}

/**
 * Returns a new sorted array of WeekendDeals for the chosen sort option and traveler count.
 * Never mutates the source array and applies deterministic tie-breakers.
 */
export function sortDeals(
  deals: readonly WeekendDeal[],
  sort: DealSortOption,
  guests?: GuestCount,
): WeekendDeal[] {
  const normalized = deals.map((deal) =>
    guests !== undefined && guests !== deal.guests
      ? recalculateDealForGuests(deal, guests)
      : deal,
  );

  return normalized.sort((a, b) => {
    if (sort === "cheapest") {
      return (
        a.totalPerPersonEur - b.totalPerPersonEur ||
        a.valueScore - b.valueScore ||
        b.selectedHotel.rating - a.selectedHotel.rating ||
        a.id.localeCompare(b.id)
      );
    }

    if (sort === "rating") {
      return (
        b.selectedHotel.rating - a.selectedHotel.rating ||
        a.totalPerPersonEur - b.totalPerPersonEur ||
        a.selectedHotel.distanceKm - b.selectedHotel.distanceKm ||
        a.id.localeCompare(b.id)
      );
    }

    // Default: "value" (Rocco's Value — lowest SPEC valueScore wins)
    return (
      a.valueScore - b.valueScore ||
      a.totalPerPersonEur - b.totalPerPersonEur ||
      b.selectedHotel.rating - a.selectedHotel.rating ||
      a.id.localeCompare(b.id)
    );
  });
}
