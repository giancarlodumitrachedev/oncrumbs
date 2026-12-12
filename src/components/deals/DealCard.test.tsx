import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  DealCard,
  formatDistanceKm,
  formatEur,
  formatFlightStops,
  formatHotelRating,
  getDealCardBreakdown,
} from "@/components/deals";

afterEach(cleanup);

const KRAKOW_DEAL = MOCK_DEALS[0]; // isRoccosPick: true, fri-sun, 2 sharing
const PORTO_DEAL = MOCK_DEALS[1]; // standard deal: Flight €38 + 4★ Hotel €104 = €142 total
const LONDON_TRAP = MOCK_DEALS[5]; // isTrap: true
const SEVILLE_DEAL = MOCK_DEALS[8]; // 1 stop, fri-mon (3 nights)
const VIENNA_DEAL = MOCK_DEALS[11]; // long European hotel name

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

describe("deal formatting helpers (deal-format.ts)", () => {
  it("formats EUR values deterministically for whole and fractional amounts", () => {
    expect(formatEur(0)).toBe("€0");
    expect(formatEur(38)).toBe("€38");
    expect(formatEur(142)).toBe("€142");
    expect(formatEur(104.5)).toBe("€104.50");
    expect(formatEur(1250)).toBe("€1,250");
    expect(formatEur(-7)).toBe("-€7");
  });

  it("formats stops, distance, and hotel rating concisely", () => {
    expect(formatFlightStops(0)).toBe("Direct");
    expect(formatFlightStops(1)).toBe("1 stop");
    expect(formatFlightStops(2)).toBe("2 stops");
    expect(formatDistanceKm(0.8)).toBe("0.8 km");
    expect(formatDistanceKm(1)).toBe("1.0 km");
    expect(formatHotelRating(8.8)).toBe("8.8/10");
    expect(formatHotelRating(9)).toBe("9.0/10");
  });

  it("computes exact SPEC split math for 2 sharing and recalculates for 1 solo", () => {
    const sharing = getDealCardBreakdown(PORTO_DEAL);
    expect(sharing.splitMathText).toBe("Flight €38 + 4★ Hotel €104");
    expect(sharing.totalPriceLabel).toBe("€142 total");
    expect(sharing.totalSubline).toBe("per person · €284 for 2");

    const solo = getDealCardBreakdown(PORTO_DEAL, 1);
    expect(solo.splitMathText).toBe("Flight €38 + 4★ Hotel €208");
    expect(solo.totalPriceLabel).toBe("€246 total");
    expect(solo.totalSubline).toBe("1 traveler · 2 nights");
  });
});

describe("DealCard", () => {
  it("renders all 4 layers with transparent split math, 16:10 photo attributes, and View Deal CTA", () => {
    render(<DealCard deal={PORTO_DEAL} />);

    const img = screen.getByRole("img", { name: "Porto, Portugal" });
    expect(img).toHaveAttribute("width", "800");
    expect(img).toHaveAttribute("height", "500");

    expect(
      screen.getByRole("heading", { level: 3, name: "Porto" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Portugal")).toBeInTheDocument();
    expect(screen.getByText("Fri to Sun")).toBeInTheDocument();
    expect(screen.getByText("15 to 17 Jan")).toBeInTheDocument();
    expect(screen.getByText("Direct")).toBeInTheDocument();

    expect(
      screen.getByLabelText("Flight €38 plus 4-star hotel €104"),
    ).toHaveTextContent("Flight €38 + 4★ Hotel €104");
    expect(screen.getByText("Hotel Ribeira Douro Quarter")).toBeInTheDocument();
    expect(screen.getByText("8.8/10")).toBeInTheDocument();
    expect(screen.getByText("0.8 km to center")).toBeInTheDocument();

    const dataEl = screen.getByText("€142").closest("data");
    expect(dataEl).toHaveAttribute("value", "142");
    expect(dataEl).toHaveTextContent("€142total");
    expect(screen.getByText("per person · €284 for 2")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "View Deal: Porto, €142 total" }),
    ).toHaveTextContent("View Deal");

    expect(screen.queryByText("Rocco's Pick")).not.toBeInTheDocument();
    expect(screen.queryByText("Hotel Trap")).not.toBeInTheDocument();
  });

  it("shows Rocco's Pick badge on top-value picks and Hotel Trap badge on trap deals", () => {
    const { rerender } = render(<DealCard deal={KRAKOW_DEAL} />);
    expect(screen.getByText("Rocco's Pick")).toBeInTheDocument();
    expect(screen.queryByText("Hotel Trap")).not.toBeInTheDocument();

    rerender(<DealCard deal={LONDON_TRAP} />);
    expect(screen.getByText("Hotel Trap")).toBeInTheDocument();
    expect(screen.queryByText("Rocco's Pick")).not.toBeInTheDocument();
  });

  it("dynamically recalculates split math when guests override changes and passes updated deal to onSelect", () => {
    const handleSelect = vi.fn();
    render(<DealCard deal={PORTO_DEAL} guests={1} onSelect={handleSelect} />);

    expect(
      screen.getByLabelText("Flight €38 plus 4-star hotel €208"),
    ).toHaveTextContent("Flight €38 + 4★ Hotel €208");
    expect(screen.getByText("1 traveler · 2 nights")).toBeInTheDocument();

    const cta = screen.getByRole("button", {
      name: "View Deal: Porto, €246 total",
    });
    fireEvent.click(cta);

    expect(handleSelect).toHaveBeenCalledTimes(1);
    expect(handleSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: PORTO_DEAL.id,
        guests: 1,
        totalPerPersonEur: 246,
        totalGroupEur: 246,
      }),
    );
  });

  it("supports href link navigation, loading, disabled, and headingAs props", () => {
    const { rerender } = render(
      <DealCard
        deal={SEVILLE_DEAL}
        href="/?deal=deal-lon-svq-2027-01-15-fri-mon"
        headingAs="h2"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Seville" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 stop")).toBeInTheDocument();
    expect(screen.getByText("Fri to Mon")).toBeInTheDocument();

    const link = screen.getByRole("link", {
      name: "View Deal: Seville, €220 total",
    });
    expect(link).toHaveAttribute(
      "href",
      "/?deal=deal-lon-svq-2027-01-15-fri-mon",
    );

    rerender(<DealCard deal={VIENNA_DEAL} loading />);
    const busyButton = screen.getByRole("button", {
      name: "View Deal: Vienna, €248 total",
    });
    expect(busyButton).toBeDisabled();
    expect(busyButton).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByText("Grand Hotel Palais Schwarzenberg & Residenz Wien"),
    ).toBeInTheDocument();

    rerender(<DealCard deal={VIENNA_DEAL} disabled />);
    expect(
      screen.getByRole("button", { name: "View Deal: Vienna, €248 total" }),
    ).toBeDisabled();
  });

  it("falls back cleanly to an IATA/city surface when the photo fails to load", () => {
    render(<DealCard deal={PORTO_DEAL} />);
    const img = screen.getByRole("img", { name: "Porto, Portugal" });

    fireEvent.error(img);

    expect(
      screen.queryByRole("img", { name: "Porto, Portugal" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("OPO")).toBeInTheDocument();
  });

  it("contains zero banned AI-slop words across all 12 mock deals", () => {
    for (const deal of MOCK_DEALS) {
      const { container, unmount } = render(<DealCard deal={deal} />);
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
