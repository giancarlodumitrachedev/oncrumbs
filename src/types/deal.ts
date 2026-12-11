import { z } from "zod";

export const QUALITY_FLOOR_MIN_RATING = 7.5;
export const QUALITY_FLOOR_MAX_DISTANCE_KM = 5;
export const TRAP_MAX_FLIGHT_EUR = 40;
export const TRAP_MIN_HOTEL_NIGHT_EUR = 160;

export const WEEKEND_WINDOWS = ["fri-sun", "sat-mon", "fri-mon"] as const;
export const HOTEL_TIERS = ["budget", "value", "upgrade"] as const;

export const IataCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "IATA code must be exactly 3 uppercase letters");

export const CitySlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "City slug must be lowercase kebab-case");

export const IsoDateSchema = z.iso.date();

export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

export const AffiliateUrlSchema = z.httpUrl();

const RelativeImagePathSchema = z
  .string()
  .regex(/^\/[a-zA-Z0-9/_\-.]+$/, "Relative image path must start with '/'")
  .refine(
    (value) => !value.includes(".."),
    "Relative image path must not contain '..'",
  );

export const ImageUrlSchema = z.union([z.httpUrl(), RelativeImagePathSchema]);

export const WeekendWindowSchema = z.enum(WEEKEND_WINDOWS);
export type WeekendWindow = z.infer<typeof WeekendWindowSchema>;

export const WEEKEND_WINDOW_NIGHTS: Record<WeekendWindow, 2 | 3> = {
  "fri-sun": 2,
  "sat-mon": 2,
  "fri-mon": 3,
};

export const GuestCountSchema = z.union([z.literal(1), z.literal(2)]);
export type GuestCount = z.infer<typeof GuestCountSchema>;

export const HotelTierSchema = z.enum(HOTEL_TIERS);
export type HotelTier = z.infer<typeof HotelTierSchema>;

const HotelPerkSchema = z.string().trim().min(1).max(48);

export const HotelPerksSchema = z.union([
  z.tuple([HotelPerkSchema]),
  z.tuple([HotelPerkSchema, HotelPerkSchema]),
]);
export type HotelPerks = z.infer<typeof HotelPerksSchema>;

export const AirportHubSchema = z.object({
  iata: IataCodeSchema,
  city: z.string().trim().min(1),
  country: z.string().trim().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isLaunchHub: z.boolean(),
});
export type AirportHub = z.infer<typeof AirportHubSchema>;

export const CityDestinationSchema = z.object({
  slug: CitySlugSchema,
  name: z.string().trim().min(1),
  country: z.string().trim().min(1),
  iata: IataCodeSchema,
  imageUrl: ImageUrlSchema,
  centerLat: z.number().min(-90).max(90),
  centerLng: z.number().min(-180).max(180),
  avgWeekendTotalEur: z.number().positive(),
});
export type CityDestination = z.infer<typeof CityDestinationSchema>;

export const FlightOfferSchema = z
  .object({
    id: z.string().trim().min(1),
    originIata: IataCodeSchema,
    destIata: IataCodeSchema,
    departAt: IsoDateTimeSchema,
    returnAt: IsoDateTimeSchema,
    airline: z.string().trim().min(1),
    stops: z.number().int().min(0),
    durationMin: z.number().int().positive(),
    priceEur: z.number().nonnegative(),
    affiliateUrl: AffiliateUrlSchema,
    partnerName: z.string().trim().min(1),
    foundAt: IsoDateTimeSchema,
  })
  .refine((flight) => flight.originIata !== flight.destIata, {
    message: "Flight origin and destination IATA codes must differ",
    path: ["destIata"],
  })
  .refine(
    (flight) => Date.parse(flight.returnAt) > Date.parse(flight.departAt),
    {
      message: "Flight returnAt must be after departAt",
      path: ["returnAt"],
    },
  );
export type FlightOffer = z.infer<typeof FlightOfferSchema>;

export const HotelOfferSchema = z
  .object({
    id: z.string().trim().min(1),
    citySlug: CitySlugSchema,
    name: z.string().trim().min(1),
    stars: z.number().int().min(1).max(5),
    rating: z.number().min(0).max(10),
    reviewCount: z.number().int().min(0),
    distanceKm: z.number().min(0),
    perks: HotelPerksSchema,
    priceTotalEur: z.number().positive(),
    pricePerNightEur: z.number().positive(),
    affiliateUrl: AffiliateUrlSchema,
    partnerName: z.string().trim().min(1),
    tier: HotelTierSchema,
  })
  .refine((hotel) => hotel.priceTotalEur >= hotel.pricePerNightEur, {
    message: "Hotel total stay price cannot be less than a single night",
    path: ["priceTotalEur"],
  });
export type HotelOffer = z.infer<typeof HotelOfferSchema>;

const MS_PER_DAY = 86_400_000;

