import { relations, sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  HOTEL_TIERS,
  WEEKEND_WINDOWS,
  type HotelPerks,
} from "../types/deal";

export const OUTBOUND_CLICK_TYPES = ["flight", "hotel"] as const;
export type OutboundClickType = (typeof OUTBOUND_CLICK_TYPES)[number];

export const PRICE_ALERT_STATUSES = [
  "pending",
  "active",
  "unsubscribed",
] as const;
export type PriceAlertStatus = (typeof PRICE_ALERT_STATUSES)[number];

export const weekendWindowEnum = pgEnum("weekend_window", WEEKEND_WINDOWS);
export const hotelTierEnum = pgEnum("hotel_tier", HOTEL_TIERS);
export const outboundClickTypeEnum = pgEnum(
  "outbound_click_type",
  OUTBOUND_CLICK_TYPES,
);
export const priceAlertStatusEnum = pgEnum(
  "price_alert_status",
  PRICE_ALERT_STATUSES,
);

/**
 * European departure airport hubs (top 20 launch hubs + expandable origins).
 */
export const airports = pgTable(
  "airports",
  {
    iata: char("iata", { length: 3 }).primaryKey(),
    city: text("city").notNull(),
    country: text("country").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    isLaunchHub: boolean("is_launch_hub").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("airports_launch_hub_idx").on(table.isLaunchHub),
    check("airports_iata_upper_chk", sql`${table.iata} ~ '^[A-Z]{3}$'`),
    check(
      "airports_lat_range_chk",
      sql`${table.lat} >= -90 AND ${table.lat} <= 90`,
    ),
    check(
      "airports_lng_range_chk",
      sql`${table.lng} >= -180 AND ${table.lng} <= 180`,
    ),
  ],
);

/**
 * Weekend destination cities across Europe (top 50 launch destinations).
 */
export const cities = pgTable(
  "cities",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    country: text("country").notNull(),
    iata: char("iata", { length: 3 }).notNull(),
    imageUrl: text("image_url").notNull(),
    centerLat: doublePrecision("center_lat").notNull(),
    centerLng: doublePrecision("center_lng").notNull(),
    avgWeekendTotalEur: numeric("avg_weekend_total_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("cities_iata_idx").on(table.iata),
    index("cities_country_idx").on(table.country),
    check(
      "cities_slug_format_chk",
      sql`${table.slug} ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'`,
    ),
    check("cities_iata_upper_chk", sql`${table.iata} ~ '^[A-Z]{3}$'`),
    check(
      "cities_center_lat_range_chk",
      sql`${table.centerLat} >= -90 AND ${table.centerLat} <= 90`,
    ),
    check(
      "cities_center_lng_range_chk",
      sql`${table.centerLng} >= -180 AND ${table.centerLng} <= 180`,
    ),
    check(
      "cities_avg_weekend_total_positive_chk",
      sql`${table.avgWeekendTotalEur} > 0`,
    ),
  ],
);

/**
 * Tier-0 cached round-trip weekend flight offers synced from Travelpayouts.
 */
