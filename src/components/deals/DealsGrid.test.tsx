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
import { MOCK_CACHED_AT, MOCK_DEALS } from "@/data/mock-deals";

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

    const freshnessTime = screen.getByText("Updated 18m ago");
    expect(freshnessTime.tagName).toBe("TIME");
    expect(freshnessTime).toHaveAttribute("datetime", MOCK_CACHED_AT);

    const valueBtn = screen.getByRole("button", { name: "Rocco's Value" });
    const cheapestBtn = screen.getByRole("button", { name: "Cheapest Total" });
    const ratingBtn = screen.getByRole("button", { name: "Best Hotel Rating" });

    expect(valueBtn).toHaveAttribute("aria-pressed", "true");
    expect(cheapestBtn).toHaveAttribute("aria-pressed", "false");
    expect(ratingBtn).toHaveAttribute("aria-pressed", "false");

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

    fireEvent.click(cheapestBtn);
    expect(cheapestBtn).toHaveAttribute("aria-pressed", "true");
    expect(valueBtn).toHaveAttribute("aria-pressed", "false");
    expect(getCityOrder()).toEqual([
      "Krakow",
      "Budapest",
      "Porto",
      "Lisbon",
      "Amsterdam",
      "London",
    ]);

    fireEvent.click(ratingBtn);
    expect(ratingBtn).toHaveAttribute("aria-pressed", "true");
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

    fireEvent.click(screen.getByRole("button", { name: "Cheapest Total" }));
    expect(onSortChange).toHaveBeenCalledWith("cheapest");

    rerender(
      <DealsGrid
        deals={[]}
        originIata="PAR"
        cachedAt={MOCK_CACHED_AT}
        isUpdating
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from Paris" }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByText("No weekend deals match this route yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rocco's Value" }),
    ).toBeDisabled();
  });

  it("contains zero banned AI-slop words or em/en dashes across active and empty states", () => {
    const { container, rerender } = render(
      <DealsGrid
        deals={MILAN_DEALS}
        originIata="MIL"
        cachedAt={MOCK_CACHED_AT}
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
