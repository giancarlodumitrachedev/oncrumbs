import { describe, expect, it } from "vitest";
import {
  MOCK_AIRPORT_HUBS,
  MOCK_CACHED_AT,
  MOCK_DEALS,
  MOCK_DESTINATIONS,
  MOCK_TRAP_ALERTS,
} from "@/data/mock-deals";
import {
  buildRoccoContentFeed,
  calculateMedian,
  calculateMedianQualityHotelNightEur,
  calculateTrapSeverityRatio,
  compareTrapAlertsBySeverity,
  detectTrap,
  formatRoccoTrapHook,
  formatRoccoValueHook,
  formatTrapHeadline,
  formatTrapReason,
} from "./traps";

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
] as const;

const LONDON_CITY = MOCK_DESTINATIONS.find((c) => c.slug === "london")!;
const ORIGIN_LABELS = Object.fromEntries(
  MOCK_AIRPORT_HUBS.map((hub) => [hub.iata, hub.city]),
);

describe("calculateMedian & calculateMedianQualityHotelNightEur", () => {
  it("computes median for empty, odd, and even arrays without mutating input", () => {
    expect(calculateMedian([])).toBeNull();
    expect(calculateMedian([180])).toBe(180);

    const odd = [315, 195, 240];
    expect(calculateMedian(odd)).toBe(240);
    expect(odd).toEqual([315, 195, 240]);

    expect(calculateMedian([260, 160, 220, 180])).toBe(200);
    expect(calculateMedian([160, 161])).toBe(160.5);

    expect(() => calculateMedian([100, Number.NaN])).toThrow(/finite/);
  });

  it("excludes below-quality-floor hotels so cheap dumps cannot mask hotel traps", () => {
    const result = calculateMedianQualityHotelNightEur([
      // Cheap low-rated hostel & distant airport motel MUST be ignored
      { pricePerNightEur: 45, rating: 6.2, distanceKm: 1.5 },
      { pricePerNightEur: 60, rating: 8.1, distanceKm: 9.4 },
      // Quality-floor hotels (>= 7.5 rating & <= 5 km)
      { pricePerNightEur: 195, rating: 7.7, distanceKm: 3.8 },
      { pricePerNightEur: 240, rating: 8.2, distanceKm: 2.1 },
      { pricePerNightEur: 315, rating: 8.9, distanceKm: 1.1 },
    ]);

    expect(result).toEqual({ medianEur: 240, qualityHotelCount: 3 });

    expect(
      calculateMedianQualityHotelNightEur([
        { pricePerNightEur: 55, rating: 6.8, distanceKm: 2.0 },
        { pricePerNightEur: 190, rating: 8.5, distanceKm: 6.1 },
      ]),
    ).toEqual({ medianEur: null, qualityHotelCount: 0 });

    expect(() =>
      calculateMedianQualityHotelNightEur([
        { pricePerNightEur: 0, rating: 8.0, distanceKm: 1.0 },
      ]),
    ).toThrow(/pricePerNightEur/);
  });
});

describe("calculateTrapSeverityRatio", () => {
  it("computes exact ratios and safeguards €0 or sub-euro promo flights", () => {
    expect(calculateTrapSeverityRatio(19, 240)).toBe(12.63);
    expect(calculateTrapSeverityRatio(29, 215)).toBe(7.41);
    expect(calculateTrapSeverityRatio(40, 160)).toBe(4);
    expect(calculateTrapSeverityRatio(0, 180)).toBe(180);
    expect(calculateTrapSeverityRatio(0.5, 180)).toBe(180);

    expect(() => calculateTrapSeverityRatio(-5, 200)).toThrow(/flightPriceEur/);
    expect(() => calculateTrapSeverityRatio(20, 0)).toThrow(
      /medianHotelNightEur/,
    );
  });
});

