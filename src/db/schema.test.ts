import { readFileSync } from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { HOTEL_TIERS, WEEKEND_WINDOWS } from "@/types/deal";
import {
  airports,
  cachedFlights,
  cachedHotels,
  cities,
  hotelTierEnum,
  OUTBOUND_CLICK_TYPES,
  outboundClicks,
  outboundClickTypeEnum,
  PRICE_ALERT_STATUSES,
  priceAlerts,
  priceAlertStatusEnum,
  schema,
  trapAlerts,
  weekendDeals,
  weekendWindowEnum,
  type CachedFlightRow,
  type CachedHotelRow,
  type CityRow,
  type TrapAlertRow,
  type WeekendDealRow,
} from "./schema";

describe("Drizzle PostgreSQL schema", () => {
  it("defines all 8 required tables with exact SQL table names", () => {
    const tables = [
      airports,
      cities,
      cachedFlights,
      cachedHotels,
      weekendDeals,
      trapAlerts,
      outboundClicks,
      priceAlerts,
    ];

    const names = tables.map((table) => getTableConfig(table).name);
    expect(names).toEqual([
      "airports",
      "cities",
      "cached_flights",
      "cached_hotels",
      "weekend_deals",
      "trap_alerts",
      "outbound_clicks",
      "price_alerts",
    ]);

    expect(schema.airports).toBe(airports);
    expect(schema.cities).toBe(cities);
    expect(schema.cachedFlights).toBe(cachedFlights);
    expect(schema.cachedHotels).toBe(cachedHotels);
    expect(schema.weekendDeals).toBe(weekendDeals);
    expect(schema.trapAlerts).toBe(trapAlerts);
    expect(schema.outboundClicks).toBe(outboundClicks);
    expect(schema.priceAlerts).toBe(priceAlerts);
  });

  it("aligns PostgreSQL enum values with domain constants", () => {
    expect(weekendWindowEnum.enumName).toBe("weekend_window");
    expect(weekendWindowEnum.enumValues).toEqual(WEEKEND_WINDOWS);

    expect(hotelTierEnum.enumName).toBe("hotel_tier");
    expect(hotelTierEnum.enumValues).toEqual(HOTEL_TIERS);

    expect(outboundClickTypeEnum.enumName).toBe("outbound_click_type");
    expect(outboundClickTypeEnum.enumValues).toEqual(OUTBOUND_CLICK_TYPES);

    expect(priceAlertStatusEnum.enumName).toBe("price_alert_status");
    expect(priceAlertStatusEnum.enumValues).toEqual(PRICE_ALERT_STATUSES);
  });

  it("enforces foreign key delete policies including attribution retention", () => {
    const dealFks = getTableConfig(weekendDeals).foreignKeys.map((fk) => ({
      columns: fk.reference().columns.map((c) => c.name),
      foreignTable: getTableConfig(fk.reference().foreignTable).name,
      onDelete: fk.onDelete,
    }));

    expect(dealFks).toEqual(
      expect.arrayContaining([
        {
          columns: ["origin_iata"],
          foreignTable: "airports",
          onDelete: "cascade",
        },
        {
          columns: ["dest_city_slug"],
          foreignTable: "cities",
          onDelete: "cascade",
        },
        {
          columns: ["flight_id"],
          foreignTable: "cached_flights",
          onDelete: "cascade",
        },
        {
          columns: ["selected_hotel_id"],
          foreignTable: "cached_hotels",
          onDelete: "cascade",
        },
      ]),
    );

    const clickFks = getTableConfig(outboundClicks).foreignKeys.map((fk) => ({
      columns: fk.reference().columns.map((c) => c.name),
      foreignTable: getTableConfig(fk.reference().foreignTable).name,
      onDelete: fk.onDelete,
    }));

    expect(clickFks).toEqual([
      {
        columns: ["deal_id"],
        foreignTable: "weekend_deals",
        onDelete: "set null",
      },
    ]);

    const alertDestCol = getTableConfig(priceAlerts).columns.find(
      (col) => col.name === "dest_city_slug",
    );
    expect(alertDestCol?.notNull).toBe(false);
  });

  it("declares critical upsert unique keys, read indexes, and domain checks", () => {
    const flightIndexes = getTableConfig(cachedFlights).indexes.map((idx) => ({
      name: idx.config.name,
      unique: idx.config.unique,
    }));
    expect(flightIndexes).toEqual(
      expect.arrayContaining([
        { name: "cached_flights_route_window_uq", unique: true },
        { name: "cached_flights_origin_window_date_idx", unique: false },
        { name: "cached_flights_expires_at_idx", unique: false },
      ]),
    );

    const hotelIndexes = getTableConfig(cachedHotels).indexes.map((idx) => ({
      name: idx.config.name,
      unique: idx.config.unique,
    }));
    expect(hotelIndexes).toEqual(
      expect.arrayContaining([
        { name: "cached_hotels_city_window_guests_tier_uq", unique: true },
        { name: "cached_hotels_city_dates_idx", unique: false },
        { name: "cached_hotels_expires_at_idx", unique: false },
      ]),
    );

    const dealConfig = getTableConfig(weekendDeals);
    expect(dealConfig.indexes.map((idx) => idx.config.name)).toEqual(
      expect.arrayContaining([
        "weekend_deals_route_window_guests_uq",
        "weekend_deals_origin_window_date_guests_score_idx",
        "weekend_deals_origin_total_idx",
        "weekend_deals_dest_slug_idx",
      ]),
    );
    expect(dealConfig.checks.map((chk) => chk.name)).toEqual(
      expect.arrayContaining([
        "weekend_deals_guests_chk",
        "weekend_deals_return_after_depart_chk",
        "weekend_deals_hotel_ids_array_chk",
        "weekend_deals_total_per_person_positive_chk",
        "weekend_deals_total_group_gte_per_person_chk",
        "weekend_deals_trap_reason_required_chk",
        "weekend_deals_trap_not_roccos_pick_chk",
      ]),
    );

    const priceAlertConfig = getTableConfig(priceAlerts);
    expect(priceAlertConfig.uniqueConstraints).toHaveLength(1);
    expect(priceAlertConfig.uniqueConstraints[0]?.name).toBe(
      "price_alerts_email_route_guests_uq",
    );
    expect(priceAlertConfig.uniqueConstraints[0]?.nullsNotDistinct).toBe(true);
  });

  it("keeps numeric prices, ratings, and scores typed as JS numbers", () => {
    const assertNumber = (value: number): number => value;
    const sampleCityPrice: CityRow["avgWeekendTotalEur"] = assertNumber(165);
    const sampleFlightPrice: CachedFlightRow["priceEur"] = assertNumber(38);
    const sampleHotelRating: CachedHotelRow["rating"] = assertNumber(8.6);
    const sampleHotelDistance: CachedHotelRow["distanceKm"] = assertNumber(0.8);
    const sampleDealScore: WeekendDealRow["valueScore"] = assertNumber(132);
    const sampleTrapRatio: TrapAlertRow["severityRatio"] = assertNumber(12.63);

    expect([
      sampleCityPrice,
      sampleFlightPrice,
      sampleHotelRating,
      sampleHotelDistance,
      sampleDealScore,
      sampleTrapRatio,
    ]).toEqual([165, 38, 8.6, 0.8, 132, 12.63]);
  });

  it("ships a valid initial SQL migration matching all enums and tables", () => {
    const drizzleDir = path.resolve(process.cwd(), "drizzle");
    const journal = JSON.parse(
      readFileSync(path.join(drizzleDir, "meta", "_journal.json"), "utf8"),
    ) as {
      dialect: string;
      entries: Array<{ idx: number; tag: string }>;
    };

    expect(journal.dialect).toBe("postgresql");
    expect(journal.entries).toHaveLength(1);
    expect(journal.entries[0]?.tag).toBe("0000_init_schema");

    const migrationSql = readFileSync(
      path.join(drizzleDir, `${journal.entries[0]?.tag}.sql`),
      "utf8",
    );

    for (const enumName of [
      "weekend_window",
      "hotel_tier",
      "outbound_click_type",
      "price_alert_status",
    ]) {
      expect(migrationSql).toContain(`CREATE TYPE "public"."${enumName}"`);
    }

    for (const tableName of [
      "airports",
      "cities",
      "cached_flights",
      "cached_hotels",
      "weekend_deals",
      "trap_alerts",
      "outbound_clicks",
      "price_alerts",
    ]) {
      expect(migrationSql).toContain(`CREATE TABLE "${tableName}"`);
    }

    // EU Package Travel Directive boundary: no checkout, cart, or payment tables
    expect(migrationSql).not.toMatch(
      /CREATE TABLE "(?:orders|bookings|checkouts|carts|payments)"/i,
    );
  });
});
