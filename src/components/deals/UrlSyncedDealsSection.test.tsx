import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UrlSyncedDealsSection } from "@/components/deals";

const mockReplace = vi.fn();
let mockSearchParamsString = "";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/",
}));

beforeEach(() => {
  mockSearchParamsString = "";
  mockReplace.mockReset();
});

afterEach(cleanup);

describe("UrlSyncedDealsSection", () => {
  it("hydrates route, guests, and sort from URL query parameters", () => {
    mockSearchParamsString = "from=LON&guests=1&sort=rating";

    render(<UrlSyncedDealsSection />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from London" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Best Hotel Rating" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("combobox", { name: "Sort weekend deals" }),
    ).toHaveValue("rating");

    const cities = screen
      .getAllByRole("heading", { level: 3 })
      .map((el) => el.textContent);
    expect(cities).toEqual(["Prague", "Gdansk", "Seville"]);
  });

  it("syncs sort clicks to the URL via router.replace without scrolling while preserving unrelated params", () => {
    mockSearchParamsString =
      "from=MIL&to=ANYWHERE&weekend=2027-01-15_fri-sun&guests=2&directOnly=true";

    render(<UrlSyncedDealsSection />);

    fireEvent.click(screen.getByRole("radio", { name: "Cheapest Total" }));

    expect(mockReplace).toHaveBeenCalledTimes(1);
    const [nextUrl, navOptions] = mockReplace.mock.calls[0] as [
      string,
      { scroll: boolean },
    ];
    expect(navOptions).toEqual({ scroll: false });

    const parsed = new URLSearchParams(nextUrl.split("?")[1]);
    expect(parsed.get("from")).toBe("MIL");
    expect(parsed.get("weekend")).toBe("2027-01-15_fri-sun");
    expect(parsed.get("directOnly")).toBe("true");
    expect(parsed.get("sort")).toBe("cheapest");
  });

  it("applies URL quality-floor filters, syncs chip clicks to URL, and resets empty filtered results", () => {
    mockSearchParamsString = "from=MIL&guests=2&maxBudget=200";

    const { rerender } = render(<UrlSyncedDealsSection />);

    // Under €200 drops Amsterdam (€244) and London (€259), leaving 4 deals
    expect(screen.getByText("4 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Under €200" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Clicking Hotel 8.5+ updates URL via router.replace without scrolling
    fireEvent.click(screen.getByRole("button", { name: "Hotel 8.5+" }));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    const [nextUrl, navOptions] = mockReplace.mock.calls[0] as [
      string,
      { scroll: boolean },
    ];
    expect(navOptions).toEqual({ scroll: false });
    const parsed = new URLSearchParams(nextUrl.split("?")[1]);
    expect(parsed.get("minRating")).toBe("8.5");
    expect(parsed.get("maxBudget")).toBe("200");

    // Strict filter combo yielding 0 deals (1 Solo + Under €200) exposes Reset filters button
    mockReplace.mockReset();
    mockSearchParamsString = "from=MIL&guests=1&maxBudget=200";
    rerender(<UrlSyncedDealsSection />);

    expect(screen.getByText("0 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByText("Even Rocco can't stretch crumbs this far."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Reset filters or raise your €200 cap."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    const [resetUrl] = mockReplace.mock.calls[0] as [string];
    const resetParams = new URLSearchParams(resetUrl.split("?")[1]);
    expect(resetParams.get("maxBudget")).toBeNull();
    expect(resetParams.get("extremeBudget")).toBeNull();
  });

  it("renders the route-matched TrapAlertBanner and adapts math to solo vs destination queries", () => {
    mockSearchParamsString = "from=MIL&guests=1";
    const { rerender } = render(<UrlSyncedDealsSection />);

    expect(
      screen.getByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Skipped: London.")).toBeInTheDocument();
    expect(screen.getByText("€499 total.")).toBeInTheDocument();

    mockSearchParamsString = "from=MIL&to=amsterdam&guests=2";
    rerender(<UrlSyncedDealsSection />);
    expect(screen.getByText("Skipped: Amsterdam.")).toBeInTheDocument();
    expect(screen.getByText("€244 per person.")).toBeInTheDocument();

    mockSearchParamsString = "from=LON&guests=2";
    rerender(<UrlSyncedDealsSection />);
    expect(
      screen.queryByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).not.toBeInTheDocument();
  });
});