describe("detectTrap", () => {
  it("enforces exact flight <= €40 and median quality hotel >= €160/night boundaries", () => {
    const baseInput = {
      originIata: "MIL",
      destCity: LONDON_CITY,
      weekendWindow: "fri-sun" as const,
      departDate: "2027-01-15",
      returnDate: "2027-01-17",
      cachedAt: MOCK_CACHED_AT,
    };

    // Exact boundary passes as trap
    const exactBoundary = detectTrap({
      ...baseInput,
      flightPriceEur: 40,
      hotels: [{ pricePerNightEur: 160, rating: 7.5, distanceKm: 5 }],
    });
    expect(exactBoundary.isTrap).toBe(true);
    expect(exactBoundary.severityRatio).toBe(4);
    expect(exactBoundary.totalSoloWeekendEur).toBe(360);
    expect(exactBoundary.trapAlert?.id).toBe("trap-mil-lon-2027-01-15-fri-sun");

    // €40.01 flight is NOT a cheap-flight trap
    const flightTooExpensive = detectTrap({
      ...baseInput,
      flightPriceEur: 40.01,
      hotels: [{ pricePerNightEur: 240, rating: 8.2, distanceKm: 1.5 }],
    });
    expect(flightTooExpensive.isTrap).toBe(false);
    expect(flightTooExpensive.trapAlert).toBeUndefined();

    // €159.99/night hotel is NOT a brutal hotel trap
    const hotelBelowThreshold = detectTrap({
      ...baseInput,
      flightPriceEur: 19,
      hotels: [{ pricePerNightEur: 159.99, rating: 8.2, distanceKm: 1.5 }],
    });
    expect(hotelBelowThreshold.isTrap).toBe(false);
    expect(hotelBelowThreshold.trapAlert).toBeUndefined();

    // €0 promo flight stays finite and valid
    const freeFlightTrap = detectTrap({
      ...baseInput,
      flightPriceEur: 0,
      hotels: [{ pricePerNightEur: 200, rating: 8.5, distanceKm: 1.0 }],
    });
    expect(freeFlightTrap.isTrap).toBe(true);
    expect(freeFlightTrap.severityRatio).toBe(200);
    expect(freeFlightTrap.totalSoloWeekendEur).toBe(400);
  });

  it("handles 3-night fri-mon stays, zero quality hotels, and date mismatches", () => {
    const threeNightTrap = detectTrap({
      originIata: "MIL",
      destCity: LONDON_CITY,
      weekendWindow: "fri-mon",
      departDate: "2027-01-15",
      returnDate: "2027-01-18",
      flightPriceEur: 25,
      hotels: [
        { pricePerNightEur: 180, rating: 7.8, distanceKm: 2.0 },
        { pricePerNightEur: 220, rating: 8.5, distanceKm: 1.2 },
      ],
      cachedAt: MOCK_CACHED_AT,
    });
    // Median = 200; 3 nights = 600 + 25 = 625
    expect(threeNightTrap.isTrap).toBe(true);
    expect(threeNightTrap.medianHotelNightEur).toBe(200);
    expect(threeNightTrap.totalSoloWeekendEur).toBe(625);
    expect(threeNightTrap.severityRatio).toBe(8);

    const noQualityHotels = detectTrap({
      originIata: "MIL",
      destCity: LONDON_CITY,
      weekendWindow: "fri-sun",
      departDate: "2027-01-15",
      returnDate: "2027-01-17",
      flightPriceEur: 19,
      hotels: [{ pricePerNightEur: 240, rating: 6.4, distanceKm: 1.5 }],
      cachedAt: MOCK_CACHED_AT,
    });
    expect(noQualityHotels).toEqual({
      isTrap: false,
      medianHotelNightEur: null,
      qualityHotelCount: 0,
      severityRatio: null,
      totalSoloWeekendEur: null,
    });

    expect(() =>
      detectTrap({
        originIata: "MIL",
        destCity: LONDON_CITY,
        weekendWindow: "fri-sun",
        departDate: "2027-01-15",
        returnDate: "2027-01-18",
        flightPriceEur: 19,
        hotels: [{ pricePerNightEur: 240, rating: 8.2, distanceKm: 1.5 }],
      }),
    ).toThrow(/requires 2 nights/);
  });

  it("achieves 100% parity with all MOCK_DEALS and MOCK_TRAP_ALERTS fixtures", () => {
    const detectedAlerts = [];

    for (const deal of MOCK_DEALS) {
      const result = detectTrap({
        originIata: deal.originIata,
        destCity: deal.destCity,
        weekendWindow: deal.weekendWindow,
        departDate: deal.departDate,
        returnDate: deal.returnDate,
        flightPriceEur: deal.flight.priceEur,
        hotels: deal.hotels,
        cachedAt: deal.cachedAt,
      });

      expect(result.isTrap).toBe(deal.isTrap);
      if (result.trapAlert) {
        detectedAlerts.push(result.trapAlert);
      }
    }

    const sortedDetected = [...detectedAlerts].sort(compareTrapAlertsBySeverity);
    expect(sortedDetected).toEqual(MOCK_TRAP_ALERTS);
  });
});

