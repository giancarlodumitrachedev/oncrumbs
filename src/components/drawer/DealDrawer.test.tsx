import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { DealCard } from "@/components/deals";
import { MOCK_DEALS } from "@/data/mock-deals";
import type { GuestCount, WeekendDeal } from "@/types/deal";
import {
  DealDrawer,
  findDealCardTrigger,
  resetBookingChecklistSession,
  resetHotelSelectionSession,
} from "./index";

const KRAKOW_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-krk-2027-01-15-fri-sun",
)!;
const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
)!;
const LONDON_TRAP_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-lon-2027-01-15-fri-sun",
)!;
const SEVILLE_ONE_STOP_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-lon-svq-2027-01-15-fri-mon",
)!;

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

function DrawerHarness({
  initialDeal = null,
  guests = 2,
}: {
  initialDeal?: WeekendDeal | null;
  guests?: GuestCount;
}) {
  const [selectedDeal, setSelectedDeal] = useState<WeekendDeal | null>(
    initialDeal,
  );

  return (
    <div>
      <DealCard deal={PORTO_DEAL} guests={guests} onSelect={setSelectedDeal} />
      <DealDrawer
        deal={selectedDeal}
        open={Boolean(selectedDeal)}
        guests={guests}
        onClose={() => setSelectedDeal(null)}
      />
    </div>
  );
}

