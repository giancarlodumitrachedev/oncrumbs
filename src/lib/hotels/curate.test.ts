import { describe, expect, it } from "vitest";
import type { HotelRateRecord } from "@/lib/providers/hotels";
import { HotelOfferSchema, type CityDestination } from "@/types/deal";
import {
  buildHotelOfferId,
  calculateDistanceKm,
  calculateHotelValueScore,
  curateWeekendHotels,
  extractHotelPerks,
  toCachedHotelRow,
  type CurateHotelCandidate,
} from "./curate";

const KRAKOW: CityDestination = {
  slug: "krakow",
  name: "Krakow",
  country: "Poland",
  iata: "KRK",
  imageUrl: "/images/cities/krakow.jpg",
  centerLat: 50.0647,
  centerLng: 19.945,
  avgWeekendTotalEur: 145,
};

const PORTO: CityDestination = {
  slug: "porto",
  name: "Porto",
  country: "Portugal",
  iata: "OPO",
  imageUrl: "/images/cities/porto.jpg",
  centerLat: 41.1579,
  centerLng: -8.6291,
  avgWeekendTotalEur: 175,
};

const FIXED_FOUND_AT = "2026-12-16T09:00:00.000Z";

function makeRate(
  overrides: Partial<CurateHotelCandidate> & {
    providerHotelId: string;
    name: string;
    priceTotalEur: number;
  },
): CurateHotelCandidate {
  const nights = overrides.nights ?? 2;
  return {
    provider: "liteapi",
    partnerName: "Booking.com",
    stars: 3,
    rating: 8.4,
    reviewCount: 420,
    latitude: 50.0647,
    longitude: 19.945,
    pricePerNightEur: Math.round((overrides.priceTotalEur / nights) * 100) / 100,
    nights,
    amenities: ["wifi"],
    ...overrides,
  };
}

