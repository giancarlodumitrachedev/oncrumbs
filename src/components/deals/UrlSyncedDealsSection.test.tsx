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
      screen.getByRole("button", { name: "Best Hotel Rating" }),
    ).toHaveAttribute("aria-pressed", "true");

    const cities = screen
      .getAllByRole("heading", { level: 3 })
      .map((el) => el.textContent);
    expect(cities).toEqual(["Prague", "Gdansk", "Seville"]);
  });

  it("syncs sort clicks to the URL via router.replace without scrolling while preserving unrelated params", () => {
    mockSearchParamsString =
      "from=MIL&to=ANYWHERE&weekend=2027-01-15_fri-sun&guests=2&directOnly=true";

    render(<UrlSyncedDealsSection />);

    fireEvent.click(screen.getByRole("button", { name: "Cheapest Total" }));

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
});
