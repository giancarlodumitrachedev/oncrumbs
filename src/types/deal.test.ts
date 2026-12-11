import { describe, expect, it } from "vitest";
import {
  AirportHubSchema,
  CityDestinationSchema,
  FlightOfferSchema,
  getStayNights,
  HotelOfferSchema,
  TrapAlertSchema,
  WeekendDealSchema,
} from "./deal";
import { MOCK_DEALS, MOCK_TRAP_ALERTS } from "@/data/mock-deals";

describe("domain schemas (src/types/deal.ts)", () => {
  it("validates AirportHub and rejects malformed IATA codes", () => {
    expect(
      AirportHubSchema.safeParse({
        iata: "MIL",
        city: "Milan",
        country: "Italy",
        lat: 45.4642,
        lng: 9.19,
        isLaunchHub: true,
      }).success,
    ).toBe(true);

    expect(
      AirportHubSchema.safeParse({
        iata: "mil",
        city: "Milan",
        country: "Italy",
        lat: 45.4642,
        lng: 9.19,
        isLaunchHub: true,
      }).success,
    ).toBe(false);

    expect(
      AirportHubSchema.safeParse({
        iata: "MILA",
        city: "Milan",
        country: "Italy",
        lat: 45.4642,
        lng: 9.19,
        isLaunchHub: true,
      }).success,
    ).toBe(false);
  });

  it("validates CityDestination imageUrl and blocks unsafe schemes or traversal", () => {
    const baseCity = {
      slug: "porto",
      name: "Porto",
      country: "Portugal",
      iata: "OPO",
      centerLat: 41.1579,
      centerLng: -8.6291,
      avgWeekendTotalEur: 175,
    };

    expect(
      CityDestinationSchema.safeParse({
        ...baseCity,
        imageUrl: "https://images.example.com/porto.jpg",
      }).success,
    ).toBe(true);

    expect(
      CityDestinationSchema.safeParse({
        ...baseCity,
        imageUrl: "/images/cities/porto.jpg",
      }).success,
    ).toBe(true);

    expect(
      CityDestinationSchema.safeParse({
        ...baseCity,
        imageUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);

    expect(
      CityDestinationSchema.safeParse({
        ...baseCity,
        imageUrl: "/images/../secret.jpg",
      }).success,
    ).toBe(false);
  });

  it("enforces FlightOffer invariants (distinct IATA, chronological dates, http/https URL)", () => {
    const validFlight = MOCK_DEALS[0].flight;
    expect(FlightOfferSchema.safeParse(validFlight).success).toBe(true);

    expect(
      FlightOfferSchema.safeParse({
        ...validFlight,
        destIata: validFlight.originIata,
      }).success,
    ).toBe(false);

    expect(
      FlightOfferSchema.safeParse({
        ...validFlight,
        returnAt: validFlight.departAt,
      }).success,
    ).toBe(false);

    expect(
      FlightOfferSchema.safeParse({
        ...validFlight,
        affiliateUrl: "javascript:void(0)",
      }).success,
    ).toBe(false);
  });

  it("enforces HotelOffer perks tuple (1–2 perks) and pricing sanity", () => {
    const validHotel = MOCK_DEALS[0].selectedHotel;
    expect(HotelOfferSchema.safeParse(validHotel).success).toBe(true);
    expect(
      HotelOfferSchema.safeParse({
        ...validHotel,
        perks: ["Free cancellation"],
      }).success,
    ).toBe(true);

    expect(
      HotelOfferSchema.safeParse({
        ...validHotel,
        perks: [],
      }).success,
    ).toBe(false);

    expect(
      HotelOfferSchema.safeParse({
        ...validHotel,
        perks: ["Free cancellation", "Breakfast included", "Extra third perk"],
      }).success,
    ).toBe(false);

    expect(
      HotelOfferSchema.safeParse({
        ...validHotel,
        priceTotalEur: validHotel.pricePerNightEur - 1,
      }).success,
    ).toBe(false);
  });

  it("calculates stay nights accurately", () => {
    expect(getStayNights("2027-01-15", "2027-01-17")).toBe(2);
    expect(getStayNights("2027-01-15", "2027-01-18")).toBe(3);
  });

  it("rejects WeekendDeal with mismatched route, window nights, duplicate tiers, or invalid trap flags", () => {
    const validDeal = MOCK_DEALS[0];
    expect(WeekendDealSchema.safeParse(validDeal).success).toBe(true);

    // Wrong night count for fri-sun (3 nights instead of 2)
    expect(
      WeekendDealSchema.safeParse({
        ...validDeal,
        returnDate: "2027-01-18",
      }).success,
    ).toBe(false);

    // Flight origin does not match deal origin
    expect(
      WeekendDealSchema.safeParse({
        ...validDeal,
        originIata: "ROM",
      }).success,
    ).toBe(false);

    // Duplicate hotel tier
    expect(
      WeekendDealSchema.safeParse({
        ...validDeal,
        hotels: [validDeal.hotels[0], { ...validDeal.hotels[1], tier: "budget" }],
      }).success,
    ).toBe(false);

    // Trap without trapReason
    expect(
      WeekendDealSchema.safeParse({
        ...validDeal,
        isRoccosPick: false,
        isTrap: true,
        trapReason: undefined,
      }).success,
    ).toBe(false);

    // Trap cannot simultaneously be Rocco's Pick
    expect(
      WeekendDealSchema.safeParse({
        ...validDeal,
        isRoccosPick: true,
        isTrap: true,
        trapReason: "€19 flight, €240/night hotel. Nice try, London.",
      }).success,
    ).toBe(false);
  });

  it("validates TrapAlert dates against weekendWindow", () => {
    const validAlert = MOCK_TRAP_ALERTS[0];
    expect(TrapAlertSchema.safeParse(validAlert).success).toBe(true);

    expect(
      TrapAlertSchema.safeParse({
        ...validAlert,
        returnDate: "2027-01-18",
      }).success,
    ).toBe(false);
  });
});
