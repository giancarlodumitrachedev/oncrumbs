import { describe, expect, it } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  formatAirportLocalDateTime,
  formatFlightDuration,
  getDealDrawerBreakdown,
} from "./drawer-format";

const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
)!;
const SEVILLE_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-lon-svq-2027-01-15-fri-mon",
)!;

describe("drawer-format helpers", () => {
  it("formats ISO airport local timestamps deterministically regardless of host timezone", () => {
    expect(formatAirportLocalDateTime("2027-01-15T17:45:00+01:00")).toEqual({
      dateLabel: "Fri, 15 Jan",
      timeLabel: "17:45",
    });
    expect(formatAirportLocalDateTime("2027-01-17T19:30:00+00:00")).toEqual({
      dateLabel: "Sun, 17 Jan",
      timeLabel: "19:30",
    });
    expect(formatAirportLocalDateTime("2027-01-18T19:20:00+01:00")).toEqual({
      dateLabel: "Mon, 18 Jan",
      timeLabel: "19:20",
    });
  });

  it("formats flight durations cleanly across minute-only, whole-hour, and mixed values", () => {
    expect(formatFlightDuration(45)).toBe("45m");
    expect(formatFlightDuration(120)).toBe("2h");
    expect(formatFlightDuration(155)).toBe("2h 35m");
    expect(formatFlightDuration(315)).toBe("5h 15m");
  });

  it("computes exact 2-traveler sharing and 1-solo math plus outbound/return legs", () => {
    const sharing = getDealDrawerBreakdown(PORTO_DEAL, 2);
    expect(sharing.flightPerPersonLabel).toBe("€38");
    expect(sharing.flightGroupTwoLabel).toBe("€76");
    expect(sharing.hotelShareForGuestsLabel).toBe("€104");
    expect(sharing.hotelRoomTotalLabel).toBe("€208");
    expect(sharing.hotelPerNightLabel).toBe("€104");
    expect(sharing.totalPerPersonLabel).toBe("€142");
    expect(sharing.totalGroupLabel).toBe("€284");
    expect(sharing.roomSplitNote).toBe(
      "Splits 1 double room (€208) between 2 travelers.",
    );
    expect(sharing.outboundLeg).toMatchObject({
      label: "Outbound",
      routeLabel: "MIL to OPO",
      dateLabel: "Fri, 15 Jan",
      timeLabel: "17:45",
    });
    expect(sharing.returnLeg).toMatchObject({
      label: "Return",
      routeLabel: "OPO to MIL",
      dateLabel: "Sun, 17 Jan",
      timeLabel: "19:30",
    });
    expect(sharing.durationLabel).toBe("2h 35m");
    expect(sharing.isDirectFlight).toBe(true);
    expect(sharing.stopsLabel).toBe("Direct");

    const solo = getDealDrawerBreakdown(PORTO_DEAL, 1);
    expect(solo.flightPerPersonLabel).toBe("€38");
    expect(solo.hotelShareForGuestsLabel).toBe("€208");
    expect(solo.totalPerPersonLabel).toBe("€246");
    expect(solo.totalGroupLabel).toBe("€246");
    expect(solo.totalPrimarySubline).toBe("1 traveler · 2 nights");
    expect(solo.roomSplitNote).toBe(
      "Sharing 1 room with 2 travelers drops this to €142 per person (€284 for 2).",
    );
  });

  it("handles 1-stop 3-night flights and selectedHotelOverride recalculation", () => {
    const seville = getDealDrawerBreakdown(SEVILLE_DEAL, 2);
    expect(seville.stopsLabel).toBe("1 stop");
    expect(seville.isDirectFlight).toBe(false);
    expect(seville.durationLabel).toBe("5h 15m");
    expect(seville.dates.nights).toBe(3);

    const budgetHotel = PORTO_DEAL.hotels.find((h) => h.tier === "budget")!;
    const withBudget = getDealDrawerBreakdown(PORTO_DEAL, 2, budgetHotel);
    expect(withBudget.hotel.id).toBe(budgetHotel.id);
    expect(withBudget.totalPerPersonEur).toBe(
      PORTO_DEAL.flight.priceEur + budgetHotel.priceTotalEur / 2,
    );
  });
});
