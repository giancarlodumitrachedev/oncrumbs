import { describe, expect, it } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  applyRoccosPick,
  applyRoccosPickByOrigin,
  calculateDealTotals,
  calculateValueScore,
  DEFAULT_SCORING_CONFIG,
  evaluateHotelQualityFloor,
  filterHotelsByQualityFloor,
  meetsQualityFloor,
  roundEur,
  scoreDeal,
  selectRoccosPickId,
  type RoccosPickCandidate,
} from "./scoring";

describe("calculateDealTotals", () => {
  it("computes exact 2-sharing 50/50 room split and solo full-room totals", () => {
    expect(
      calculateDealTotals({
        flightPriceEur: 38,
        hotelTotalEur: 208,
        guests: 2,
      }),
    ).toEqual({
      flightEur: 38,
      perPersonHotelEur: 104,
      totalPerPersonEur: 142,
      totalGroupEur: 284,
    });

    expect(
      calculateDealTotals({
        flightPriceEur: 38,
        hotelTotalEur: 208,
        guests: 1,
      }),
    ).toEqual({
      flightEur: 38,
      perPersonHotelEur: 208,
      totalPerPersonEur: 246,
      totalGroupEur: 246,
    });
  });

  it("handles odd room totals, cents, and €0 promo flights cleanly", () => {
    expect(
      calculateDealTotals({
        flightPriceEur: 35,
        hotelTotalEur: 135,
        guests: 2,
      }),
    ).toEqual({
      flightEur: 35,
      perPersonHotelEur: 67.5,
      totalPerPersonEur: 102.5,
      totalGroupEur: 205,
    });

    expect(
      calculateDealTotals({
        flightPriceEur: 0,
        hotelTotalEur: 120.55,
        guests: 2,
      }),
    ).toEqual({
      flightEur: 0,
      perPersonHotelEur: 60.28,
      totalPerPersonEur: 60.28,
      totalGroupEur: 120.55,
    });

    expect(roundEur(1.005)).toBe(1.01);
  });

  it("rejects invalid flight prices, hotel prices, or traveler counts", () => {
    expect(() =>
      calculateDealTotals({ flightPriceEur: -1, hotelTotalEur: 100, guests: 2 }),
    ).toThrow(/flightPriceEur/);

    expect(() =>
      calculateDealTotals({ flightPriceEur: 20, hotelTotalEur: 0, guests: 2 }),
    ).toThrow(/hotelTotalEur/);

    expect(() =>
      calculateDealTotals({
        flightPriceEur: Number.NaN,
        hotelTotalEur: 100,
        guests: 2,
      }),
    ).toThrow(/flightPriceEur/);

    expect(() =>
      calculateDealTotals({
        flightPriceEur: 20,
        hotelTotalEur: 100,
        guests: 3 as unknown as 1 | 2,
      }),
    ).toThrow(/guests/);
  });
});

describe("quality floor enforcement", () => {
  it("enforces exact >= 7.5 rating and <= 5 km boundaries by default", () => {
    expect(
      evaluateHotelQualityFloor({ rating: 7.5, distanceKm: 5 }),
    ).toEqual({
      meetsQualityFloor: true,
      passesFilter: true,
      violations: [],
    });

    expect(
      evaluateHotelQualityFloor({ rating: 7.49, distanceKm: 1.2 }),
    ).toEqual({
      meetsQualityFloor: false,
      passesFilter: false,
      violations: ["rating_below_floor"],
    });

    expect(
      evaluateHotelQualityFloor({ rating: 8.6, distanceKm: 5.01 }),
    ).toEqual({
      meetsQualityFloor: false,
      passesFilter: false,
      violations: ["distance_above_floor"],
    });

    expect(
      evaluateHotelQualityFloor({ rating: 6.4, distanceKm: 8.5 }),
    ).toEqual({
      meetsQualityFloor: false,
      passesFilter: false,
      violations: ["rating_below_floor", "distance_above_floor"],
    });

    expect(meetsQualityFloor({ rating: 7.5, distanceKm: 5 })).toBe(true);
    expect(meetsQualityFloor({ rating: 7.4, distanceKm: 5 })).toBe(false);
  });

  it("allows below-floor stays only when extremeBudget is opted in", () => {
    const hotels = [
      { id: "clean", rating: 8.4, distanceKm: 1.5 },
      { id: "low-rating", rating: 6.8, distanceKm: 1.2 },
      { id: "far-away", rating: 8.1, distanceKm: 7.5 },
      { id: "both-bad", rating: 6.1, distanceKm: 9.2 },
    ];

    expect(filterHotelsByQualityFloor(hotels).map((h) => h.id)).toEqual([
      "clean",
    ]);

    expect(
      filterHotelsByQualityFloor(hotels, { extremeBudget: true }).map(
        (h) => h.id,
      ),
    ).toEqual(["clean", "low-rating", "far-away", "both-bad"]);

    expect(
      filterHotelsByQualityFloor(hotels, {
        extremeBudget: true,
        maxDistanceKm: 3,
      }).map((h) => h.id),
    ).toEqual(["clean", "low-rating"]);
  });

  it("throws on out-of-range rating or negative distance", () => {
    expect(() =>
      evaluateHotelQualityFloor({ rating: -0.1, distanceKm: 1 }),
    ).toThrow(/hotel\.rating/);
    expect(() =>
      evaluateHotelQualityFloor({ rating: 10.1, distanceKm: 1 }),
    ).toThrow(/hotel\.rating/);
    expect(() =>
      evaluateHotelQualityFloor({ rating: 8, distanceKm: -0.5 }),
    ).toThrow(/hotel\.distanceKm/);
  });
});

