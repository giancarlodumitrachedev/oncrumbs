import { describe, expect, it } from "vitest";
import {
  MOCK_AIRPORT_HUBS,
  MOCK_DEALS,
  MOCK_DESTINATIONS,
  MOCK_TRAP_ALERTS,
} from "./mock-deals";
import {
  getStayNights,
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  TRAP_MAX_FLIGHT_EUR,
  TRAP_MIN_HOTEL_NIGHT_EUR,
  WEEKEND_WINDOW_NIGHTS,
  WeekendDealSchema,
} from "@/types/deal";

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

describe("realistic EU mock dataset (src/data/mock-deals.ts)", () => {
  it("provides 20 unique European airport hubs with MIL, LON, and ROM as launch hubs", () => {
    expect(MOCK_AIRPORT_HUBS).toHaveLength(20);
    const uniqueIatas = new Set(MOCK_AIRPORT_HUBS.map((hub) => hub.iata));
    expect(uniqueIatas.size).toBe(20);

    const launchHubs = MOCK_AIRPORT_HUBS.filter((hub) => hub.isLaunchHub).map(
      (hub) => hub.iata,
    );
    expect(launchHubs).toEqual(["MIL", "LON", "ROM"]);
  });

  it("contains 12 validated routes across Milan, London, and Rome with 12 distinct cities", () => {
    expect(MOCK_DEALS).toHaveLength(12);
    expect(MOCK_DESTINATIONS).toHaveLength(12);

    const byOrigin = {
      MIL: MOCK_DEALS.filter((deal) => deal.originIata === "MIL"),
      LON: MOCK_DEALS.filter((deal) => deal.originIata === "LON"),
      ROM: MOCK_DEALS.filter((deal) => deal.originIata === "ROM"),
    };
    expect(byOrigin.MIL).toHaveLength(6);
    expect(byOrigin.LON).toHaveLength(3);
    expect(byOrigin.ROM).toHaveLength(3);

    const uniqueIds = new Set(MOCK_DEALS.map((deal) => deal.id));
    expect(uniqueIds.size).toBe(12);

    for (const deal of MOCK_DEALS) {
      expect(WeekendDealSchema.safeParse(deal).success).toBe(true);
    }
  });

  it("includes 3 tiered hotels per city meeting quality floors and exact stay pricing", () => {
    for (const deal of MOCK_DEALS) {
      expect(deal.hotels).toHaveLength(3);
      expect(deal.hotels.map((hotel) => hotel.tier)).toEqual([
        "budget",
        "value",
        "upgrade",
      ]);

      const nights = getStayNights(deal.departDate, deal.returnDate);
      expect(nights).toBe(WEEKEND_WINDOW_NIGHTS[deal.weekendWindow]);

      for (const hotel of deal.hotels) {
        expect(hotel.citySlug).toBe(deal.destCity.slug);
        expect(hotel.rating).toBeGreaterThanOrEqual(QUALITY_FLOOR_MIN_RATING);
        expect(hotel.distanceKm).toBeLessThanOrEqual(
          QUALITY_FLOOR_MAX_DISTANCE_KM,
        );
        expect(hotel.priceTotalEur).toBe(hotel.pricePerNightEur * nights);
      }

      expect(deal.hotels[0].pricePerNightEur).toBeLessThan(
        deal.hotels[1].pricePerNightEur,
      );
      expect(deal.hotels[1].pricePerNightEur).toBeLessThan(
        deal.hotels[2].pricePerNightEur,
      );
      expect(deal.selectedHotel.id).toBe(deal.hotels[1].id);
    }
  });

  it("computes exact total-cost math and SPEC Value Score for every route", () => {
    for (const deal of MOCK_DEALS) {
      const expectedPerPerson =
        deal.flight.priceEur + deal.selectedHotel.priceTotalEur / deal.guests;
      const expectedGroup =
        deal.flight.priceEur * deal.guests + deal.selectedHotel.priceTotalEur;

      expect(deal.totalPerPersonEur).toBe(expectedPerPerson);
      expect(deal.totalGroupEur).toBe(expectedGroup);

      const stopPenalty = deal.flight.stops > 0 ? 45 : 0;
      const distancePenalty =
        deal.selectedHotel.distanceKm > 3
          ? (deal.selectedHotel.distanceKm - 3) * 8
          : 0;
      const ratingBonus = deal.selectedHotel.rating >= 8.5 ? 10 : 0;
      const expectedValueScore =
        expectedPerPerson + stopPenalty + distancePenalty - ratingBonus;

      expect(deal.valueScore).toBe(expectedValueScore);
    }
  });

  it("flags exactly 2 realistic hotel-trap cities (London and Amsterdam) matching SPEC thresholds", () => {
    const trapDeals = MOCK_DEALS.filter((deal) => deal.isTrap);
    expect(trapDeals).toHaveLength(2);
    expect(trapDeals.map((deal) => deal.destCity.slug).sort()).toEqual([
      "amsterdam",
      "london",
    ]);

    for (const deal of MOCK_DEALS) {
      const sortedNightly = [...deal.hotels]
        .map((hotel) => hotel.pricePerNightEur)
        .sort((a, b) => a - b);
      const medianNightly = sortedNightly[1];
      const meetsTrapRule =
        deal.flight.priceEur <= TRAP_MAX_FLIGHT_EUR &&
        medianNightly >= TRAP_MIN_HOTEL_NIGHT_EUR;

      expect(deal.isTrap).toBe(meetsTrapRule);
    }

    expect(MOCK_TRAP_ALERTS).toHaveLength(2);
    for (const alert of MOCK_TRAP_ALERTS) {
      const nights = WEEKEND_WINDOW_NIGHTS[alert.weekendWindow];
      expect(alert.totalSoloWeekendEur).toBe(
        alert.flightPriceEur + alert.medianHotelNightEur * nights,
      );
      expect(alert.severityRatio).toBeCloseTo(
        alert.medianHotelNightEur / alert.flightPriceEur,
        2,
      );
    }
  });

  it("assigns Rocco's Pick strictly to the best-value non-trap deal per origin", () => {
    for (const origin of ["MIL", "LON", "ROM"] as const) {
      const originDeals = MOCK_DEALS.filter(
        (deal) => deal.originIata === origin,
      );
      const picks = originDeals.filter((deal) => deal.isRoccosPick);
      expect(picks).toHaveLength(1);
      expect(picks[0].isTrap).toBe(false);

      const lowestNonTrapScore = Math.min(
        ...originDeals
          .filter((deal) => !deal.isTrap)
          .map((deal) => deal.valueScore),
      );
      expect(picks[0].valueScore).toBe(lowestNonTrapScore);
    }
  });

  it("keeps flight and hotel handoff partners strictly independent", () => {
    for (const deal of MOCK_DEALS) {
      const flightHost = new URL(deal.flight.affiliateUrl).hostname;
      for (const hotel of deal.hotels) {
        const hotelHost = new URL(hotel.affiliateUrl).hostname;
        expect(hotelHost).not.toBe(flightHost);
      }
    }
  });

  it("contains zero banned AI-slop words across all user-visible fixture copy", () => {
    const visibleStrings: string[] = [];

    for (const deal of MOCK_DEALS) {
      if (deal.trapReason) visibleStrings.push(deal.trapReason);
      for (const hotel of deal.hotels) {
        visibleStrings.push(hotel.name, ...hotel.perks);
      }
    }
    for (const alert of MOCK_TRAP_ALERTS) {
      visibleStrings.push(alert.headline);
    }

    for (const text of visibleStrings) {
      const lower = text.toLowerCase();
      for (const banned of BANNED_COPY_WORDS) {
        expect(lower).not.toContain(banned);
      }
    }
  });
});
