import { recalculateDealForGuests } from "@/components/search/hotel-split";
import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  type GuestCount,
  type WeekendDeal,
} from "@/types/deal";
import type { SearchFilters } from "@/types/search";

export const DEFAULT_DEAL_FILTERS: SearchFilters = {
  directOnly: false,
  minRating: QUALITY_FLOOR_MIN_RATING,
  maxBudget: undefined,
  maxDistanceKm: undefined,
  extremeBudget: false,
};

export const BUDGET_PRESET_VALUES = [150, 200, 300] as const;
export const DISTANCE_PRESET_VALUES = [1.5, 3, 5] as const;
export const HIGH_RATING_THRESHOLD = 8.5;
export const QUICK_BUDGET_EUR = 200;
export const QUICK_DISTANCE_KM = 3;

export interface EffectiveQualityBounds {
  minRating: number;
  maxDistanceKm: number | undefined;
}

/**
 * Resolves effective hotel rating and distance bounds from SearchFilters.
 * By default (extremeBudget: false), enforces >= 7.5/10 and <= 5 km from center.
 * When extremeBudget is enabled, lifts both default floors while honoring any
 * explicit user-selected distance cap.
 */
export function getEffectiveQualityBounds(
  filters: SearchFilters,
): EffectiveQualityBounds {
  if (filters.extremeBudget) {
    return {
      minRating: 0,
      maxDistanceKm: filters.maxDistanceKm,
    };
  }

  return {
    minRating: filters.minRating,
    maxDistanceKm: filters.maxDistanceKm ?? QUALITY_FLOOR_MAX_DISTANCE_KM,
  };
}

/**
 * Checks whether the standard Hotel 7.5+ quality floor chip should display active.
 */
export function isDefaultQualityFloorActive(filters: SearchFilters): boolean {
  return (
    !filters.extremeBudget &&
    filters.minRating >= QUALITY_FLOOR_MIN_RATING &&
    filters.minRating < HIGH_RATING_THRESHOLD
  );
}

/**
 * Checks whether the Hotel 8.5+ chip should display active.
 */
export function isHighRatingActive(filters: SearchFilters): boolean {
  return !filters.extremeBudget && filters.minRating >= HIGH_RATING_THRESHOLD;
}

/**
 * Counts how many non-default filter customizations are currently active
 * (excludes the default Hotel 7.5+ floor so initial badge count is 0).
 */
export function countActiveCustomFilters(filters: SearchFilters): number {
  let count = 0;
  if (filters.directOnly) count += 1;
  if (filters.extremeBudget) {
    count += 1;
  } else if (filters.minRating !== QUALITY_FLOOR_MIN_RATING) {
    count += 1;
  }
  if (filters.maxBudget !== undefined) count += 1;
  if (
    filters.maxDistanceKm !== undefined &&
    (filters.extremeBudget ||
      filters.maxDistanceKm !== QUALITY_FLOOR_MAX_DISTANCE_KM)
  ) {
    count += 1;
  }
  return count;
}

export function toggleDirectOnlyFilter(filters: SearchFilters): SearchFilters {
  return {
    ...filters,
    directOnly: !filters.directOnly,
  };
}

export function toggleHighRating85Filter(
  filters: SearchFilters,
): SearchFilters {
  if (isHighRatingActive(filters)) {
    return {
      ...filters,
      extremeBudget: false,
      minRating: QUALITY_FLOOR_MIN_RATING,
    };
  }
  return {
    ...filters,
    extremeBudget: false,
    minRating: HIGH_RATING_THRESHOLD,
  };
}

export function toggleBudgetFilter(
  filters: SearchFilters,
  maxBudgetEur: number = QUICK_BUDGET_EUR,
): SearchFilters {
  return {
    ...filters,
    maxBudget: filters.maxBudget === maxBudgetEur ? undefined : maxBudgetEur,
  };
}

export function toggleDistanceFilter(
  filters: SearchFilters,
  maxDistanceKm: number = QUICK_DISTANCE_KM,
): SearchFilters {
  return {
    ...filters,
    maxDistanceKm:
      filters.maxDistanceKm === maxDistanceKm ? undefined : maxDistanceKm,
  };
}

export function toggleExtremeBudgetFilter(
  filters: SearchFilters,
): SearchFilters {
  if (filters.extremeBudget) {
    return {
      ...filters,
      extremeBudget: false,
      minRating: QUALITY_FLOOR_MIN_RATING,
      maxDistanceKm:
        filters.maxDistanceKm === QUALITY_FLOOR_MAX_DISTANCE_KM
          ? undefined
          : filters.maxDistanceKm,
    };
  }
  return {
    ...filters,
    extremeBudget: true,
    minRating: 0,
  };
}

/**
 * Applies all quality-floor and user filter criteria to a list of route deals,
 * recalculating per-person totals for `guests` before checking `maxBudget`.
 */
export function applyDealFilters(
  deals: readonly WeekendDeal[],
  filters: SearchFilters,
  guests?: GuestCount,
): WeekendDeal[] {
  const { minRating, maxDistanceKm } = getEffectiveQualityBounds(filters);

  return deals.filter((rawDeal) => {
    const deal =
      guests !== undefined && guests !== rawDeal.guests
        ? recalculateDealForGuests(rawDeal, guests)
        : rawDeal;

    if (filters.directOnly && deal.flight.stops > 0) {
      return false;
    }

    if (deal.selectedHotel.rating < minRating) {
      return false;
    }

    if (
      maxDistanceKm !== undefined &&
      deal.selectedHotel.distanceKm > maxDistanceKm
    ) {
      return false;
    }

    if (
      filters.maxBudget !== undefined &&
      deal.totalPerPersonEur > filters.maxBudget
    ) {
      return false;
    }

    return true;
  });
}

export function formatShowDealsLabel(count: number): string {
  if (count === 0) return "No matching deals";
  return count === 1 ? "Show 1 weekend deal" : `Show ${count} weekend deals`;
}
