import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UrlSyncedDealsSection } from "@/components/deals";

const mockReplace = vi.fn();
const mockPush = vi.fn();
let mockSearchParamsString = "";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  usePathname: () => "/",
}));

beforeEach(() => {
  mockSearchParamsString = "";
  mockReplace.mockReset();
  mockPush.mockReset();
  HTMLDialogElement.prototype.showModal = vi.fn(function (
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  });
  HTMLDialogElement.prototype.close = vi.fn(function (
    this: HTMLDialogElement,
  ) {
    this.removeAttribute("open");
  });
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

  it("pushes ?deal=<id> when clicking a DealCard and hydrates/closes deep-linked DealDrawer preserving other params", () => {
    const onSelectDeal = vi.fn();
    mockSearchParamsString = "adults=1&sort=rating";

    const { rerender } = render(
      <UrlSyncedDealsSection onSelectDeal={onSelectDeal} />,
    );

    // Click Porto card -> pushes ?adults=1&sort=rating&deal=deal-mil-opo-2027-01-15-fri-sun
    fireEvent.click(
      screen.getByRole("button", { name: "View Deal: Porto, €246 total" }),
    );
    expect(onSelectDeal).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      "/?adults=1&sort=rating&deal=deal-mil-opo-2027-01-15-fri-sun",
      { scroll: false },
    );

    // Deep-linked URL opens DealDrawer immediately with matching solo total (€246)
    mockSearchParamsString =
      "adults=1&sort=rating&deal=deal-mil-opo-2027-01-15-fri-sun";
    rerender(<UrlSyncedDealsSection onSelectDeal={onSelectDeal} />);

    const drawerHeading = screen.getByRole("heading", {
      level: 2,
      name: "Porto, Portugal",
    });
    const dialog = drawerHeading.closest("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");
    expect(within(dialog).getAllByText("€246").length).toBeGreaterThanOrEqual(
      1,
    );

    // Closing drawer strips ONLY deal via router.replace, keeping adults=1&sort=rating
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(mockReplace).toHaveBeenCalledWith("/?adults=1&sort=rating", {
      scroll: false,
    });

    // Closing a bare deep-link /?deal=<id> returns cleanly to bare /
    mockReplace.mockReset();
    mockSearchParamsString = "deal=deal-mil-opo-2027-01-15-fri-sun";
    rerender(<UrlSyncedDealsSection />);
    fireEvent.click(
      screen.getByRole("button", { name: "Close deal details" }),
    );
    expect(mockReplace).toHaveBeenCalledWith("/", { scroll: false });

    // Unknown deep-linked deal ID renders missing-deal fallback and Back to deals clears URL
    mockReplace.mockReset();
    mockSearchParamsString = "deal=nonexistent-deal-999";
    rerender(<UrlSyncedDealsSection />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Deal not found" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to deals" }));
    expect(mockReplace).toHaveBeenCalledWith("/", { scroll: false });
  });
});
