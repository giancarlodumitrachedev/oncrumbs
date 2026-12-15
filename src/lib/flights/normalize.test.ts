import { describe, expect, it } from "vitest";
import { getNextBookableWeekends } from "@/components/search/weekends";
import type { TravelpayoutsFareRecord } from "@/lib/providers/travelpayouts";
import { FlightOfferSchema } from "@/types/deal";
import {
  buildFallbackAviasalesUrl,
  buildFlightOfferId,
  classifyWeekendWindow,
  extractIsoCalendarDate,
  getBookableWeekendSlots,
  matchBookableWeekendSlot,
  normalizeTravelpayoutsFares,
  resolveAirlineDisplayName,
  toCachedFlightRow,
} from "./normalize";

const REF_NOW = "2026-12-15T10:00:00.000Z"; // Tuesday -> earliest Fri is 2026-12-18

function makeRawFare(
  overrides: Partial<TravelpayoutsFareRecord> = {},
): TravelpayoutsFareRecord {
  return {
    origin: "MIL",
    destination: "OPO",
    originAirport: "BGY",
    destinationAirport: "OPO",
    priceEur: 38,
    airline: "FR",
    flightNumber: "4512",
    departureAt: "2026-12-18T17:45:00+01:00",
    returnAt: "2026-12-20T20:15:00+00:00",
    transfers: 0,
    returnTransfers: 0,
    durationMin: 315,
    durationToMin: 160,
    durationBackMin: 155,
    searchLinkPath: "/search/MIL1812OPO20121?t=FR4512",
    expiresAt: "2026-12-17T12:00:00Z",
    ...overrides,
  };
}

describe("weekend window matcher", () => {
  it("generates 18 exact bookable slots for the next 6 weekends matching frontend weekends.ts", () => {
    const slots = getBookableWeekendSlots(REF_NOW, 6);
    expect(slots).toHaveLength(18);

    const friSunExpected = getNextBookableWeekends("fri-sun", REF_NOW, 6);
    const satMonExpected = getNextBookableWeekends("sat-mon", REF_NOW, 6);
    const friMonExpected = getNextBookableWeekends("fri-mon", REF_NOW, 6);

    expect(
      slots.filter((s) => s.window === "fri-sun").map((s) => s.id),
    ).toEqual(friSunExpected.map((o) => o.id));
    expect(
      slots.filter((s) => s.window === "sat-mon").map((s) => s.id),
    ).toEqual(satMonExpected.map((o) => o.id));
    expect(
      slots.filter((s) => s.window === "fri-mon").map((s) => s.id),
    ).toEqual(friMonExpected.map((o) => o.id));

    expect(slots[0]).toEqual({
      id: "2026-12-18_fri-sun",
      window: "fri-sun",
      departDate: "2026-12-18",
      returnDate: "2026-12-20",
      nights: 2,
    });
  });

  it("extracts airport local calendar dates without UTC drift and classifies weekend shapes", () => {
    // 00:30 local time in +02:00 would be Thursday 22:30 in UTC, but stays Friday local date
    expect(extractIsoCalendarDate("2026-12-18T00:30:00+02:00")).toBe(
      "2026-12-18",
    );

    expect(
      classifyWeekendWindow(
        "2026-12-18T00:30:00+02:00",
        "2026-12-20T23:55:00+02:00",
      ),
    ).toBe("fri-sun");
    expect(classifyWeekendWindow("2026-12-19", "2026-12-21")).toBe("sat-mon");
    expect(classifyWeekendWindow("2026-12-18", "2026-12-21")).toBe("fri-mon");

    // Non-weekend trips return null
    expect(classifyWeekendWindow("2026-12-17", "2026-12-20")).toBeNull(); // Thu-Sun
    expect(classifyWeekendWindow("2026-12-18", "2026-12-22")).toBeNull(); // Fri-Tue
    expect(classifyWeekendWindow("2026-12-15", "2026-12-17")).toBeNull(); // Tue-Thu
    expect(classifyWeekendWindow("2026-12-19", "2026-12-20")).toBeNull(); // Sat-Sun (1 night)

    const slots = getBookableWeekendSlots(REF_NOW, 6);
    expect(
      matchBookableWeekendSlot(
        "2026-12-18T00:30:00+02:00",
        "2026-12-20T22:15:00+02:00",
        slots,
      )?.id,
    ).toBe("2026-12-18_fri-sun");
    // 7th weekend out of range
    expect(
      matchBookableWeekendSlot("2027-01-29", "2027-01-31", slots),
    ).toBeNull();
  });
});