describe("buildRoccoContentFeed & copy rules compliance", () => {
  it("ranks worst traps with best same-origin alternatives and cheapest value deals", () => {
    const feed = buildRoccoContentFeed({
      deals: MOCK_DEALS,
      trapAlerts: MOCK_TRAP_ALERTS,
      originLabels: ORIGIN_LABELS,
      maxTopTraps: 5,
      maxTopDeals: 3,
    });

    expect(feed.topTrapAlerts).toHaveLength(2);
    expect(feed.topTrapAlerts[0]?.alert.destCity.slug).toBe("london");
    expect(feed.topTrapAlerts[0]?.alternativeDeal?.destCity.slug).toBe(
      "krakow",
    );
    expect(feed.topTrapAlerts[0]?.hook).toBe(
      "Milan to London: €19 flight, €240/night hotel (€499 solo). Krakow costs €118 total with a 3★ hotel.",
    );

    expect(feed.topTrapAlerts[1]?.alert.destCity.slug).toBe("amsterdam");
    expect(feed.topTrapAlerts[1]?.alternativeDeal?.destCity.slug).toBe(
      "krakow",
    );

    expect(feed.topValueDeals).toHaveLength(3);
    expect(feed.topValueDeals.map((item) => item.deal.destCity.slug)).toEqual([
      "krakow",
      "gdansk",
      "budapest",
    ]);
    expect(feed.topValueDeals[0]?.hook).toBe(
      "Milan to Krakow (Fri to Sun): €34 flight + 3★ hotel €84 = €118 per person.",
    );
  });

  it("handles traps with no same-origin alternative and stays free of banned AI words", () => {
    const soloAlert = MOCK_TRAP_ALERTS[0]!;
    const fallbackHook = formatRoccoTrapHook({
      originLabel: "Milan",
      alert: soloAlert,
      alternativeDeal: null,
    });
    expect(fallbackHook).toBe(
      "Milan to London: €19 flight, €240/night hotel. Real solo weekend total: €499.",
    );

    const allGeneratedStrings = [
      formatTrapHeadline({
        cityName: "London",
        flightPriceEur: 19,
        medianHotelNightEur: 240,
        totalSoloWeekendEur: 499,
      }),
      formatTrapReason({
        cityName: "London",
        flightPriceEur: 19,
        medianHotelNightEur: 240,
      }),
      fallbackHook,
      formatRoccoTrapHook({
        originLabel: "Milan",
        alert: soloAlert,
        alternativeDeal: MOCK_DEALS[0]!,
      }),
      formatRoccoValueHook({
        originLabel: "Milan",
        deal: MOCK_DEALS[0]!,
      }),
    ];

    for (const copy of allGeneratedStrings) {
      const lower = copy.toLowerCase();
      for (const banned of BANNED_COPY_WORDS) {
        expect(lower).not.toContain(banned);
      }
      expect(lower).not.toContain("package");
    }
  });
});