export function getStayNights(departDate: string, returnDate: string): number {
  const departMs = Date.parse(`${departDate}T00:00:00Z`);
  const returnMs = Date.parse(`${returnDate}T00:00:00Z`);
  return Math.round((returnMs - departMs) / MS_PER_DAY);
}

export const WeekendDealSchema = z
  .object({
    id: z.string().trim().min(1),
    originIata: IataCodeSchema,
    destCity: CityDestinationSchema,
    weekendWindow: WeekendWindowSchema,
    departDate: IsoDateSchema,
    returnDate: IsoDateSchema,
    guests: GuestCountSchema,
    flight: FlightOfferSchema,
    hotels: z.array(HotelOfferSchema).min(1).max(3),
    selectedHotel: HotelOfferSchema,
    totalPerPersonEur: z.number().positive(),
    totalGroupEur: z.number().positive(),
    valueScore: z.number(),
    isRoccosPick: z.boolean(),
    isTrap: z.boolean(),
    trapReason: z.string().trim().min(1).optional(),
    cachedAt: IsoDateTimeSchema,
  })
  .superRefine((deal, ctx) => {
    if (deal.flight.originIata !== deal.originIata) {
      ctx.addIssue({
        code: "custom",
        path: ["flight", "originIata"],
        message: "Flight originIata must match deal originIata",
      });
    }

    if (deal.flight.destIata !== deal.destCity.iata) {
      ctx.addIssue({
        code: "custom",
        path: ["flight", "destIata"],
        message: "Flight destIata must match destination city IATA",
      });
    }

    const expectedNights = WEEKEND_WINDOW_NIGHTS[deal.weekendWindow];
    const actualNights = getStayNights(deal.departDate, deal.returnDate);
    if (actualNights !== expectedNights) {
      ctx.addIssue({
        code: "custom",
        path: ["returnDate"],
        message: `Weekend window ${deal.weekendWindow} requires ${expectedNights} nights, got ${actualNights}`,
      });
    }

    const seenTiers = new Set<HotelTier>();
    for (const [index, hotel] of deal.hotels.entries()) {
      if (hotel.citySlug !== deal.destCity.slug) {
        ctx.addIssue({
          code: "custom",
          path: ["hotels", index, "citySlug"],
          message: "Hotel citySlug must match destination city slug",
        });
      }
      if (seenTiers.has(hotel.tier)) {
        ctx.addIssue({
          code: "custom",
          path: ["hotels", index, "tier"],
          message: `Duplicate hotel tier "${hotel.tier}" in deal hotels`,
        });
      }
      seenTiers.add(hotel.tier);
    }

    const hasSelectedHotel = deal.hotels.some(
      (hotel) => hotel.id === deal.selectedHotel.id,
    );
    if (!hasSelectedHotel) {
      ctx.addIssue({
        code: "custom",
        path: ["selectedHotel", "id"],
        message: "selectedHotel must match one of the deal hotels",
      });
    }

    if (deal.selectedHotel.citySlug !== deal.destCity.slug) {
      ctx.addIssue({
        code: "custom",
        path: ["selectedHotel", "citySlug"],
        message: "selectedHotel citySlug must match destination city slug",
      });
    }

    if (deal.totalGroupEur < deal.totalPerPersonEur) {
      ctx.addIssue({
        code: "custom",
        path: ["totalGroupEur"],
        message: "totalGroupEur cannot be lower than totalPerPersonEur",
      });
    }

    if (deal.isTrap && !deal.trapReason) {
      ctx.addIssue({
        code: "custom",
        path: ["trapReason"],
        message: "Trap deals must include a trapReason",
      });
    }

    if (deal.isTrap && deal.isRoccosPick) {
      ctx.addIssue({
        code: "custom",
        path: ["isRoccosPick"],
        message: "A hotel-trap deal cannot also be marked isRoccosPick",
      });
    }
  });
export type WeekendDeal = z.infer<typeof WeekendDealSchema>;

export const TrapAlertSchema = z
  .object({
    id: z.string().trim().min(1),
    originIata: IataCodeSchema,
    destCity: CityDestinationSchema,
    weekendWindow: WeekendWindowSchema,
    departDate: IsoDateSchema,
    returnDate: IsoDateSchema,
    flightPriceEur: z.number().nonnegative(),
    medianHotelNightEur: z.number().positive(),
    totalSoloWeekendEur: z.number().positive(),
    severityRatio: z.number().positive(),
    headline: z.string().trim().min(1),
    cachedAt: IsoDateTimeSchema,
  })
  .refine(
    (alert) =>
      getStayNights(alert.departDate, alert.returnDate) ===
      WEEKEND_WINDOW_NIGHTS[alert.weekendWindow],
    {
      message: "Trap alert dates must match the weekendWindow night count",
      path: ["returnDate"],
    },
  );
export type TrapAlert = z.infer<typeof TrapAlertSchema>;