describe("DealDrawer", () => {
  let showModalSpy: Mock<(this: HTMLDialogElement) => void>;
  let closeSpy: Mock<(this: HTMLDialogElement, returnValue?: string) => void>;

  beforeEach(() => {
    resetBookingChecklistSession();
    resetHotelSelectionSession();
    showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    });

    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;
  });

  afterEach(() => {
    cleanup();
    resetBookingChecklistSession();
    resetHotelSelectionSession();
  });

  it("renders city hero photo, per-person vs 2-traveler cost table, flight schedule, partner attribution, and restores focus on Escape", () => {
    render(<DrawerHarness guests={2} />);

    const cardButton = screen.getByRole("button", {
      name: "View Deal: Porto, €142 total",
    });
    cardButton.focus();
    fireEvent.click(cardButton);

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAttribute("closedby", "any");

    const drawer = within(dialog);
    expect(
      drawer.getByRole("heading", { level: 2, name: "Porto, Portugal" }),
    ).toBeInTheDocument();
    expect(drawer.getByText("Milan (MIL) to Porto (OPO)")).toBeInTheDocument();
    expect(drawer.getByText("Fri to Sun, 15 to 17 Jan")).toBeInTheDocument();

    // City hero photo (16:10) with explicit dimensions
    const heroImg = drawer.getByRole("img", { name: "Porto, Portugal" });
    expect(heroImg).toHaveAttribute("width", "800");
    expect(heroImg).toHaveAttribute("height", "500");

    // Transparent per-person vs 2-traveler group math table + hotel name + freshness
    expect(
      drawer.getByRole("heading", { level: 3, name: "Total cost breakdown" }),
    ).toBeInTheDocument();
    expect(drawer.getByText("Updated 18m ago")).toBeInTheDocument();
    const table = drawer.getByRole("table");
    expect(within(table).getByText("Per person")).toBeInTheDocument();
    expect(within(table).getByText("For 2")).toBeInTheDocument();
    expect(
      within(table).getByText("Hotel Ribeira Douro Quarter"),
    ).toBeInTheDocument();
    expect(within(table).getByText("€38")).toBeInTheDocument();
    expect(within(table).getByText("€76")).toBeInTheDocument();
    expect(within(table).getByText("€104")).toBeInTheDocument();
    expect(within(table).getByText("€208")).toBeInTheDocument();
    expect(within(table).getByText("€142")).toBeInTheDocument();
    expect(within(table).getByText("€284")).toBeInTheDocument();
    expect(
      drawer.getByText("Splits 1 double room (€208) between 2 travelers."),
    ).toBeInTheDocument();
    expect(
      drawer.getByRole("button", { name: "Compare 3 hotel tiers" }),
    ).toBeInTheDocument();

    // Hotel-selection SR live region stays silent on initial open
    const liveRegions = dialog.querySelectorAll('p[aria-live="polite"]');
    expect(liveRegions[0]?.textContent).toBe("");

    // Flight summary: airline, direct badge, duration, outbound & return times, partner attribution, fare note
    expect(
      drawer.getByRole("heading", { level: 3, name: "Flight summary" }),
    ).toBeInTheDocument();
    expect(drawer.getByText("Ryanair")).toBeInTheDocument();
    expect(drawer.getByText("Direct")).toBeInTheDocument();
    expect(drawer.getByText("2h 35m flight")).toBeInTheDocument();
    expect(drawer.getByText("Priced via Aviasales")).toBeInTheDocument();
    expect(
      drawer.getByText(
        "Standard fare. Cabin bags and seats priced on Aviasales.",
      ),
    ).toBeInTheDocument();
    expect(drawer.getByText("Outbound")).toBeInTheDocument();
    expect(drawer.getByText("Fri, 15 Jan")).toBeInTheDocument();
    expect(drawer.getByText("MIL to OPO")).toBeInTheDocument();
    expect(drawer.getByText("17:45")).toBeInTheDocument();
    expect(drawer.getByText("Return")).toBeInTheDocument();
    expect(drawer.getByText("Sun, 17 Jan")).toBeInTheDocument();
    expect(drawer.getByText("OPO to MIL")).toBeInTheDocument();
    expect(drawer.getByText("19:30")).toBeInTheDocument();

    // Hotel options switcher + partner attribution & pinned 2-step booking checklist
    expect(
      drawer.getByRole("heading", { level: 3, name: "Hotel options" }),
    ).toBeInTheDocument();
    expect(drawer.getByText("Priced via Booking.com")).toBeInTheDocument();
    const hotelRadios = drawer.getAllByRole("radio");
    expect(hotelRadios).toHaveLength(3);
    expect(hotelRadios[1]).toHaveAttribute("aria-checked", "true");
    expect(
      drawer.getByRole("link", {
        name: /Step 1: Book Flight \(€76 for 2 on Aviasales\)/i,
      }),
    ).toBeInTheDocument();
    expect(
      drawer.getByRole("link", {
        name: /Step 2: Lock Hotel \(€208 room on Booking\.com\)/i,
      }),
    ).toBeInTheDocument();
    expect(
      drawer.getByText(
        "2 separate partner bookings. €0 OnCrumbs markup. Not a travel package.",
      ),
    ).toBeInTheDocument();

    // Switching to Budget hotel recalculates headline, cost table, footer summary, live announcement, and Step 2 CTA
    fireEvent.click(hotelRadios[0]);
    expect(hotelRadios[0]).toHaveAttribute("aria-checked", "true");
    expect(liveRegions[0]?.textContent).toBe(
      "Casa da Baixa Porto selected, €120 per person, €240 for 2.",
    );
    expect(within(table).getByText("€82")).toBeInTheDocument();
    expect(within(table).getByText("€164")).toBeInTheDocument();
    expect(within(table).getByText("€120")).toBeInTheDocument();
    expect(within(table).getByText("€240")).toBeInTheDocument();
    expect(
      drawer.getByText("Splits 1 double room (€164) between 2 travelers."),
    ).toBeInTheDocument();
    expect(
      drawer.getByRole("link", {
        name: /Step 2: Lock Hotel \(€164 room on Booking\.com\)/i,
      }),
    ).toBeInTheDocument();

    // Switching to Upgrade hotel recalculates live (€38 + €158 = €196 / €392)
    fireEvent.click(hotelRadios[2]);
    expect(hotelRadios[2]).toHaveAttribute("aria-checked", "true");
    expect(within(table).getByText("€158")).toBeInTheDocument();
    expect(within(table).getByText("€316")).toBeInTheDocument();
    expect(within(table).getByText("€196")).toBeInTheDocument();
    expect(within(table).getByText("€392")).toBeInTheDocument();
    expect(
      drawer.getByRole("link", {
        name: /Step 2: Lock Hotel \(€316 room on Booking\.com\)/i,
      }),
    ).toBeInTheDocument();

    // Clicking Step 1 marks it Opened in new tab in session state
    const flightStep = drawer.getByRole("link", {
      name: /Step 1: Book Flight \(€76 for 2 on Aviasales\)/i,
    });
    fireEvent.click(flightStep);
    expect(flightStep).toHaveAttribute("data-step-opened", "true");
    expect(drawer.getByText("Opened in new tab")).toBeInTheDocument();

    // Hero image falls back cleanly to IATA tile on load error
    fireEvent.error(heroImg);
    expect(drawer.queryByRole("img", { name: "Porto, Portugal" })).toBeNull();
    expect(drawer.getByText("OPO")).toBeInTheDocument();

    // Default Phase 20 Share Deal button sits beside Close; initial open focused panel
    const shareBtn = drawer.getByRole("button", { name: "Share Deal" });
    const closeBtn = drawer.getByRole("button", { name: "Close deal details" });
    expect(shareBtn).toBeInTheDocument();
    expect(closeBtn).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(closeSpy).toHaveBeenCalled();
    expect(dialog).not.toHaveAttribute("open");
    expect(document.activeElement).toBe(cardButton);
  });

  it("persists chosen hotel tier in sessionStorage across drawer remount and shares accurate per-person/group DM copy", async () => {
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      writable: true,
      value: { writeText: writeTextSpy },
    });

    const { unmount } = render(
      <DrawerHarness initialDeal={PORTO_DEAL} guests={2} />,
    );
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    const drawer = within(dialog);

    // Opening focuses panel so SR announces title first and Tab lands on Share Deal
    expect(document.activeElement).toBe(dialog.firstElementChild);
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(
      drawer.getByRole("button", { name: "Share Deal" }),
    );

    // Switch to Budget hotel (€120/person, €240 for 2, 3★) before clicking Share Deal
    const radios = drawer.getAllByRole("radio");
    fireEvent.click(radios[0]);

    const shareBtn = drawer.getByRole("button", { name: "Share Deal" });
    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });

    expect(writeTextSpy).toHaveBeenCalledWith(
      "Milan -> Porto (Fri-Sun): €120/person (€240 for 2) incl. 3★ hotel\nhttps://oncrumbs.com/?deal=deal-mil-opo-2027-01-15-fri-sun",
    );
    expect(drawer.getByRole("status")).toHaveTextContent("Deal link copied");

    // Simulate mobile tab eviction / reload -> remounting restores Budget tier from sessionStorage
    unmount();
    render(<DrawerHarness initialDeal={PORTO_DEAL} guests={2} />);
    const reopenedDialog = document.querySelector(
      "dialog",
    ) as HTMLDialogElement;
    const reopenedDrawer = within(reopenedDialog);
    expect(reopenedDrawer.getAllByRole("radio")[0]).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(
      reopenedDrawer.getByText("€120/person · €240 for 2"),
    ).toBeInTheDocument();
  });

  it("restores focus to the matching DealCard trigger when closing a deep-linked drawer opened on mount", () => {
    render(<DrawerHarness initialDeal={PORTO_DEAL} guests={2} />);

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");
    expect(findDealCardTrigger(PORTO_DEAL.id)).toBe(
      screen.getByRole("button", { name: "View Deal: Porto, €142 total" }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Close deal details" }),
    );
    expect(dialog).not.toHaveAttribute("open");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "View Deal: Porto, €142 total" }),
    );
  });

  it("recalculates solo math with 2-traveler comparison, renders 1-stop flights, trap receipts, and supports extension slots", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <DealDrawer
        deal={KRAKOW_DEAL}
        open
        guests={1}
        onClose={onClose}
        headerActions={<button type="button">Share</button>}
        hotelSlot={<p>Custom hotel slot</p>}
        footer={<p>Footer slot</p>}
      />,
    );

    // Krakow solo: €34 flight + €168 hotel = €202 total
    expect(screen.getByText("1 solo")).toBeInTheDocument();
    expect(screen.getAllByText("€202").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("1 traveler · 2 nights")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sharing 1 room with 2 travelers drops this to €118 per person (€236 for 2).",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Rocco's Pick")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(screen.getByText("Custom hotel slot")).toBeInTheDocument();
    expect(screen.getByText("Footer slot")).toBeInTheDocument();

    // 1-stop 3-night flight (London -> Seville)
    rerender(
      <DealDrawer
        deal={SEVILLE_ONE_STOP_DEAL}
        open
        guests={2}
        onClose={onClose}
      />,
    );
    expect(screen.getByText("Vueling")).toBeInTheDocument();
    expect(screen.getByText("1 stop")).toBeInTheDocument();
    expect(screen.getByText("5h 15m flight")).toBeInTheDocument();
    expect(screen.getByText("17:10")).toBeInTheDocument();
    expect(screen.getByText("19:20")).toBeInTheDocument();
    expect(screen.getByText("LON to SVQ")).toBeInTheDocument();
    expect(screen.getByText("SVQ to LON")).toBeInTheDocument();

    // Trap deal (London) surfaces Trap Alert badge + trapReason
    rerender(
      <DealDrawer
        deal={LONDON_TRAP_DEAL}
        open
        guests={2}
        onClose={onClose}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "London, United Kingdom" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Trap Alert")).toBeInTheDocument();
    expect(
      screen.getByText("€19 flight, €240/night hotel. Nice try, London."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("€259").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("€518")).toBeInTheDocument();
  });

  it("renders a Rocco missing-deal fallback when opened with an unavailable deal ID", () => {
    const onClose = vi.fn();
    const { container } = render(
      <DealDrawer deal={null} open onClose={onClose} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Deal not found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This weekend deal is off the board."),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-rocco-pose="pointing"]'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Share Deal" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back to deals" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("contains zero banned AI-slop words or em/en dashes across valid, solo, 1-stop, trap, and missing states", () => {
    const cases: Array<{ deal: WeekendDeal | null; guests: GuestCount }> = [
      { deal: KRAKOW_DEAL, guests: 2 },
      { deal: PORTO_DEAL, guests: 1 },
      { deal: SEVILLE_ONE_STOP_DEAL, guests: 2 },
      { deal: LONDON_TRAP_DEAL, guests: 2 },
      { deal: null, guests: 2 },
    ];
    const onClose = vi.fn();

    for (const { deal, guests } of cases) {
      const { container, unmount } = render(
        <DealDrawer deal={deal} open guests={guests} onClose={onClose} />,
      );
      const text = (container.textContent ?? "").toLowerCase();
      for (const banned of BANNED_COPY_WORDS) {
        expect(text).not.toContain(banned);
      }
      expect(text).not.toContain("—");
      expect(text).not.toContain("–");
      unmount();
    }
  });
});
