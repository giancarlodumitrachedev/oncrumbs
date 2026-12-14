import { describe, expect, it } from "vitest";
import { filterDealsByRoute } from "@/components/deals/deal-sort";
import { MOCK_DEALS } from "@/data/mock-deals";
import type { WeekendDeal } from "@/types/deal";
import {
  applyDealFilters,
  countActiveCustomFilters,
  DEFAULT_DEAL_FILTERS,
  formatShowDealsLabel,
  getEffectiveQualityBounds,
  isDefaultQualityFloorActive,
  isHighRatingActive,
  toggleBudgetFilter,
  toggleDirectOnlyFilter,
  toggleDistanceFilter,
  toggleExtremeBudgetFilter,
  toggleHighRating85Filter,
} from "./deal-filters";

const MILAN_DEALS = filterDealsByRoute(MOCK_DEALS, "MIL");
const LONDON_DEALS = filterDealsByRoute(MOCK_DEALS, "LON");

const EXTREME_BUDGET_DEAL: WeekendDeal = {
  ...MILAN_DEALS[0],
  id: "deal-mil-outer-budget",
  selectedHotel: {
    ...MILAN_DEALS[0].selectedHotel,
    id: "htl-outer-ring",
    name: "Airport Fringe Inn",
    rating: 6.4,
    distanceKm: 8.2,
  },
};

describe("deal-filters pure logic", () => {
  it("enforces the default 7.5+ rating and <= 5 km quality floor unless Extreme Budget is toggled", () => {
    const withExtreme = [...MILAN_DEALS, EXTREME_BUDGET_DEAL];

    expect(isDefaultQualityFloorActive(DEFAULT_DEAL_FILTERS)).toBe(true);
    expect(isHighRatingActive(DEFAULT_DEAL_FILTERS)).toBe(false);
    expect(countActiveCustomFilters(DEFAULT_DEAL_FILTERS)).toBe(0);
    expect(getEffectiveQualityBounds(DEFAULT_DEAL_FILTERS)).toEqual({
      minRating: 7.5,
      maxDistanceKm: 5,
    });

    // Default floor excludes the 6.4 rating / 8.2 km deal
    const defaultFiltered = applyDealFilters(withExtreme, DEFAULT_DEAL_FILTERS);
    expect(defaultFiltered).toHaveLength(6);
    expect(defaultFiltered.some((d) => d.id === EXTREME_BUDGET_DEAL.id)).toBe(
      false,
    );

    // Toggling Extreme Budget lifts both floors and includes it
    const extremeFilters = toggleExtremeBudgetFilter(DEFAULT_DEAL_FILTERS);
    expect(extremeFilters.extremeBudget).toBe(true);
    expect(extremeFilters.minRating).toBe(0);
    expect(isDefaultQualityFloorActive(extremeFilters)).toBe(false);
    expect(countActiveCustomFilters(extremeFilters)).toBe(1);

    const extremeFiltered = applyDealFilters(withExtreme, extremeFilters);
    expect(extremeFiltered).toHaveLength(7);
    expect(extremeFiltered.some((d) => d.id === EXTREME_BUDGET_DEAL.id)).toBe(
      true,
    );

    // Toggling Extreme Budget back off restores 7.5+ floor cleanly
    expect(toggleExtremeBudgetFilter(extremeFilters)).toEqual(
      DEFAULT_DEAL_FILTERS,
    );
  });

  it("filters direct flights, Hotel 8.5+, City center <= 3 km, and guest-aware Under €200", () => {
    // London includes 1-stop Seville -> directOnly removes it
    const directOnly = toggleDirectOnlyFilter(DEFAULT_DEAL_FILTERS);
    expect(applyDealFilters(LONDON_DEALS, directOnly).map((d) => d.destCity.slug)).toEqual([
      "gdansk",
      "prague",
    ]);

    // Hotel 8.5+ on Milan keeps Krakow (8.6) and Porto (8.8)
    const highRating = toggleHighRating85Filter(DEFAULT_DEAL_FILTERS);
    expect(isHighRatingActive(highRating)).toBe(true);
    expect(isDefaultQualityFloorActive(highRating)).toBe(false);
    expect(applyDealFilters(MILAN_DEALS, highRating).map((d) => d.destCity.slug)).toEqual([
      "krakow",
      "porto",
    ]);
    // Toggling 8.5+ off returns cleanly to default 7.5+
    expect(toggleHighRating85Filter(highRating)).toEqual(DEFAULT_DEAL_FILTERS);

    // City center <= 3 km drops Budapest (3.5 km)
    const central = toggleDistanceFilter(DEFAULT_DEAL_FILTERS, 3);
    expect(applyDealFilters(MILAN_DEALS, central)).toHaveLength(5);
    expect(
      applyDealFilters(MILAN_DEALS, central).some(
        (d) => d.destCity.slug === "budapest",
      ),
    ).toBe(false);

    // Under €200 adapts live to 2 Sharing (4 Milan deals) vs 1 Solo (0 Milan deals since cheapest solo is €202)
    const under200 = toggleBudgetFilter(DEFAULT_DEAL_FILTERS, 200);
    expect(applyDealFilters(MILAN_DEALS, under200, 2)).toHaveLength(4);
    expect(applyDealFilters(MILAN_DEALS, under200, 1)).toHaveLength(0);
  });

  it("normalizes default 5 km distance when turning Extreme Budget off (no ghost active count) and formats CTA labels", () => {
    const withExtremeAnd5Km = {
      ...DEFAULT_DEAL_FILTERS,
      extremeBudget: true,
      minRating: 0,
      maxDistanceKm: 5,
    };
    expect(countActiveCustomFilters(withExtremeAnd5Km)).toBe(2);

    const restored = toggleExtremeBudgetFilter(withExtremeAnd5Km);
    expect(restored).toEqual(DEFAULT_DEAL_FILTERS);
    expect(countActiveCustomFilters(restored)).toBe(0);
    expect(
      countActiveCustomFilters({ ...DEFAULT_DEAL_FILTERS, maxDistanceKm: 5 }),
    ).toBe(0);

    expect(formatShowDealsLabel(0)).toBe("No matching deals");
    expect(formatShowDealsLabel(1)).toBe("Show 1 weekend deal");
    expect(formatShowDealsLabel(4)).toBe("Show 4 weekend deals");
  });
});