describe("scoreDeal & calculateValueScore", () => {
  it("applies the exact SPEC formula across stops, distance, and rating boundaries", () => {
    // Baseline: direct, <= 3 km, rating 7.5..8.49 -> no penalties/bonuses
    const baseline = scoreDeal({
      flight: { priceEur: 40, stops: 0 },
      hotel: { priceTotalEur: 200, rating: 8.49, distanceKm: 3 },
      guests: 2,
    });
    expect(baseline).toEqual({
      flightEur: 40,
      perPersonHotelEur: 100,
      totalPerPersonEur: 140,
      totalGroupEur: 280,
      directFlightBonusEur: 0,
      layoverPenaltyEur: 0,
      distancePenaltyEur: 0,
      highRatingBonusEur: 0,
      valueScore: 140,
      meetsQualityFloor: true,
      qualityFloorViolations: [],
    });

    // High rating bonus boundary (rating >= 8.5 -> -10)
    expect(
      calculateValueScore({
        flight: { priceEur: 40, stops: 0 },
        hotel: { priceTotalEur: 200, rating: 8.5, distanceKm: 3 },
        guests: 2,
      }),
    ).toBe(130);

    // Layover penalty (stops > 0 -> +45, direct saves €45)
    const directScore = calculateValueScore({
      flight: { priceEur: 40, stops: 0 },
      hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1.5 },
      guests: 2,
    });
    const oneStopScore = calculateValueScore({
      flight: { priceEur: 40, stops: 1 },
      hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1.5 },
      guests: 2,
    });
    const twoStopScore = calculateValueScore({
      flight: { priceEur: 40, stops: 2 },
      hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1.5 },
      guests: 2,
    });
    expect(oneStopScore - directScore).toBe(DEFAULT_SCORING_CONFIG.layoverPenaltyEur);
    expect(twoStopScore).toBe(oneStopScore);

    // Distance penalty ((distanceKm - 3) * 8 when distanceKm > 3)
    const combined = scoreDeal({
      flight: { priceEur: 50, stops: 1 },
      hotel: { priceTotalEur: 220, rating: 8.8, distanceKm: 4.5 },
      guests: 2,
    });
    // totalPerPerson = 50 + 110 = 160; +45 (stops) +12 ((4.5 - 3) * 8) -10 (rating >= 8.5) = 207
    expect(combined.layoverPenaltyEur).toBe(45);
    expect(combined.distancePenaltyEur).toBe(12);
    expect(combined.highRatingBonusEur).toBe(10);
    expect(combined.valueScore).toBe(207);
    expect(combined.meetsQualityFloor).toBe(true);
  });

  it("supports optional directFlightBonusEur config override and validates stops", () => {
    const withDirectBonus = scoreDeal(
      {
        flight: { priceEur: 40, stops: 0 },
        hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1 },
        guests: 2,
      },
      { directFlightBonusEur: 15 },
    );
    expect(withDirectBonus.directFlightBonusEur).toBe(15);
    expect(withDirectBonus.valueScore).toBe(125);

    expect(() =>
      scoreDeal({
        flight: { priceEur: 40, stops: -1 },
        hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1 },
        guests: 2,
      }),
    ).toThrow(/flight\.stops/);

    expect(() =>
      scoreDeal({
        flight: { priceEur: 40, stops: 1.5 },
        hotel: { priceTotalEur: 200, rating: 8.0, distanceKm: 1 },
        guests: 2,
      }),
    ).toThrow(/flight\.stops/);
  });

  it("matches every single fixture deal in MOCK_DEALS with 100% numeric parity", () => {
    for (const deal of MOCK_DEALS) {
      const scored = scoreDeal({
        flight: deal.flight,
        hotel: deal.selectedHotel,
        guests: deal.guests,
      });

      expect(scored.totalPerPersonEur).toBe(deal.totalPerPersonEur);
      expect(scored.totalGroupEur).toBe(deal.totalGroupEur);
      expect(scored.valueScore).toBe(deal.valueScore);
    }

    const withPicks = applyRoccosPickByOrigin(
      MOCK_DEALS.map((deal) => ({ ...deal, isRoccosPick: false })),
    );
    for (const [index, deal] of MOCK_DEALS.entries()) {
      expect(withPicks[index]?.isRoccosPick).toBe(deal.isRoccosPick);
    }
  });
});