describe("flight offer normalizer", () => {
  it("normalizes Fri-Sun, Sat-Mon, and Fri-Mon fares into valid FlightOffers and cached_flights rows", () => {
    const rawFares: TravelpayoutsFareRecord[] = [
      makeRawFare({
        destination: "OPO",
        priceEur: 38.4,
        airline: "FR",
        departureAt: "2026-12-18T17:45:00+01:00",
        returnAt: "2026-12-20T20:15:00+00:00",
      }),
      // Same Friday departDate as above, but Fri-Mon (3 nights) -> must have distinct ID!
      makeRawFare({
        destination: "OPO",
        priceEur: 44,
        airline: "U2",
        departureAt: "2026-12-18T19:00:00+01:00",
        returnAt: "2026-12-21T19:30:00+00:00",
        durationToMin: undefined,
        durationBackMin: undefined,
        durationMin: 320,
      }),
      makeRawFare({
        destination: "BUD",
        priceEur: 36,
        airline: "XZ", // unknown carrier falls back to uppercase IATA
        departureAt: "2026-12-19T08:15:00+01:00",
        returnAt: "2026-12-21T20:40:00+01:00",
        durationToMin: 105,
        durationBackMin: 110,
        expiresAt: undefined,
      }),
    ];

    const result = normalizeTravelpayoutsFares(rawFares, {
      referenceDate: REF_NOW,
      defaultTtlHours: 4,
    });

    expect(result.flights).toHaveLength(3);
    expect(result.offers).toHaveLength(3);
    expect(result.stats).toEqual({
      inputCount: 3,
      acceptedCount: 3,
      deduplicatedCount: 0,
      rejected: {
        oneWayOrMissingReturn: 0,
        expired: 0,
        invalidRouteOrDates: 0,
        outsideWeekendWindows: 0,
        excessiveStops: 0,
        extremeLayoverDuration: 0,
        notInAllowedDestinations: 0,
        invalidOffer: 0,
      },
    });

    for (const offer of result.offers) {
      expect(() => FlightOfferSchema.parse(offer)).not.toThrow();
    }

    const friSun = result.flights.find((f) => f.weekendWindow === "fri-sun");
    const friMon = result.flights.find((f) => f.weekendWindow === "fri-mon");
    const satMon = result.flights.find((f) => f.weekendWindow === "sat-mon");

    expect(friSun?.offer.id).toBe(
      buildFlightOfferId({
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2026-12-18",
        weekendWindow: "fri-sun",
      }),
    );
    expect(friSun?.offer.airline).toBe("Ryanair");
    expect(friSun?.offer.durationMin).toBe(160);
    expect(friSun?.offer.priceEur).toBe(38.4);
    expect(friSun?.offer.affiliateUrl).toBe(
      "https://www.aviasales.com/search/MIL1812OPO20121?t=FR4512&currency=EUR",
    );

    expect(friMon?.offer.id).toBe("flt-mil-opo-2026-12-18-fri-mon");
    expect(friMon?.offer.airline).toBe("easyJet");
    expect(friMon?.offer.durationMin).toBe(160); // 320 / 2 fallback for grouped_prices

    expect(satMon?.offer.airline).toBe("XZ");
    expect(satMon?.expiresAt).toBe("2026-12-15T14:00:00.000Z"); // foundAt + 4h fallback

    const dbRow = toCachedFlightRow(friSun!);
    expect(dbRow).toMatchObject({
      id: "flt-mil-opo-2026-12-18-fri-sun",
      originIata: "MIL",
      destIata: "OPO",
      weekendWindow: "fri-sun",
      departDate: "2026-12-18",
      returnDate: "2026-12-20",
      airline: "Ryanair",
      stops: 0,
      durationMin: 160,
      priceEur: 38.4,
      partnerName: "Aviasales",
    });
    expect(dbRow.departAt).toBeInstanceOf(Date);
    expect(dbRow.returnAt).toBeInstanceOf(Date);
    expect(dbRow.foundAt).toBeInstanceOf(Date);
    expect(dbRow.expiresAt).toBeInstanceOf(Date);
  });

  it("filters one-way, expired, out-of-window, multi-stop, extreme-layover, and unlisted fares", () => {
    const rawFares: TravelpayoutsFareRecord[] = [
      // Valid 1-stop weekend flight (accepted)
      makeRawFare({
        destination: "SVQ",
        airline: "VY",
        transfers: 1,
        returnTransfers: 0,
        durationToMin: 275,
        durationBackMin: 245,
        durationMin: 520,
        priceEur: 64,
      }),
      // 1. One-way (missing returnAt)
      makeRawFare({ destination: "LIS", returnAt: undefined }),
      // 2. Expired cached fare
      makeRawFare({
        destination: "KRK",
        expiresAt: "2026-12-15T09:59:59Z",
      }),
      // 3. Invalid route (same origin & destination)
      makeRawFare({ destination: "MIL" }),
      // 4. Outside 6-weekend windows (midweek Tue-Thu & 7th weekend)
      makeRawFare({
        destination: "VIE",
        departureAt: "2026-12-22T10:00:00+01:00",
        returnAt: "2026-12-24T18:00:00+01:00",
      }),
      makeRawFare({
        destination: "VIE",
        departureAt: "2027-01-29T18:00:00+01:00",
        returnAt: "2027-01-31T20:00:00+01:00",
      }),
      // 5. Excessive stops on return leg (>= 2)
      makeRawFare({
        destination: "ATH",
        transfers: 0,
        returnTransfers: 2,
      }),
      // 6. Extreme layover leg duration (> 480 min = 8h)
      makeRawFare({
        destination: "PRG",
        transfers: 1,
        durationToMin: 180,
        durationBackMin: 540,
        durationMin: 720,
      }),
      // 7. Extreme round-trip duration when per-leg durations missing (> 960 min)
      makeRawFare({
        destination: "GDN",
        transfers: 1,
        durationToMin: undefined,
        durationBackMin: undefined,
        durationMin: 1_050,
      }),
      // 8. Destination outside allowedDestIatas
      makeRawFare({ destination: "JFK" }),
    ];

    const result = normalizeTravelpayoutsFares(rawFares, {
      referenceDate: REF_NOW,
      allowedDestIatas: ["SVQ", "LIS", "KRK", "VIE", "ATH", "PRG", "GDN", "MIL"],
    });

    expect(result.flights).toHaveLength(1);
    expect(result.flights[0]?.offer).toMatchObject({
      destIata: "SVQ",
      airline: "Vueling",
      stops: 1,
      durationMin: 275,
      priceEur: 64,
    });

    expect(result.stats.rejected).toEqual({
      oneWayOrMissingReturn: 1,
      expired: 1,
      invalidRouteOrDates: 1,
      outsideWeekendWindows: 2,
      excessiveStops: 1,
      extremeLayoverDuration: 2,
      notInAllowedDestinations: 1,
      invalidOffer: 0,
    });
  });

  it("deduplicates competing fares per route/window preferring direct flights per SPEC stop penalty", () => {
    const competingFares: TravelpayoutsFareRecord[] = [
      // Cheaper raw price (€35), but 1 stop -> effective score €80
      makeRawFare({
        destination: "OPO",
        airline: "VY",
        priceEur: 35,
        transfers: 1,
        returnTransfers: 1,
        durationToMin: 310,
        durationBackMin: 320,
      }),
      // Direct €38, slower (175m) -> effective score €38
      makeRawFare({
        destination: "OPO",
        airline: "U2",
        priceEur: 38,
        transfers: 0,
        returnTransfers: 0,
        durationToMin: 175,
        durationBackMin: 170,
      }),
      // Direct €38, faster (155m) -> wins tie-breaker over €38 / 175m
      makeRawFare({
        destination: "OPO",
        airline: "FR",
        priceEur: 38,
        transfers: 0,
        returnTransfers: 0,
        durationToMin: 155,
        durationBackMin: 150,
      }),
      // Route where 1-stop (€30 -> score €75) genuinely beats expensive direct (€90)
      makeRawFare({
        destination: "LIS",
        airline: "TP",
        priceEur: 90,
        transfers: 0,
        durationToMin: 165,
        durationBackMin: 165,
      }),
      makeRawFare({
        destination: "LIS",
        airline: "IB",
        priceEur: 30,
        transfers: 1,
        durationToMin: 280,
        durationBackMin: 270,
      }),
    ];

    const specRanked = normalizeTravelpayoutsFares(competingFares, {
      referenceDate: REF_NOW,
    });

    expect(specRanked.flights).toHaveLength(2);
    expect(specRanked.stats.deduplicatedCount).toBe(3);

    const porto = specRanked.flights.find((f) => f.offer.destIata === "OPO");
    const lisbon = specRanked.flights.find((f) => f.offer.destIata === "LIS");

    expect(porto?.offer).toMatchObject({
      airline: "Ryanair",
      stops: 0,
      priceEur: 38,
      durationMin: 155,
    });
    expect(lisbon?.offer).toMatchObject({
      airline: "Iberia",
      stops: 1,
      priceEur: 30,
    });

    // When stop penalty is explicitly disabled (0), pure lowest price wins
    const rawCheapest = normalizeTravelpayoutsFares(competingFares, {
      referenceDate: REF_NOW,
      dedupeStopPenaltyEur: 0,
    });
    expect(
      rawCheapest.flights.find((f) => f.offer.destIata === "OPO")?.offer,
    ).toMatchObject({
      airline: "Vueling",
      stops: 1,
      priceEur: 35,
    });
  });

  it("supports airport-to-metro IATA aliases, custom affiliate URL builders, and blocks protocol-relative URLs", () => {
    const result = normalizeTravelpayoutsFares(
      [
        makeRawFare({
          origin: "BGY",
          destination: "STN",
          originAirport: "BGY",
          destinationAirport: "STN",
          priceEur: 19,
        }),
      ],
      {
        referenceDate: REF_NOW,
        iataAliasMap: { BGY: "MIL", STN: "LON" },
        buildAffiliateUrl: ({ originIata, destIata, departDate, returnDate }) =>
          `https://tp.media/r?origin=${originIata}&dest=${destIata}&dep=${departDate}&ret=${returnDate}`,
      },
    );

    expect(result.flights).toHaveLength(1);
    expect(result.flights[0]?.offer).toMatchObject({
      id: "flt-mil-lon-2026-12-18-fri-sun",
      originIata: "MIL",
      destIata: "LON",
      affiliateUrl:
        "https://tp.media/r?origin=MIL&dest=LON&dep=2026-12-18&ret=2026-12-20",
    });

    // Guard against protocol-relative open redirect paths
    expect(buildFallbackAviasalesUrl("//evil.example/phish")).toBe(
      "https://www.aviasales.com/evil.example/phish?currency=EUR",
    );
    expect(resolveAirlineDisplayName("w6")).toBe("Wizz Air");
  });
});
