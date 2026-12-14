import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
import { DealDrawer, findDealCardTrigger } from "./index";

const KRAKOW_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-krk-2027-01-15-fri-sun",
)!;
const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
)!;
const LONDON_TRAP_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-lon-2027-01-15-fri-sun",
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
    showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    });

    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;
  });

  afterEach(cleanup);

  it("opens from a DealCard click, renders exact split math and EU notice, closes on Escape, and restores focus to the card button", () => {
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

    expect(
      screen.getByRole("heading", { level: 2, name: "Porto, Portugal" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Milan (MIL) to Porto (OPO)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Fri to Sun, 15 to 17 Jan"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Two separate bookings"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "You book flight and hotel separately with each partner. OnCrumbs compares prices and does not sell packages.",
      ),
    ).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: "Close deal details" });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(closeSpy).toHaveBeenCalled();
    expect(dialog).not.toHaveAttribute("open");
    expect(document.activeElement).toBe(cardButton);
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

  it("recalculates totals for 1 solo traveler, renders Rocco's Pick / Hotel Trap badges, and supports extension slots", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <DealDrawer
        deal={KRAKOW_DEAL}
        open
        guests={1}
        onClose={onClose}
        headerActions={<button type="button">Share</button>}
        footer={<p>Footer slot</p>}
      />,
    );

    // Krakow solo: €34 flight + €168 hotel = €202 total
    expect(screen.getByText("€202")).toBeInTheDocument();
    expect(screen.getByText("1 traveler · 2 nights")).toBeInTheDocument();
    expect(screen.getByText("Rocco's Pick")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(screen.getByText("Footer slot")).toBeInTheDocument();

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
    expect(screen.getByText("Hotel Trap")).toBeInTheDocument();
    expect(screen.getByText("€259")).toBeInTheDocument();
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

    fireEvent.click(screen.getByRole("button", { name: "Back to deals" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("contains zero banned AI-slop words or em/en dashes across valid, trap, and missing states", () => {
    const states: Array<WeekendDeal | null> = [
      KRAKOW_DEAL,
      LONDON_TRAP_DEAL,
      null,
    ];
    const onClose = vi.fn();

    for (const deal of states) {
      const { container, unmount } = render(
        <DealDrawer deal={deal} open onClose={onClose} />,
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