describe("Hotel quality-floor curator and top-3 tier selector", () => {
  it("computes accurate Haversine center distances and rejects invalid coordinates", () => {
    expect(
      calculateDistanceKm(
        { lat: PORTO.centerLat, lng: PORTO.centerLng },
        { lat: PORTO.centerLat, lng: PORTO.centerLng },
      ),
    ).toBe(0);

    // Porto center -> Ribeira waterfront (~2.33 km)
    const portoRibeiraKm = calculateDistanceKm(
      { lat: PORTO.centerLat, lng: PORTO.centerLng },
      { lat: 41.1408, lng: -8.613 },
    );
    expect(portoRibeiraKm).toBeGreaterThan(2.0);
    expect(portoRibeiraKm).toBeLessThan(2.6);

    // ~1 degree of latitude is ~111.19 km
    const oneDegLatKm = calculateDistanceKm({ lat: 48, lng: 16 }, { lat: 49, lng: 16 });
    expect(oneDegLatKm).toBeGreaterThan(110.5);
    expect(oneDegLatKm).toBeLessThan(112.0);

    expect(() =>
      calculateDistanceKm({ lat: 95, lng: 0 }, { lat: 50, lng: 19 }),
    ).toThrow();
    expect(() =>
      calculateDistanceKm({ lat: 50, lng: 19 }, { lat: 50, lng: 190 }),
    ).toThrow();
  });

  it("extracts 1 to 2 concise, deduplicated, banned-word-free perks with honest fallbacks", () => {
    expect(
      extractHotelPerks({
        freeCancellation: true,
        boardName: "Breakfast included",
        amenities: ["free_cancellation", "breakfast", "wifi", "pool", "spa"],
        distanceKm: 0.6,
      }),
    ).toEqual(["Free cancellation", "Breakfast included"]);

    expect(
      extractHotelPerks({
        freeCancellation: false,
        boardName: "Half board",
        amenities: ["late_checkout", "24_hour_front_desk", "wifi"],
        distanceKm: 1.8,
      }),
    ).toEqual(["Half board", "Late check-out"]);

    expect(
      extractHotelPerks({
        amenities: ["airport_shuttle", "rooftop", "parking"],
        distanceKm: 2.2,
      }),
    ).toEqual(["Airport shuttle", "Rooftop terrace"]);

    // Honest fallbacks when provider returns zero amenities
    expect(extractHotelPerks({ amenities: [], distanceKm: 0.8 })).toEqual([
      "Central location",
    ]);
    expect(extractHotelPerks({ amenities: [], distanceKm: 2.1 })).toEqual([
      "Near city center",
    ]);
    expect(
      extractHotelPerks({ amenities: [], distanceKm: 3.4, taxesIncluded: true }),
    ).toEqual(["Taxes included"]);
    expect(
      extractHotelPerks({
        amenities: [],
        distanceKm: 4.1,
        boardName: "Room only",
      }),
    ).toEqual(["Room only"]);
    expect(extractHotelPerks({ amenities: [], distanceKm: 4.5 })).toEqual([
      "Standard room",
    ]);
  });

  it("enforces the >= 7.5 rating and <= 5 km quality floor strictly by default", () => {
    const rates: CurateHotelCandidate[] = [
      // Exact floor boundary: 7.5 rating and 5.0 km -> PASS
      makeRate({
        providerHotelId: "h_edge_pass",
        name: "Edge Pass Hotel",
        rating: 7.5,
        latitude: undefined,
        longitude: undefined,
        distanceKm: 5.0,
        priceTotalEur: 140,
      }),
      // Rating 7.4 -> REJECT
      makeRate({
        providerHotelId: "h_low_rating",
        name: "Budget Motel 7.4",
        rating: 7.4,
        distanceKm: 1.0,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 90,
      }),
      // Distance 5.1 km (~0.06 deg north of Krakow center ~6.67 km) -> REJECT
      makeRate({
        providerHotelId: "h_far",
        name: "Suburban Ring Hotel",
        rating: 9.0,
        latitude: 50.1247,
        longitude: 19.945,
        priceTotalEur: 110,
      }),
      // Missing coordinates -> REJECT
      makeRate({
        providerHotelId: "h_no_coords",
        name: "No Location Inn",
        rating: 8.8,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 120,
      }),
      // Missing rating -> REJECT
      makeRate({
        providerHotelId: "h_no_rating",
        name: "Unrated Stay",
        rating: undefined,
        priceTotalEur: 125,
      }),
      // Invalid price -> REJECT
      makeRate({
        providerHotelId: "h_bad_price",
        name: "Broken Rate",
        priceTotalEur: 0,
      }),
    ];

    const result = curateWeekendHotels(rates, {
      city: KRAKOW,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      guests: 2,
      foundAt: FIXED_FOUND_AT,
    });

    expect(result.usedExtremeBudgetFallback).toBe(false);
    expect(result.qualityPoolCount).toBe(1);
    expect(result.offers).toHaveLength(1);
    expect(result.offers[0].name).toBe("Edge Pass Hotel");
    expect(result.offers[0].tier).toBe("value");
    expect(result.selectedOffer?.id).toBe(result.offers[0].id);
    expect(result.stats.rejected).toEqual({
      invalidPriceOrName: 1,
      missingCoordinates: 1,
      missingRating: 1,
      belowQualityFloor: 2,
      invalidOffer: 0,
    });
  });

  it("supports Extreme Budget automatic fallback and explicit Extreme Budget mode with accurate meetsQualityFloor flags", () => {
    const lowTierOnly: CurateHotelCandidate[] = [
      makeRate({
        providerHotelId: "eb_1",
        name: "Hostel Station Basic",
        rating: 6.9,
        stars: 2,
        distanceKm: 1.5,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 84,
      }),
      makeRate({
        providerHotelId: "eb_2",
        name: "Airport Express Inn",
        rating: 7.8,
        stars: 3,
        distanceKm: 7.2,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 108,
      }),
    ];

    // Strict mode (default): returns 0 offers
    const strict = curateWeekendHotels(lowTierOnly, {
      city: KRAKOW,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      guests: 2,
      foundAt: FIXED_FOUND_AT,
    });
    expect(strict.offers).toEqual([]);
    expect(strict.selectedOffer).toBeNull();
    expect(strict.usedExtremeBudgetFallback).toBe(false);

    // Fallback flag enabled: returns extreme-budget candidates clearly flagged
    const fallback = curateWeekendHotels(lowTierOnly, {
      city: KRAKOW,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      guests: 2,
      allowExtremeBudgetFallback: true,
      foundAt: FIXED_FOUND_AT,
    });
    expect(fallback.usedExtremeBudgetFallback).toBe(true);
    expect(fallback.qualityPoolCount).toBe(0);
    expect(fallback.hotels).toHaveLength(2);
    expect(fallback.hotels.every((h) => !h.meetsQualityFloor)).toBe(true);
    expect(fallback.hotels[0].qualityFloorViolations).toEqual([
      "rating_below_floor",
    ]);

    // Explicit extremeBudget: true with mixed quality + cheap stay -> cheap wins budget, quality wins value & upgrade
    const mixed: CurateHotelCandidate[] = [
      ...lowTierOnly,
      makeRate({
        providerHotelId: "q_val",
        name: "Stary Rynek House",
        rating: 8.6,
        stars: 3,
        distanceKm: 0.9,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 168,
      }),
      makeRate({
        providerHotelId: "q_upg",
        name: "Kanonicza Residence",
        rating: 9.1,
        stars: 4,
        distanceKm: 0.4,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 268,
      }),
    ];

    const extreme = curateWeekendHotels(mixed, {
      city: KRAKOW,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      guests: 2,
      extremeBudget: true,
      extremeBudgetMaxDistanceKm: 6,
      foundAt: FIXED_FOUND_AT,
    });

    expect(extreme.usedExtremeBudgetFallback).toBe(true);
    expect(extreme.hotels.map((h) => [h.offer.tier, h.offer.name, h.meetsQualityFloor])).toEqual([
      ["budget", "Hostel Station Basic", false],
      ["value", "Stary Rynek House", true],
      ["upgrade", "Kanonicza Residence", true],
    ]);
  });

  it("selects distinct budget, value, and upgrade picks avoiding dominated hotels and deduplicating repeats", () => {
    const candidates: CurateHotelCandidate[] = [
      // Duplicate of Kazimierz Corner (more expensive) -> deduplicated
      makeRate({
        providerHotelId: "krk_budget",
        name: "Hotel Kazimierz Corner",
        stars: 3,
        rating: 7.8,
        distanceKm: 1.4,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 152,
      }),
      makeRate({
        providerHotelId: "krk_budget",
        name: "Hotel Kazimierz Corner",
        stars: 3,
        rating: 7.8,
        distanceKm: 1.4,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 136,
        freeCancellation: true,
        amenities: ["wifi", "luggage_storage"],
      }),
      // Strictly dominated by Kazimierz Corner: pricier, lower rated, farther -> skipped for Value
      makeRate({
        providerHotelId: "krk_dominated",
        name: "Dominated Outskirts Inn",
        stars: 2,
        rating: 7.5,
        distanceKm: 4.2,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 148,
      }),
      // Value sweet spot
      makeRate({
        providerHotelId: "krk_value",
        name: "Hotel Stary Rynek House",
        stars: 3,
        rating: 8.6,
        reviewCount: 1284,
        distanceKm: 0.9,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 168,
        freeCancellation: true,
        boardName: "Breakfast included",
      }),
      // Same property from another provider at higher price -> deduplicated by normalized name+area
      makeRate({
        provider: "stayingapi",
        providerHotelId: "stary-rynek-house",
        name: "Hotel Stary Rynek House",
        stars: 3,
        rating: 8.6,
        distanceKm: 0.9,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 174,
      }),
      // Mid-tier filler
      makeRate({
        providerHotelId: "krk_mid",
        name: "Planty Park Hotel",
        stars: 3,
        rating: 8.1,
        distanceKm: 1.3,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 196,
      }),
      // Top-rated 4-star Upgrade
      makeRate({
        providerHotelId: "krk_upgrade",
        name: "Hotel Kanonicza Residence",
        stars: 4,
        rating: 9.1,
        reviewCount: 890,
        distanceKm: 0.4,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 268,
        boardName: "Breakfast included",
        amenities: ["late_checkout", "spa"],
      }),
      // More expensive 5-star but lower guest rating & farther -> beaten by Kanonicza Residence
      makeRate({
        providerHotelId: "krk_overpriced",
        name: "Vistula Grand Tower",
        stars: 5,
        rating: 8.4,
        distanceKm: 2.8,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 340,
      }),
    ];

    const result = curateWeekendHotels(candidates, {
      city: KRAKOW,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      guests: 2,
      foundAt: FIXED_FOUND_AT,
    });

    expect(result.stats.deduplicatedCount).toBe(2);
    expect(result.offers).toHaveLength(3);
    expect(result.offers.map((o) => [o.tier, o.name, o.priceTotalEur])).toEqual([
      ["budget", "Hotel Kazimierz Corner", 136],
      ["value", "Hotel Stary Rynek House", 168],
      ["upgrade", "Hotel Kanonicza Residence", 268],
    ]);
    expect(result.selectedOffer?.tier).toBe("value");
    expect(result.selectedOffer?.name).toBe("Hotel Stary Rynek House");
    expect(result.offers[0].perks).toEqual(["Free cancellation", "Luggage storage"]);
    expect(result.offers[1].perks).toEqual([
      "Free cancellation",
      "Breakfast included",
    ]);
    expect(result.offers[2].perks).toEqual([
      "Breakfast included",
      "Late check-out",
    ]);

    for (const offer of result.offers) {
      expect(() => HotelOfferSchema.parse(offer)).not.toThrow();
    }
  });

  it("handles 2-hotel pools, 3-night fri-mon stays, custom affiliate hooks, star inference, and toCachedHotelRow mapping", () => {
    const twoHotels: CurateHotelCandidate[] = [
      makeRate({
        provider: "stayingapi",
        providerHotelId: "baixa-boutique",
        name: "Baixa Boutique",
        stars: undefined, // inferred cleanly from 8.8 rating -> 3★
        rating: 8.8,
        latitude: 41.1501,
        longitude: -8.6102,
        priceTotalEur: 270,
        nights: 3,
        sourceUrl: "javascript:alert(1)", // stripped by safe URL check
        amenities: ["wifi"],
      }),
      makeRate({
        provider: "stayingapi",
        providerHotelId: "douro-palace",
        name: "Douro Palace Suites",
        stars: undefined, // inferred cleanly from 9.2 rating -> 4★
        rating: 9.2,
        latitude: 41.142,
        longitude: -8.612,
        priceTotalEur: 420,
        nights: 3,
        sourceUrl: "https://www.booking.com/hotel/pt/douro-palace.html",
        amenities: ["breakfast", "spa"],
      }),
    ];

    const result = curateWeekendHotels(twoHotels, {
      city: PORTO,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-18",
      guests: 1,
      foundAt: FIXED_FOUND_AT,
      defaultTtlHours: 6,
      buildAffiliateUrl: ({ offerId, tier, guests }) =>
        `https://partners.oncrumbs.com/hotel/${offerId}?tier=${tier}&adults=${guests}`,
    });

    expect(result.weekendWindow).toBe("fri-mon");
    expect(result.nights).toBe(3);
    expect(result.guests).toBe(1);
    expect(result.offers.map((o) => o.tier)).toEqual(["value", "upgrade"]);
    expect(result.offers[0].stars).toBe(3);
    expect(result.offers[0].pricePerNightEur).toBe(90);
    expect(result.offers[1].stars).toBe(4);
    expect(result.offers[1].pricePerNightEur).toBe(140);
    expect(result.offers[0].id).toBe(
      buildHotelOfferId({
        citySlug: "porto",
        checkInDate: "2027-01-15",
        weekendWindow: "fri-mon",
        guests: 1,
        tier: "value",
      }),
    );
    expect(result.offers[0].affiliateUrl).toBe(
      "https://partners.oncrumbs.com/hotel/htl-porto-2027-01-15-fri-mon-g1-value?tier=value&adults=1",
    );

    const dbRow = toCachedHotelRow(result.hotels[0]);
    expect(dbRow).toEqual({
      id: "htl-porto-2027-01-15-fri-mon-g1-value",
      citySlug: "porto",
      weekendWindow: "fri-mon",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-18",
      guests: 1,
      tier: "value",
      name: "Baixa Boutique",
      stars: 3,
      rating: 8.8,
      reviewCount: 420,
      distanceKm: result.offers[0].distanceKm,
      perks: ["Free Wi-Fi"],
      priceTotalEur: 270,
      pricePerNightEur: 90,
      affiliateUrl:
        "https://partners.oncrumbs.com/hotel/htl-porto-2027-01-15-fri-mon-g1-value?tier=value&adults=1",
      partnerName: "Booking.com",
      meetsQualityFloor: true,
      foundAt: new Date("2026-12-16T09:00:00.000Z"),
      expiresAt: new Date("2026-12-16T15:00:00.000Z"),
    });

    // Without custom affiliate hook, unsafe sourceUrl falls back to clean Booking.com EUR search URL
    const defaultLinks = curateWeekendHotels([twoHotels[0]], {
      city: PORTO,
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-18",
      guests: 2,
      foundAt: FIXED_FOUND_AT,
    });
    expect(defaultLinks.offers[0].affiliateUrl).toContain(
      "https://www.booking.com/searchresults.html?",
    );
    expect(defaultLinks.offers[0].affiliateUrl).toContain("selected_currency=EUR");
  });

  it("matches SPEC hotel value score math and rejects invalid non-weekend date windows", () => {
    // 2 sharing €200 room = €100/person + (4.5 - 3)*8 (€12 penalty) - €10 (>= 8.5 rating bonus) = €102
    expect(
      calculateHotelValueScore({
        priceTotalEur: 200,
        guests: 2,
        distanceKm: 4.5,
        rating: 8.5,
      }),
    ).toBe(102);

    // 1 solo €200 room = €200 + 0 penalty - 0 bonus = €200
    expect(
      calculateHotelValueScore({
        priceTotalEur: 200,
        guests: 1,
        distanceKm: 2.0,
        rating: 8.4,
      }),
    ).toBe(200);

    // Non-weekend Tuesday->Thursday throws cleanly
    expect(() =>
      curateWeekendHotels([] as HotelRateRecord[], {
        city: KRAKOW,
        checkInDate: "2027-01-12",
        checkOutDate: "2027-01-14",
        guests: 2,
      }),
    ).toThrow(/weekend window/i);
  });

  it("assigns [budget, value] for 2-hotel pools when the non-value stay is cheaper and skips fallback when quality hotels exist", () => {
    const rates: CurateHotelCandidate[] = [
      // Cheaper but farther + lower rated -> higher hotelValueScore (69.6) -> budget
      makeRate({
        providerHotelId: "h_cheaper",
        name: "Podgorze Simple Stay",
        rating: 7.6,
        distanceKm: 4.2,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 120,
      }),
      // Better rated + central -> lower hotelValueScore (55) -> value
      makeRate({
        providerHotelId: "h_better",
        name: "Old Town Central Suites",
        rating: 8.7,
        distanceKm: 0.8,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 130,
      }),
      // Below floor -> ignored even with allowExtremeBudgetFallback: true because quality hotels exist
      makeRate({
        providerHotelId: "h_subfloor",
        name: "Budget Dorm 6.5",
        rating: 6.5,
        distanceKm: 1.0,
        latitude: undefined,
        longitude: undefined,
        priceTotalEur: 70,
      }),
    ];

    const result = curateWeekendHotels(rates, {
      city: KRAKOW,
      checkInDate: "2027-01-16",
      checkOutDate: "2027-01-18",
      guests: 2,
      allowExtremeBudgetFallback: true,
      foundAt: FIXED_FOUND_AT,
    });

    expect(result.weekendWindow).toBe("sat-mon");
    expect(result.usedExtremeBudgetFallback).toBe(false);
    expect(result.offers.map((o) => [o.tier, o.name])).toEqual([
      ["budget", "Podgorze Simple Stay"],
      ["value", "Old Town Central Suites"],
    ]);
    expect(result.selectedOffer?.name).toBe("Old Town Central Suites");
  });
});
