import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { MOCK_AIRPORT_HUBS, MOCK_DESTINATIONS } from "@/data/mock-deals";
import { AirportHubSchema, CityDestinationSchema } from "@/types/deal";
import { createDb, type Database } from "./index";
import {
  buildAirportsUpsertQuery,
  buildCitiesUpsertQuery,
  EUROPEAN_AIRPORT_HUBS,
  EUROPEAN_DESTINATIONS,
  seedDatabase,
} from "./seed";

const TEST_DB_URL = "postgresql://rocco:pw@localhost:5432/oncrumbs";

describe("EUROPEAN_AIRPORT_HUBS & EUROPEAN_DESTINATIONS datasets", () => {
  it("defines 20 unique European launch hubs aligned with MOCK_AIRPORT_HUBS", () => {
    expect(EUROPEAN_AIRPORT_HUBS).toHaveLength(20);
    expect(AirportHubSchema.array().parse(EUROPEAN_AIRPORT_HUBS)).toHaveLength(
      20,
    );

    const iatas = new Set(EUROPEAN_AIRPORT_HUBS.map((hub) => hub.iata));
    expect(iatas.size).toBe(20);

    for (const hub of EUROPEAN_AIRPORT_HUBS) {
      expect(hub.isLaunchHub).toBe(true);
      expect(hub.lat).toBeGreaterThanOrEqual(35);
      expect(hub.lat).toBeLessThanOrEqual(65);
      expect(hub.lng).toBeGreaterThanOrEqual(-11);
      expect(hub.lng).toBeLessThanOrEqual(30);
    }

    const mockByIata = new Map(MOCK_AIRPORT_HUBS.map((hub) => [hub.iata, hub]));
    for (const hub of EUROPEAN_AIRPORT_HUBS) {
      const mockHub = mockByIata.get(hub.iata);
      expect(mockHub).toBeDefined();
      expect(hub.city).toBe(mockHub?.city);
      expect(hub.country).toBe(mockHub?.country);
      expect(hub.lat).toBe(mockHub?.lat);
      expect(hub.lng).toBe(mockHub?.lng);
    }
  });

  it("defines 50 unique European destinations matching all 12 launch mock cities", () => {
    expect(EUROPEAN_DESTINATIONS).toHaveLength(50);
    expect(CityDestinationSchema.array().parse(EUROPEAN_DESTINATIONS)).toHaveLength(
      50,
    );

    const slugs = new Set(EUROPEAN_DESTINATIONS.map((city) => city.slug));
    const iatas = new Set(EUROPEAN_DESTINATIONS.map((city) => city.iata));
    expect(slugs.size).toBe(50);
    expect(iatas.size).toBe(50);

    for (const city of EUROPEAN_DESTINATIONS) {
      expect(city.imageUrl).toBe(`/images/cities/${city.slug}.jpg`);
      expect(city.centerLat).toBeGreaterThanOrEqual(35);
      expect(city.centerLat).toBeLessThanOrEqual(65);
      expect(city.centerLng).toBeGreaterThanOrEqual(-11);
      expect(city.centerLng).toBeLessThanOrEqual(30);
      expect(city.avgWeekendTotalEur).toBeGreaterThanOrEqual(100);
      expect(city.avgWeekendTotalEur).toBeLessThanOrEqual(400);
    }

    const seedBySlug = new Map(
      EUROPEAN_DESTINATIONS.map((city) => [city.slug, city]),
    );
    for (const mockCity of MOCK_DESTINATIONS) {
      expect(seedBySlug.get(mockCity.slug)).toEqual(mockCity);
      const localPhotoPath = path.join(
        process.cwd(),
        "public",
        mockCity.imageUrl.replace(/^\//, ""),
      );
      expect(existsSync(localPhotoPath)).toBe(true);
    }
  });
});

describe("idempotent PostgreSQL upsert SQL and transaction runner", () => {
  it("generates ON CONFLICT DO UPDATE SQL for airports and cities", async () => {
    const db = createDb(TEST_DB_URL);
    try {
      const airportsSql = buildAirportsUpsertQuery(db).toSQL();
      expect(airportsSql.sql).toContain('insert into "airports"');
      expect(airportsSql.sql).toContain('on conflict ("iata") do update set');
      expect(airportsSql.sql).toContain('"city" = excluded.city');
      expect(airportsSql.sql).toContain('"is_launch_hub" = excluded.is_launch_hub');
      expect(airportsSql.sql).toContain('"updated_at" = now()');
      expect(airportsSql.params).toHaveLength(20 * 6);

      const citiesSql = buildCitiesUpsertQuery(db).toSQL();
      expect(citiesSql.sql).toContain('insert into "cities"');
      expect(citiesSql.sql).toContain('on conflict ("slug") do update set');
      expect(citiesSql.sql).toContain('"image_url" = excluded.image_url');
      expect(citiesSql.sql).toContain(
        '"avg_weekend_total_eur" = excluded.avg_weekend_total_eur',
      );
      expect(citiesSql.sql).toContain('"updated_at" = now()');
      expect(citiesSql.params).toHaveLength(50 * 8);
    } finally {
      await db.$client.end();
    }
  });

  it("executes both upserts idempotently inside a single transaction", async () => {
    const insertedTables: unknown[] = [];
    const upsertCalls = vi.fn().mockResolvedValue(undefined);

    const fakeTx = {
      insert: vi.fn((table: unknown) => {
        insertedTables.push(table);
        return {
          values: vi.fn(() => ({
            onConflictDoUpdate: upsertCalls,
          })),
        };
      }),
    };

    const fakeDb: Pick<Database, "transaction"> = {
      transaction: vi.fn(async (callback) =>
        callback(fakeTx as unknown as Parameters<typeof callback>[0]),
      ) as Database["transaction"],
    };

    const first = await seedDatabase(fakeDb);
    const second = await seedDatabase(fakeDb);

    expect(first).toEqual({ airportsUpserted: 20, citiesUpserted: 50 });
    expect(second).toEqual({ airportsUpserted: 20, citiesUpserted: 50 });
    expect(fakeDb.transaction).toHaveBeenCalledTimes(2);
    expect(upsertCalls).toHaveBeenCalledTimes(4);
    expect(insertedTables).toHaveLength(4);
  });
});
