import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DealsGrid,
  filterDealsByRoute,
  formatFreshnessLabel,
  formatResultCount,
  MOCK_FRESHNESS_REFERENCE_ISO,
  sortDeals,
} from "@/components/deals";
import {
  MOCK_CACHED_AT,
  MOCK_DEALS,
  MOCK_TRAP_ALERTS,
} from "@/data/mock-deals";

afterEach(cleanup);

const MILAN_DEALS = filterDealsByRoute(MOCK_DEALS, "MIL");

const BANNED_COPY_WORDS = [
  "unlock",
  "elevate",
  "seamless",
  "seamlessly",
  "curated",
  "revolutionize",
  "game-changer",
  "delve",
  "embark",
  "tapestry",
  "journey",
  "hassle-free",
  "next-level",
  "supercharge",
  "empower",
  "redefine",
  "leverage",
  "effortless",
  "effortlessly",
  "cutting-edge",
  "vibrant",
];

describe("deal sorting, filtering, and freshness helpers (deal-sort.ts)", () => {
  it("formats cache freshness labels accurately across seconds, minutes, hours, and days", () => {
    expect(
      formatFreshnessLabel(MOCK_CACHED_AT, MOCK_FRESHNESS_REFERENCE_ISO),
    ).toBe("Updated 18m ago");
    expect(
      formatFreshnessLabel(
        "2026-12-11T22:59:35.000Z",
        "2026-12-11T23:00:00.000Z",
      ),
    ).toBe("Updated just now");
    expect(
      formatFreshnessLabel(
        "2026-12-11T23:05:00.000Z",
        "2026-12-11T23:00:00.000Z",
      ),
    ).toBe("Updated just now");
    expect(
      formatFreshnessLabel(
        "2026-12-11T20:15:00.000Z",
        "2026-12-11T23:00:00.000Z",
      ),
    ).toBe("Updated 2h ago");
    expect(
      formatFreshnessLabel(
        "2026-12-09T23:00:00.000Z",
        "2026-12-11T23:00:00.000Z",
      ),
    ).toBe("Updated 2d ago");
  });

  it("formats singular and plural result counts cleanly", () => {
    expect(formatResultCount(0)).toBe("0 weekend deals");
    expect(formatResultCount(1)).toBe("1 weekend deal");
    expect(formatResultCount(6)).toBe("6 weekend deals");
  });

  it("filters deals by origin hub and optional destination slug or IATA", () => {
    expect(filterDealsByRoute(MOCK_DEALS, "MIL")).toHaveLength(6);
    expect(filterDealsByRoute(MOCK_DEALS, "LON")).toHaveLength(3);
    expect(filterDealsByRoute(MOCK_DEALS, "ROM")).toHaveLength(3);
    expect(filterDealsByRoute(MOCK_DEALS, "MIL", "porto")).toHaveLength(1);
    expect(filterDealsByRoute(MOCK_DEALS, "MIL", "OPO")).toHaveLength(1);
    expect(filterDealsByRoute(MOCK_DEALS, "PAR")).toHaveLength(0);
  });

  it("produces 3 distinct deterministic sort orderings without mutating input", () => {
    const snapshot = MILAN_DEALS.map((deal) => deal.destCity.slug);

    const byValue = sortDeals(MILAN_DEALS, "value").map(
      (deal) => deal.destCity.slug,
    );
    const byCheapest = sortDeals(MILAN_DEALS, "cheapest").map(
      (deal) => deal.destCity.slug,
    );
    const byRating = sortDeals(MILAN_DEALS, "rating").map(
      (deal) => deal.destCity.slug,
    );

    expect(byValue).toEqual([
      "krakow",
      "porto",
      "budapest",
      "lisbon",
      "amsterdam",
      "london",
    ]);
    expect(byCheapest).toEqual([
      "krakow",
      "budapest",
      "porto",
      "lisbon",
      "amsterdam",
      "london",
    ]);
    expect(byRating).toEqual([
      "porto",
      "krakow",
      "lisbon",
      "amsterdam",
      "london",
      "budapest",
    ]);
    expect(MILAN_DEALS.map((deal) => deal.destCity.slug)).toEqual(snapshot);
  });
});

