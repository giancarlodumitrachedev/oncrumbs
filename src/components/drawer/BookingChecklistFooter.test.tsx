import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  BookingChecklistFooter,
  resetBookingChecklistSession,
} from "./BookingChecklistFooter";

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

beforeEach(() => {
  resetBookingChecklistSession();
});

afterEach(() => {
  cleanup();
  resetBookingChecklistSession();
});

describe("BookingChecklistFooter", () => {
  it("renders Step 1 and Step 2 partner links with sponsored rel, exact totals, and EU independent-booking note", () => {
    const { rerender } = render(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={PORTO_DEAL.selectedHotel}
        guests={2}
      />,
    );

    const step1 = screen.getByRole("link", {
      name: /Step 1: Book Flight \(€76 for 2 on Aviasales\) \(opens in new tab\)/i,
    });
    const step2 = screen.getByRole("link", {
      name: /Step 2: Lock Hotel \(€208 room on Booking\.com\) \(opens in new tab\)/i,
    });

    expect(screen.getByText("€142/person · €284 for 2")).toBeInTheDocument();
    expect(step1).toHaveAttribute("href", PORTO_DEAL.flight.affiliateUrl);
    expect(step1).toHaveAttribute("target", "_blank");
    expect(step1).toHaveAttribute("rel", "noopener noreferrer sponsored");
    expect(step1).toHaveAttribute("data-step-opened", "false");

    expect(step2).toHaveAttribute("href", PORTO_DEAL.selectedHotel.affiliateUrl);
    expect(step2).toHaveAttribute("target", "_blank");
    expect(step2).toHaveAttribute("rel", "noopener noreferrer sponsored");
    expect(step2).toHaveAttribute("data-step-opened", "false");

    expect(
      screen.getByText(
        "2 separate partner bookings. €0 OnCrumbs markup. Not a travel package.",
      ),
    ).toBeInTheDocument();

    // Solo mode reflects 1 ticket (€38) and full room (€208)
    rerender(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={PORTO_DEAL.selectedHotel}
        guests={1}
      />,
    );
    expect(screen.getByText("€246 total")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /Step 1: Book Flight \(€38 on Aviasales\) \(opens in new tab\)/i,
      }),
    ).toBeInTheDocument();
  });

  it("marks steps as Opened in new tab in session state, persists across remount, and tracks hotel changes by hotel id", () => {
    const onStepOpened = vi.fn();
    const { unmount } = render(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={PORTO_DEAL.selectedHotel}
        guests={2}
        onStepOpened={onStepOpened}
      />,
    );

    const step1 = screen.getByRole("link", {
      name: /Step 1: Book Flight \(€76 for 2 on Aviasales\)/i,
    });
    fireEvent.click(step1);

    expect(step1).toHaveAttribute("data-step-opened", "true");
    expect(screen.getByText("Opened in new tab")).toBeInTheDocument();
    expect(
      screen.getByText("Flight opened in new tab on Aviasales."),
    ).toBeInTheDocument();
    expect(onStepOpened).toHaveBeenCalledWith("flight", PORTO_DEAL.flight.id);

    const step2 = screen.getByRole("link", {
      name: /Step 2: Lock Hotel \(€208 room on Booking\.com\)/i,
    });
    fireEvent.click(step2);
    expect(step2).toHaveAttribute("data-step-opened", "true");
    expect(screen.getAllByText("Opened in new tab")).toHaveLength(2);
    expect(onStepOpened).toHaveBeenCalledWith(
      "hotel",
      PORTO_DEAL.selectedHotel.id,
    );

    // Remounting preserves session state for same flight + hotel
    unmount();
    const budgetHotel = PORTO_DEAL.hotels[0];
    const { rerender } = render(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={PORTO_DEAL.selectedHotel}
        guests={2}
      />,
    );
    expect(screen.getAllByText("Opened in new tab")).toHaveLength(2);

    // Switching to another hotel tier keeps Step 1 opened while resetting Step 2 for the new hotel
    rerender(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={budgetHotel}
        guests={2}
      />,
    );
    expect(
      screen.getByRole("link", {
        name: /Step 1: Book Flight \(€76 for 2 on Aviasales\)/i,
      }),
    ).toHaveAttribute("data-step-opened", "true");
    expect(
      screen.getByRole("link", {
        name: /Step 2: Lock Hotel \(€164 room on Booking\.com\)/i,
      }),
    ).toHaveAttribute("data-step-opened", "false");
    expect(screen.getByText("€120/person · €240 for 2")).toBeInTheDocument();
  });

  it("contains zero banned AI-slop words or em/en dashes", () => {
    const { container } = render(
      <BookingChecklistFooter
        flight={PORTO_DEAL.flight}
        hotel={PORTO_DEAL.selectedHotel}
        guests={2}
      />,
    );
    fireEvent.click(
      screen.getByRole("link", { name: /Step 1: Book Flight/i }),
    );
    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");
  });
});