export const cachedFlights = pgTable(
  "cached_flights",
  {
    id: text("id").primaryKey(),
    originIata: char("origin_iata", { length: 3 })
      .notNull()
      .references(() => airports.iata, { onDelete: "cascade" }),
    destIata: char("dest_iata", { length: 3 }).notNull(),
    weekendWindow: weekendWindowEnum("weekend_window").notNull(),
    departDate: date("depart_date", { mode: "string" }).notNull(),
    returnDate: date("return_date", { mode: "string" }).notNull(),
    departAt: timestamp("depart_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    returnAt: timestamp("return_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    airline: text("airline").notNull(),
    stops: smallint("stops").notNull().default(0),
    durationMin: integer("duration_min").notNull(),
    priceEur: numeric("price_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    affiliateUrl: text("affiliate_url").notNull(),
    partnerName: text("partner_name").notNull(),
    foundAt: timestamp("found_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("cached_flights_route_window_uq").on(
      table.originIata,
      table.destIata,
      table.weekendWindow,
      table.departDate,
    ),
    index("cached_flights_origin_window_date_idx").on(
      table.originIata,
      table.weekendWindow,
      table.departDate,
    ),
    index("cached_flights_expires_at_idx").on(table.expiresAt),
    check(
      "cached_flights_dest_iata_upper_chk",
      sql`${table.destIata} ~ '^[A-Z]{3}$'`,
    ),
    check(
      "cached_flights_distinct_airports_chk",
      sql`${table.originIata} <> ${table.destIata}`,
    ),
    check(
      "cached_flights_return_after_depart_date_chk",
      sql`${table.returnDate} > ${table.departDate}`,
    ),
    check(
      "cached_flights_return_after_depart_at_chk",
      sql`${table.returnAt} > ${table.departAt}`,
    ),
    check("cached_flights_stops_nonnegative_chk", sql`${table.stops} >= 0`),
    check(
      "cached_flights_duration_positive_chk",
      sql`${table.durationMin} > 0`,
    ),
    check(
      "cached_flights_price_nonnegative_chk",
      sql`${table.priceEur} >= 0`,
    ),
  ],
);

/**
 * Tier-0 cached weekend hotel offers (up to 3 tiers per city/window/date/guests).
 */
export const cachedHotels = pgTable(
  "cached_hotels",
  {
    id: text("id").primaryKey(),
    citySlug: text("city_slug")
      .notNull()
      .references(() => cities.slug, { onDelete: "cascade" }),
    weekendWindow: weekendWindowEnum("weekend_window").notNull(),
    checkInDate: date("check_in_date", { mode: "string" }).notNull(),
    checkOutDate: date("check_out_date", { mode: "string" }).notNull(),
    guests: smallint("guests").notNull().default(2),
    tier: hotelTierEnum("tier").notNull(),
    name: text("name").notNull(),
    stars: smallint("stars").notNull(),
    rating: numeric("rating", {
      precision: 3,
      scale: 1,
      mode: "number",
    }).notNull(),
    reviewCount: integer("review_count").notNull().default(0),
    distanceKm: numeric("distance_km", {
      precision: 5,
      scale: 2,
      mode: "number",
    }).notNull(),
    perks: jsonb("perks").$type<HotelPerks>().notNull(),
    priceTotalEur: numeric("price_total_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    pricePerNightEur: numeric("price_per_night_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    affiliateUrl: text("affiliate_url").notNull(),
    partnerName: text("partner_name").notNull(),
    meetsQualityFloor: boolean("meets_quality_floor").notNull().default(true),
    foundAt: timestamp("found_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("cached_hotels_city_window_guests_tier_uq").on(
      table.citySlug,
      table.weekendWindow,
      table.checkInDate,
      table.guests,
      table.tier,
    ),
    index("cached_hotels_city_dates_idx").on(
      table.citySlug,
      table.checkInDate,
      table.checkOutDate,
    ),
    index("cached_hotels_expires_at_idx").on(table.expiresAt),
    check("cached_hotels_guests_chk", sql`${table.guests} IN (1, 2)`),
    check(
      "cached_hotels_checkout_after_checkin_chk",
      sql`${table.checkOutDate} > ${table.checkInDate}`,
    ),
    check(
      "cached_hotels_stars_range_chk",
      sql`${table.stars} >= 1 AND ${table.stars} <= 5`,
    ),
    check(
      "cached_hotels_rating_range_chk",
      sql`${table.rating} >= 0 AND ${table.rating} <= 10`,
    ),
    check(
      "cached_hotels_review_count_nonnegative_chk",
      sql`${table.reviewCount} >= 0`,
    ),
    check(
      "cached_hotels_distance_nonnegative_chk",
      sql`${table.distanceKm} >= 0`,
    ),
    check(
      "cached_hotels_perks_array_chk",
      sql`jsonb_typeof(${table.perks}) = 'array' AND jsonb_array_length(${table.perks}) BETWEEN 1 AND 2`,
    ),
    check(
      "cached_hotels_price_per_night_positive_chk",
      sql`${table.pricePerNightEur} > 0`,
    ),
    check(
      "cached_hotels_price_total_gte_night_chk",
      sql`${table.priceTotalEur} >= ${table.pricePerNightEur}`,
    ),
  ],
);

/**
 * Pre-computed weekend deals combining cached flight + independent hotel offers.
 * Referral-only metasearch output (zero package checkout state).
 */
export const weekendDeals = pgTable(
  "weekend_deals",
  {
    id: text("id").primaryKey(),
    originIata: char("origin_iata", { length: 3 })
      .notNull()
      .references(() => airports.iata, { onDelete: "cascade" }),
    destCitySlug: text("dest_city_slug")
      .notNull()
      .references(() => cities.slug, { onDelete: "cascade" }),
    weekendWindow: weekendWindowEnum("weekend_window").notNull(),
    departDate: date("depart_date", { mode: "string" }).notNull(),
    returnDate: date("return_date", { mode: "string" }).notNull(),
    guests: smallint("guests").notNull().default(2),
    flightId: text("flight_id")
      .notNull()
      .references(() => cachedFlights.id, { onDelete: "cascade" }),
    selectedHotelId: text("selected_hotel_id")
      .notNull()
      .references(() => cachedHotels.id, { onDelete: "cascade" }),
    hotelIds: jsonb("hotel_ids").$type<string[]>().notNull(),
    totalPerPersonEur: numeric("total_per_person_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    totalGroupEur: numeric("total_group_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    valueScore: numeric("value_score", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    isRoccosPick: boolean("is_roccos_pick").notNull().default(false),
    isTrap: boolean("is_trap").notNull().default(false),
    trapReason: text("trap_reason"),
    cachedAt: timestamp("cached_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("weekend_deals_route_window_guests_uq").on(
      table.originIata,
      table.destCitySlug,
      table.weekendWindow,
      table.departDate,
      table.guests,
    ),
    index("weekend_deals_origin_window_date_guests_score_idx").on(
      table.originIata,
      table.weekendWindow,
      table.departDate,
      table.guests,
      table.valueScore,
    ),
    index("weekend_deals_origin_total_idx").on(
      table.originIata,
      table.guests,
      table.totalPerPersonEur,
    ),
    index("weekend_deals_dest_slug_idx").on(table.destCitySlug),
    check("weekend_deals_guests_chk", sql`${table.guests} IN (1, 2)`),
    check(
      "weekend_deals_return_after_depart_chk",
      sql`${table.returnDate} > ${table.departDate}`,
    ),
    check(
      "weekend_deals_hotel_ids_array_chk",
      sql`jsonb_typeof(${table.hotelIds}) = 'array' AND jsonb_array_length(${table.hotelIds}) BETWEEN 1 AND 3`,
    ),
    check(
      "weekend_deals_total_per_person_positive_chk",
      sql`${table.totalPerPersonEur} > 0`,
    ),
    check(
      "weekend_deals_total_group_gte_per_person_chk",
      sql`${table.totalGroupEur} >= ${table.totalPerPersonEur}`,
    ),
    check(
      "weekend_deals_trap_reason_required_chk",
      sql`NOT ${table.isTrap} OR (${table.trapReason} IS NOT NULL AND length(trim(${table.trapReason})) > 0)`,
    ),
    check(
      "weekend_deals_trap_not_roccos_pick_chk",
      sql`NOT (${table.isTrap} AND ${table.isRoccosPick})`,
    ),
  ],
);

/**
 * Automated cheap-flight / expensive-hotel traps for UI TrapAlertBanner & Rocco feed.
 */
export const trapAlerts = pgTable(
  "trap_alerts",
  {
    id: text("id").primaryKey(),
    originIata: char("origin_iata", { length: 3 })
      .notNull()
      .references(() => airports.iata, { onDelete: "cascade" }),
    destCitySlug: text("dest_city_slug")
      .notNull()
      .references(() => cities.slug, { onDelete: "cascade" }),
    weekendWindow: weekendWindowEnum("weekend_window").notNull(),
    departDate: date("depart_date", { mode: "string" }).notNull(),
    returnDate: date("return_date", { mode: "string" }).notNull(),
    flightPriceEur: numeric("flight_price_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    medianHotelNightEur: numeric("median_hotel_night_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    totalSoloWeekendEur: numeric("total_solo_weekend_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    severityRatio: numeric("severity_ratio", {
      precision: 8,
      scale: 2,
      mode: "number",
    }).notNull(),
    headline: text("headline").notNull(),
    cachedAt: timestamp("cached_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("trap_alerts_route_window_date_uq").on(
      table.originIata,
      table.destCitySlug,
      table.weekendWindow,
      table.departDate,
    ),
    index("trap_alerts_origin_severity_idx").on(
      table.originIata,
      table.severityRatio,
    ),
    check(
      "trap_alerts_return_after_depart_chk",
      sql`${table.returnDate} > ${table.departDate}`,
    ),
    check(
      "trap_alerts_flight_price_nonnegative_chk",
      sql`${table.flightPriceEur} >= 0`,
    ),
    check(
      "trap_alerts_median_hotel_positive_chk",
      sql`${table.medianHotelNightEur} > 0`,
    ),
    check(
      "trap_alerts_total_solo_positive_chk",
      sql`${table.totalSoloWeekendEur} > 0`,
    ),
    check(
      "trap_alerts_severity_positive_chk",
      sql`${table.severityRatio} > 0`,
    ),
  ],
);

/**
 * Anonymized outbound affiliate referral click ledger (GDPR-minimal, zero PII).
 */
export const outboundClicks = pgTable(
  "outbound_clicks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clickType: outboundClickTypeEnum("click_type").notNull(),
    dealId: text("deal_id").references(() => weekendDeals.id, {
      onDelete: "set null",
    }),
    originIata: char("origin_iata", { length: 3 }).notNull(),
    destCitySlug: text("dest_city_slug").notNull(),
    partnerName: text("partner_name").notNull(),
    offerId: text("offer_id").notNull(),
    quotedPriceEur: numeric("quoted_price_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    guests: smallint("guests").notNull().default(2),
    subId: text("sub_id").notNull(),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    utmContent: text("utm_content"),
    clickedAt: timestamp("clicked_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("outbound_clicks_clicked_at_idx").on(table.clickedAt),
    index("outbound_clicks_campaign_type_idx").on(
      table.utmCampaign,
      table.clickType,
    ),
    index("outbound_clicks_deal_id_idx").on(table.dealId),
    check(
      "outbound_clicks_origin_iata_upper_chk",
      sql`${table.originIata} ~ '^[A-Z]{3}$'`,
    ),
    check("outbound_clicks_guests_chk", sql`${table.guests} IN (1, 2)`),
    check(
      "outbound_clicks_quoted_price_nonnegative_chk",
      sql`${table.quotedPriceEur} >= 0`,
    ),
  ],
);

/**
 * Optional post-engagement weekend price drop alerts (double-opt-in ready, zero login wall).
 */
export const priceAlerts = pgTable(
  "price_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    originIata: char("origin_iata", { length: 3 })
      .notNull()
      .references(() => airports.iata, { onDelete: "cascade" }),
    destCitySlug: text("dest_city_slug").references(() => cities.slug, {
      onDelete: "cascade",
    }),
    maxTotalEur: numeric("max_total_eur", {
      precision: 10,
      scale: 2,
      mode: "number",
    }).notNull(),
    guests: smallint("guests").notNull().default(2),
    status: priceAlertStatusEnum("status").notNull().default("pending"),
    confirmTokenHash: text("confirm_token_hash"),
    unsubscribeTokenHash: text("unsubscribe_token_hash").notNull(),
    confirmedAt: timestamp("confirmed_at", {
      withTimezone: true,
      mode: "date",
    }),
    lastNotifiedAt: timestamp("last_notified_at", {
      withTimezone: true,
      mode: "date",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("price_alerts_email_route_guests_uq")
      .on(table.email, table.originIata, table.destCitySlug, table.guests)
      .nullsNotDistinct(),
    index("price_alerts_status_origin_idx").on(table.status, table.originIata),
    check("price_alerts_guests_chk", sql`${table.guests} IN (1, 2)`),
    check(
      "price_alerts_max_total_positive_chk",
      sql`${table.maxTotalEur} > 0`,
    ),
  ],
);

// --- Drizzle Relations ---

export const airportsRelations = relations(airports, ({ many }) => ({
  cachedFlights: many(cachedFlights),
  weekendDeals: many(weekendDeals),
  trapAlerts: many(trapAlerts),
  priceAlerts: many(priceAlerts),
}));

export const citiesRelations = relations(cities, ({ many }) => ({
  cachedHotels: many(cachedHotels),
  weekendDeals: many(weekendDeals),
  trapAlerts: many(trapAlerts),
  priceAlerts: many(priceAlerts),
}));

export const cachedFlightsRelations = relations(
  cachedFlights,
  ({ one, many }) => ({
    originAirport: one(airports, {
      fields: [cachedFlights.originIata],
      references: [airports.iata],
    }),
    weekendDeals: many(weekendDeals),
  }),
);

export const cachedHotelsRelations = relations(
  cachedHotels,
  ({ one, many }) => ({
    city: one(cities, {
      fields: [cachedHotels.citySlug],
      references: [cities.slug],
    }),
    selectedForDeals: many(weekendDeals),
  }),
);

export const weekendDealsRelations = relations(
  weekendDeals,
  ({ one, many }) => ({
    originAirport: one(airports, {
      fields: [weekendDeals.originIata],
      references: [airports.iata],
    }),
    destCity: one(cities, {
      fields: [weekendDeals.destCitySlug],
      references: [cities.slug],
    }),
    flight: one(cachedFlights, {
      fields: [weekendDeals.flightId],
      references: [cachedFlights.id],
    }),
    selectedHotel: one(cachedHotels, {
      fields: [weekendDeals.selectedHotelId],
      references: [cachedHotels.id],
    }),
    outboundClicks: many(outboundClicks),
  }),
);

export const trapAlertsRelations = relations(trapAlerts, ({ one }) => ({
  originAirport: one(airports, {
    fields: [trapAlerts.originIata],
    references: [airports.iata],
  }),
  destCity: one(cities, {
    fields: [trapAlerts.destCitySlug],
    references: [cities.slug],
  }),
}));

export const outboundClicksRelations = relations(outboundClicks, ({ one }) => ({
  deal: one(weekendDeals, {
    fields: [outboundClicks.dealId],
    references: [weekendDeals.id],
  }),
}));

export const priceAlertsRelations = relations(priceAlerts, ({ one }) => ({
  originAirport: one(airports, {
    fields: [priceAlerts.originIata],
    references: [airports.iata],
  }),
  destCity: one(cities, {
    fields: [priceAlerts.destCitySlug],
    references: [cities.slug],
  }),
}));

export const schema = {
  weekendWindowEnum,
  hotelTierEnum,
  outboundClickTypeEnum,
  priceAlertStatusEnum,
  airports,
  cities,
  cachedFlights,
  cachedHotels,
  weekendDeals,
  trapAlerts,
  outboundClicks,
  priceAlerts,
  airportsRelations,
  citiesRelations,
  cachedFlightsRelations,
  cachedHotelsRelations,
  weekendDealsRelations,
  trapAlertsRelations,
  outboundClicksRelations,
  priceAlertsRelations,
} as const;

export type AirportRow = typeof airports.$inferSelect;
export type NewAirportRow = typeof airports.$inferInsert;
export type CityRow = typeof cities.$inferSelect;
export type NewCityRow = typeof cities.$inferInsert;
export type CachedFlightRow = typeof cachedFlights.$inferSelect;
export type NewCachedFlightRow = typeof cachedFlights.$inferInsert;
export type CachedHotelRow = typeof cachedHotels.$inferSelect;
export type NewCachedHotelRow = typeof cachedHotels.$inferInsert;
export type WeekendDealRow = typeof weekendDeals.$inferSelect;
export type NewWeekendDealRow = typeof weekendDeals.$inferInsert;
export type TrapAlertRow = typeof trapAlerts.$inferSelect;
export type NewTrapAlertRow = typeof trapAlerts.$inferInsert;
export type OutboundClickRow = typeof outboundClicks.$inferSelect;
export type NewOutboundClickRow = typeof outboundClicks.$inferInsert;
export type PriceAlertRow = typeof priceAlerts.$inferSelect;
export type NewPriceAlertRow = typeof priceAlerts.$inferInsert;
