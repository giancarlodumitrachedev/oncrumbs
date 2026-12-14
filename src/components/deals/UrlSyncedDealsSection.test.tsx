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
  it("hydrates route, travelers, and sort from short URL query parameters", () => {
    mockSearchParamsString = "from=LON&adults=1&sort=rating";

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

  it("syncs sort clicks to short keys via router.replace without emitting default params", () => {
    mockSearchParamsString = "date=2027-01-15_fri-sun&direct=1";

    render(<UrlSyncedDealsSection />);

    fireEvent.click(screen.getByRole("radio", { name: "Cheapest Total" }));

    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith(
      "/?date=2027-01-15_fri-sun&direct=1&sort=cheapest",
      { scroll: false },
    );
  });

  it("applies short URL filters, updates short keys on chip toggle, and resets cleanly to bare /", () => {
    mockSearchParamsString = "max=200";

    const { rerender } = render(<UrlSyncedDealsSection />);

    // Under €200 drops Amsterdam (€244) and London (€259), leaving 4 deals
    expect(screen.getByText("4 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Under €200" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Clicking Hotel 8.5+ updates URL with short keys only
    fireEvent.click(screen.getByRole("button", { name: "Hotel 8.5+" }));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/?rating=8.5&max=200", {
      scroll: false,
    });

    // Clicking Reset on default origin/travelers returns cleanly to bare `/`
    mockReplace.mockReset();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/", { scroll: false });

    // Strict filter combo yielding 0 deals (1 Solo + Under €200) exposes Reset filters preserving adults=1
    mockReplace.mockReset();
    mockSearchParamsString = "adults=1&max=200";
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
    expect(mockReplace).toHaveBeenCalledWith("/?adults=1", { scroll: false });
  });

  it("recovers silently to default Milan state when query parameters are malformed", () => {
    mockSearchParamsString =
      "from=INVALID&adults=99&max=-10&rating=99&direct=maybe&sort=unknown";

    render(<UrlSyncedDealsSection />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from Milan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("6 weekend deals")).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Rocco's Value" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("renders the route-matched TrapAlertBanner and adapts math to solo vs destination short queries", () => {
    mockSearchParamsString = "adults=1";
    const { rerender } = render(<UrlSyncedDealsSection />);

    expect(
      screen.getByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Skipped: London.")).toBeInTheDocument();
    expect(screen.getByText("€499 total.")).toBeInTheDocument();

    mockSearchParamsString = "to=amsterdam";
    rerender(<UrlSyncedDealsSection />);
    expect(screen.getByText("Skipped: Amsterdam.")).toBeInTheDocument();
    expect(screen.getByText("€244 per person.")).toBeInTheDocument();

    mockSearchParamsString = "from=LON";
    rerender(<UrlSyncedDealsSection />);
    expect(
      screen.queryByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).not.toBeInTheDocument();
  });
});