describe("isRoccosPick selection", () => {
  function makeCandidate(
    overrides: Partial<RoccosPickCandidate> & { id: string },
  ): RoccosPickCandidate & { isRoccosPick: boolean } {
    return {
      valueScore: 140,
      totalPerPersonEur: 140,
      isTrap: false,
      isRoccosPick: false,
      flight: { stops: 0 },
      selectedHotel: { rating: 8.5, distanceKm: 1.0 },
      ...overrides,
    };
  }

  it("excludes traps and below-quality-floor deals even if they score lower", () => {
    const candidates = [
      makeCandidate({ id: "trap-cheap", valueScore: 95, isTrap: true }),
      makeCandidate({
        id: "low-rating",
        valueScore: 98,
        selectedHotel: { rating: 7.2, distanceKm: 1.0 },
      }),
      makeCandidate({
        id: "too-far",
        valueScore: 99,
        selectedHotel: { rating: 8.6, distanceKm: 6.2 },
      }),
      makeCandidate({ id: "winner", valueScore: 118 }),
      makeCandidate({ id: "runner-up", valueScore: 132 }),
    ];

    expect(selectRoccosPickId(candidates)).toBe("winner");

    const updated = applyRoccosPick(candidates);
    expect(updated.filter((d) => d.isRoccosPick).map((d) => d.id)).toEqual([
      "winner",
    ]);
    // Pure immutability check: original objects untouched
    expect(candidates.every((d) => d.isRoccosPick === false)).toBe(true);
  });

  it("returns null and marks zero winners when no deal qualifies", () => {
    expect(selectRoccosPickId([])).toBeNull();

    const disqualified = [
      makeCandidate({ id: "trap", isTrap: true, valueScore: 100 }),
      makeCandidate({
        id: "poor-hotel",
        selectedHotel: { rating: 6.5, distanceKm: 2 },
        valueScore: 110,
      }),
    ];
    expect(selectRoccosPickId(disqualified)).toBeNull();
    expect(
      applyRoccosPick(disqualified).every((d) => d.isRoccosPick === false),
    ).toBe(true);
  });

  it("breaks equal valueScore ties deterministically (direct -> total -> rating -> distance -> id)", () => {
    // Direct flight beats 1-stop on equal score
    expect(
      selectRoccosPickId([
        makeCandidate({
          id: "a-layover",
          valueScore: 140,
          totalPerPersonEur: 95,
          flight: { stops: 1 },
        }),
        makeCandidate({
          id: "z-direct",
          valueScore: 140,
          totalPerPersonEur: 140,
          flight: { stops: 0 },
        }),
      ]),
    ).toBe("z-direct");

    // Lower totalPerPersonEur wins on equal score & stops
    expect(
      selectRoccosPickId([
        makeCandidate({
          id: "a-pricy",
          valueScore: 140,
          totalPerPersonEur: 150,
          selectedHotel: { rating: 9.0, distanceKm: 1.0 },
        }),
        makeCandidate({
          id: "b-cheaper",
          valueScore: 140,
          totalPerPersonEur: 140,
          selectedHotel: { rating: 8.2, distanceKm: 1.0 },
        }),
      ]),
    ).toBe("b-cheaper");

    // Higher hotel rating wins when score, stops, and total match
    expect(
      selectRoccosPickId([
        makeCandidate({
          id: "a-lower-rating",
          valueScore: 140,
          totalPerPersonEur: 140,
          selectedHotel: { rating: 8.1, distanceKm: 0.5 },
        }),
        makeCandidate({
          id: "b-higher-rating",
          valueScore: 140,
          totalPerPersonEur: 140,
          selectedHotel: { rating: 8.4, distanceKm: 2.0 },
        }),
      ]),
    ).toBe("b-higher-rating");

    // Closer distance wins when score, stops, total, and rating match
    expect(
      selectRoccosPickId([
        makeCandidate({
          id: "a-farther",
          valueScore: 140,
          totalPerPersonEur: 140,
          selectedHotel: { rating: 8.6, distanceKm: 2.4 },
        }),
        makeCandidate({
          id: "b-closer",
          valueScore: 140,
          totalPerPersonEur: 140,
          selectedHotel: { rating: 8.6, distanceKm: 0.7 },
        }),
      ]),
    ).toBe("b-closer");

    // Lexicographical id fallback when everything else matches
    expect(
      selectRoccosPickId([
        makeCandidate({ id: "deal-porto", valueScore: 140 }),
        makeCandidate({ id: "deal-krakow", valueScore: 140 }),
      ]),
    ).toBe("deal-krakow");
  });
});