describe("DealsGrid", () => {
  it("renders heading, result count, freshness badge, sort controls, and reorders cards live", () => {
    render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        guests={2}
        cachedAt={MOCK_CACHED_AT}
        referenceNow={MOCK_FRESHNESS_REFERENCE_ISO}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from Milan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("6 weekend deals")).toBeInTheDocument();
    expect(screen.getByText("7.5+ central hotels")).toBeInTheDocument();

    const freshnessTime = screen.getByText("Updated 18m ago");
    expect(freshnessTime.tagName).toBe("TIME");
    expect(freshnessTime).toHaveAttribute("datetime", MOCK_CACHED_AT);

    const valueRadio = screen.getByRole("radio", { name: "Rocco's Value" });
    const cheapestRadio = screen.getByRole("radio", { name: "Cheapest Total" });
    const ratingRadio = screen.getByRole("radio", {
      name: "Best Hotel Rating",
    });
    const mobileSelect = screen.getByRole("combobox", {
      name: "Sort weekend deals",
    });

    expect(valueRadio).toHaveAttribute("aria-checked", "true");
    expect(valueRadio).toHaveAttribute("tabindex", "0");
    expect(cheapestRadio).toHaveAttribute("aria-checked", "false");
    expect(cheapestRadio).toHaveAttribute("tabindex", "-1");
    expect(ratingRadio).toHaveAttribute("aria-checked", "false");
    expect(mobileSelect).toHaveValue("value");

    const getCityOrder = () =>
      screen.getAllByRole("heading", { level: 3 }).map((el) => el.textContent);

    expect(getCityOrder()).toEqual([
      "Krakow",
      "Porto",
      "Budapest",
      "Lisbon",
      "Amsterdam",
      "London",
    ]);

    // Roving-tabindex keyboard arrow moves selection to Cheapest Total
    fireEvent.keyDown(valueRadio, { key: "ArrowRight" });
    expect(cheapestRadio).toHaveAttribute("aria-checked", "true");
    expect(cheapestRadio).toHaveAttribute("tabindex", "0");
    expect(valueRadio).toHaveAttribute("aria-checked", "false");
    expect(valueRadio).toHaveAttribute("tabindex", "-1");
    expect(mobileSelect).toHaveValue("cheapest");
    expect(getCityOrder()).toEqual([
      "Krakow",
      "Budapest",
      "Porto",
      "Lisbon",
      "Amsterdam",
      "London",
    ]);

    // Native mobile select switches cleanly to Best Hotel Rating
    fireEvent.change(mobileSelect, { target: { value: "rating" } });
    expect(ratingRadio).toHaveAttribute("aria-checked", "true");
    expect(getCityOrder()).toEqual([
      "Porto",
      "Krakow",
      "Lisbon",
      "Amsterdam",
      "London",
      "Budapest",
    ]);
  });

  it("supports controlled sort changes, guest recalculation, busy state, and empty route fallback", () => {
    const onSortChange = vi.fn();
    const { rerender } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        guests={1}
        cachedAt={MOCK_CACHED_AT}
        sort="value"
        onSortChange={onSortChange}
      />,
    );

    // Porto solo: €38 flight + €208 hotel = €246 total
    expect(
      screen.getByRole("button", { name: "View Deal: Porto, €246 total" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Cheapest Total" }));
    expect(onSortChange).toHaveBeenCalledWith("cheapest");

    rerender(
      <DealsGrid
        deals={[]}
        originIata="PAR"
        cachedAt={MOCK_CACHED_AT}
        activeFilterCount={2}
        isUpdating
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from Paris" }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByText("0 weekend deals, 2 filters active, sorted by Rocco's Value."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No weekend deals match this route yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Rocco's Value" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("combobox", { name: "Sort weekend deals" }),
    ).toBeDisabled();
  });

  it("renders exact-geometry DealCardSkeleton cards while loading and wires the accessible Refresh button", () => {
    const onRefresh = vi.fn();
    const { container, rerender } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        onRefresh={onRefresh}
      />,
    );

    const refreshBtn = screen.getByRole("button", {
      name: "Refresh weekend deals",
    });
    expect(refreshBtn).toBeEnabled();
    fireEvent.click(refreshBtn);
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        isLoading
        skeletonCount={6}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);
    expect(container.querySelectorAll('[aria-busy="true"]')).not.toHaveLength(
      0,
    );
    expect(container.querySelectorAll('article[aria-hidden="true"]')).toHaveLength(
      6,
    );
    expect(screen.getByText("Loading weekend deals...")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Refresh weekend deals" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: "Rocco's Value" }),
    ).toBeDisabled();
  });

  it("renders Rocco ErrorState on fetch errors, hides TrapAlertBanner, and wires retry and reset callbacks", () => {
    const onRetry = vi.fn();
    const onResetFilters = vi.fn();
    const { container } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        trapAlert={MOCK_TRAP_ALERTS[0]}
        error={new Error("upstream 502")}
        onRetry={onRetry}
        onResetFilters={onResetFilters}
      />,
    );

    expect(screen.getByRole("alert")).toHaveAttribute("data-state", "error");
    expect(
      screen.getByText("Rocco dropped the price board."),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-rocco-pose="shocked"]'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).not.toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it("tailors Rocco empty-state hints to active filters and shows Quality floor off under Extreme Budget", () => {
    const onReset = vi.fn();
    const { container, rerender } = render(
      <DealsGrid
        deals={[]}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        onResetFilters={onReset}
        activeFilters={{
          directOnly: true,
          minRating: 7.5,
          maxBudget: undefined,
          maxDistanceKm: undefined,
          extremeBudget: false,
        }}
      />,
    );

    expect(
      container.querySelector('[data-rocco-pose="hustling"]'),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Even Rocco can't stretch crumbs this far."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Reset filters or allow 1-stop flights."),
    ).toBeInTheDocument();

    rerender(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        activeFilters={{
          directOnly: false,
          minRating: 0,
          maxBudget: undefined,
          maxDistanceKm: undefined,
          extremeBudget: true,
        }}
      />,
    );
    expect(screen.getByText("Quality floor off")).toBeInTheDocument();
  });

  it("renders TrapAlertBanner when provided with non-empty deals and hides it on empty results", () => {
    const londonTrap = MOCK_TRAP_ALERTS[0];
    const { rerender } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        guests={2}
        cachedAt={MOCK_CACHED_AT}
        trapAlert={londonTrap}
      />,
    );

    expect(
      screen.getByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Skipped: London.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);

    rerender(
      <DealsGrid
        deals={[]}
        originIata="MIL"
        guests={2}
        cachedAt={MOCK_CACHED_AT}
        trapAlert={londonTrap}
      />,
    );

    expect(
      screen.queryByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).not.toBeInTheDocument();
  });

  it("contains zero banned AI-slop words or em/en dashes across active and empty states", () => {
    const { container, rerender } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
        trapAlert={MOCK_TRAP_ALERTS[0]}
      />,
    );

    for (const empty of [false, true]) {
      if (empty) {
        rerender(
          <DealsGrid
            deals={[]}
            originIata="PAR"
            cachedAt={MOCK_CACHED_AT}
          />,
        );
      }
      const text = (container.textContent ?? "").toLowerCase();
      for (const banned of BANNED_COPY_WORDS) {
        expect(text).not.toContain(banned);
      }
      expect(text).not.toContain("—");
      expect(text).not.toContain("–");
    }
  });
});
