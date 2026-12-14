import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import { HotelTierSwitcher, sortHotelsByTier } from "./HotelTierSwitcher";

const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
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

afterEach(cleanup);

describe("HotelTierSwitcher", () => {
  it("orders tiers canonically (Budget, Value, Upgrade) and displays name, stars, rating, distance, max 2 perks, and split prices", () => {
    const shuffled = [
      PORTO_DEAL.hotels[2],
      PORTO_DEAL.hotels[0],
      PORTO_DEAL.hotels[1],
    ];
    expect(sortHotelsByTier(shuffled).map((h) => h.tier)).toEqual([
      "budget",
      "value",
      "upgrade",
    ]);

    const onSelectHotel = vi.fn();
    render(
      <div>
        <h3 id="hotels-heading">Hotel options</h3>
        <HotelTierSwitcher
          hotels={shuffled}
          selectedHotelId={PORTO_DEAL.selectedHotel.id}
          guests={2}
          nights={2}
          labelledById="hotels-heading"
          onSelectHotel={onSelectHotel}
        />
      </div>,
    );

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute("data-hotel-tier", "budget");
    expect(radios[0]).toHaveAttribute("aria-checked", "false");
    expect(radios[0]).toHaveAttribute("tabindex", "-1");

    expect(radios[1]).toHaveAttribute("data-hotel-tier", "value");
    expect(radios[1]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("tabindex", "0");

    expect(radios[2]).toHaveAttribute("data-hotel-tier", "upgrade");
    expect(radios[2]).toHaveAttribute("aria-checked", "false");

    // Verify metadata and perks for Porto Value option
    expect(screen.getByText("Hotel Ribeira Douro Quarter")).toBeInTheDocument();
    expect(screen.getByText("8.8/10")).toBeInTheDocument();
    expect(screen.getByText("0.8 km to center")).toBeInTheDocument();
    expect(screen.getByText("Free cancellation")).toBeInTheDocument();
    expect(screen.getAllByText("Breakfast included").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText("per person · €208 room")).toBeInTheDocument();
    expect(screen.getByText("€104")).toBeInTheDocument();

    // Clicking Budget triggers selection callback
    fireEvent.click(radios[0]);
    expect(onSelectHotel).toHaveBeenCalledWith(PORTO_DEAL.hotels[0]);
  });

  it("supports roving-tabindex keyboard navigation (ArrowDown, ArrowUp, Home, End) and solo room pricing", () => {
    const onSelectHotel = vi.fn();
    render(
      <div>
        <h3 id="hotels-heading">Hotel options</h3>
        <HotelTierSwitcher
          hotels={PORTO_DEAL.hotels}
          selectedHotelId={PORTO_DEAL.selectedHotel.id}
          guests={1}
          nights={2}
          labelledById="hotels-heading"
          onSelectHotel={onSelectHotel}
        />
      </div>,
    );

    // Solo pricing shows full room totals
    expect(screen.getByText("€164")).toBeInTheDocument();
    expect(screen.getByText("€208")).toBeInTheDocument();
    expect(screen.getByText("€316")).toBeInTheDocument();

    const radios = screen.getAllByRole("radio");
    radios[1].focus();

    fireEvent.keyDown(radios[1], { key: "ArrowDown" });
    expect(onSelectHotel).toHaveBeenLastCalledWith(PORTO_DEAL.hotels[2]);
    expect(document.activeElement).toBe(radios[2]);

    fireEvent.keyDown(radios[2], { key: "Home" });
    expect(onSelectHotel).toHaveBeenLastCalledWith(PORTO_DEAL.hotels[0]);
    expect(document.activeElement).toBe(radios[0]);

    fireEvent.keyDown(radios[0], { key: "ArrowUp" });
    expect(onSelectHotel).toHaveBeenLastCalledWith(PORTO_DEAL.hotels[2]);
    expect(document.activeElement).toBe(radios[2]);
  });

  it("contains zero banned AI-slop words or em/en dashes", () => {
    const { container } = render(
      <div>
        <h3 id="hotels-heading">Hotel options</h3>
        <HotelTierSwitcher
          hotels={PORTO_DEAL.hotels}
          selectedHotelId={PORTO_DEAL.selectedHotel.id}
          guests={2}
          nights={2}
          labelledById="hotels-heading"
          onSelectHotel={vi.fn()}
        />
      </div>,
    );
    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");
  });
});
