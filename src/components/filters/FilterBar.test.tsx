import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { filterDealsByRoute } from "@/components/deals/deal-sort";
import { MOCK_DEALS } from "@/data/mock-deals";
import { DEFAULT_DEAL_FILTERS, FilterBar } from "./index";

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

describe("FilterBar and mobile FilterSheet", () => {
  it("renders 4 additive quick filter chips without pre-checked defaults or decorative chevrons", () => {
    const { container } = render(
      <FilterBar
        filters={DEFAULT_DEAL_FILTERS}
        allRouteDeals={MILAN_DEALS}
        guests={2}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Filters" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("button", { name: "Direct flights" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Hotel 8.5+" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Under €200" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "City center ≤ 3 km" }),
    ).toHaveAttribute("aria-pressed", "false");

    expect(
      screen.queryByRole("button", { name: "Hotel 7.5+" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Extreme Budget" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset" }),
    ).not.toBeInTheDocument();

    expect(container.querySelector("[data-fade-right]")).toBeNull();
    expect(container.querySelector("[data-visible]")).toBeNull();
  });

  it("pins Reset outside the rail, mutates budget/distance chips 1:1 for sheet presets, and prepends active Extreme Budget", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterBar
        filters={DEFAULT_DEAL_FILTERS}
        allRouteDeals={MILAN_DEALS}
        guests={2}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Under €200" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ maxBudget: 200, minRating: 7.5 }),
    );

    // Non-default sheet presets (Under €150, Within 1.5 km) mutate chips in place so Filters (2) matches 2 lit chips
    rerender(
      <FilterBar
        filters={{
          ...DEFAULT_DEAL_FILTERS,
          maxBudget: 150,
          maxDistanceKm: 1.5,
        }}
        allRouteDeals={MILAN_DEALS}
        guests={2}
        onChange={onChange}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Filters, 2 active" }),
    ).toBeInTheDocument();
    const resetBtn = screen.getByRole("button", { name: "Reset" });
    const rail = screen.getByRole("group", { name: "Quick filter chips" });
    expect(rail.contains(resetBtn)).toBe(false);

    const budget150Chip = screen.getByRole("button", { name: "Under €150" });
    expect(budget150Chip).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(budget150Chip);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ maxBudget: undefined, maxDistanceKm: 1.5 }),
    );

    const dist15Chip = screen.getByRole("button", { name: "Within 1.5 km" });
    expect(dist15Chip).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(dist15Chip);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ maxBudget: 150, maxDistanceKm: undefined }),
    );

    fireEvent.click(resetBtn);
    expect(onChange).toHaveBeenLastCalledWith(DEFAULT_DEAL_FILTERS);

    // Extreme Budget prepends at index 0 of the chip rail when enabled
    rerender(
      <FilterBar
        filters={{
          ...DEFAULT_DEAL_FILTERS,
          extremeBudget: true,
          minRating: 0,
        }}
        allRouteDeals={MILAN_DEALS}
        guests={2}
        onChange={onChange}
      />,
    );

    const extremeChip = screen.getByRole("button", { name: "Extreme Budget" });
    expect(extremeChip).toHaveAttribute("aria-pressed", "true");
    expect(rail.firstElementChild).toBe(extremeChip);
    fireEvent.click(extremeChip);
    expect(onChange).toHaveBeenLastCalledWith(DEFAULT_DEAL_FILTERS);
  });

  it("opens native dialog FilterSheet with radiogroups, decoupled Extreme Budget, live count, disabled 0-match CTA, and no ghost 5 km state", () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        filters={DEFAULT_DEAL_FILTERS}
        allRouteDeals={MILAN_DEALS}
        guests={1}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    expect(
      screen.getByRole("heading", { name: "Filter weekend deals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Flights" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("6 weekend deals match current filters."),
    ).toBeInTheDocument();

    // Any rating is hidden until Extreme Budget is explicitly toggled ON
    expect(
      screen.queryByRole("radio", { name: "Any rating" }),
    ).not.toBeInTheDocument();

    // Selecting Under €150 for 1 Solo produces 0 matches -> disables CTA
    fireEvent.click(screen.getByRole("radio", { name: "Under €150" }));
    const zeroApplyBtn = screen.getByRole("button", {
      name: "No matching deals",
    });
    expect(zeroApplyBtn).toBeDisabled();
    expect(
      screen.getByText("0 weekend deals match current filters."),
    ).toBeInTheDocument();

    // Return to Any budget, enable Extreme Budget -> unlocks Any rating & Any distance
    fireEvent.click(screen.getByRole("radio", { name: "Any budget" }));
    const extremeSwitch = screen.getByRole("switch", {
      name: /Extreme Budget/i,
    });
    fireEvent.click(extremeSwitch);
    expect(extremeSwitch).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("radio", { name: "Any rating" }),
    ).toHaveAttribute("aria-checked", "true");

    // Pick Within 5 km, then turn Extreme Budget back OFF -> normalizes maxDistanceKm to undefined
    fireEvent.click(screen.getByRole("radio", { name: "Within 5 km" }));
    fireEvent.click(extremeSwitch);
    expect(extremeSwitch).toHaveAttribute("aria-checked", "false");

    const directSwitch = screen.getByRole("switch", {
      name: /Direct flights only/i,
    });
    fireEvent.click(directSwitch);
    fireEvent.click(screen.getByRole("radio", { name: "8.5+ Top rated" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Show 2 weekend deals" }),
    );
    expect(onChange).toHaveBeenCalledWith({
      directOnly: true,
      minRating: 8.5,
      maxBudget: undefined,
      maxDistanceKm: undefined,
      extremeBudget: false,
    });
  });

  it("contains zero banned AI-slop copy words across FilterBar and open FilterSheet", () => {
    const { container } = render(
      <FilterBar
        filters={DEFAULT_DEAL_FILTERS}
        allRouteDeals={MILAN_DEALS}
        guests={2}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
  });
});
