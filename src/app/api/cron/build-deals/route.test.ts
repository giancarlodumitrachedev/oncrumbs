import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import type {
  CachedFlightRow,
  CachedHotelRow,
  NewTrapAlertRow,
  NewWeekendDealRow,
} from "@/db/schema";
import {
  buildCronFreshnessCacheKey,
  buildDealsCacheKey,
  buildTrapAlertsCacheKey,
  CacheClient,
  MemoryCacheBackend,
} from "@/lib/cache";
import {
  buildTrapAlertsUpsertQuery,
  buildWeekendDealId,
  buildWeekendDealsUpsertQuery,
  createBuildDealsHandler,
  type BuildDealsSummary,
  type CachedDealsPayload,
  type CachedTrapAlertsPayload,
  type DealMatrixFreshnessRecord,
  type DealMatrixLogger,
  type DealMatrixRepository,
} from "@/lib/deals/matrix-builder";
import type { CityDestination } from "@/types/deal";
import { GET, POST } from "./route";

const TEST_CRON_SECRET = "test-matrix-cron-secret-at-least-16-chars";
const FIXED_NOW = new Date("2027-01-10T09:00:00.000Z");
const FUTURE_EXPIRY = new Date("2027-01-10T15:00:00.000Z");

const SEED_CITIES: readonly CityDestination[] = [
  {
    slug: "krakow",
    name: "Krakow",
    country: "Poland",
    iata: "KRK",
    imageUrl: "/images/cities/krakow.jpg",
    centerLat: 50.0647,
    centerLng: 19.945,
    avgWeekendTotalEur: 145,
  },
  {
    slug: "porto",
    name: "Porto",
    country: "Portugal",
    iata: "OPO",
    imageUrl: "/images/cities/porto.jpg",
    centerLat: 41.1579,
    centerLng: -8.6291,
    avgWeekendTotalEur: 175,
  },
  {
    slug: "london",
    name: "London",
    country: "United Kingdom",
    iata: "LON",
    imageUrl: "/images/cities/london.jpg",
    centerLat: 51.5072,
    centerLng: -0.1276,
    avgWeekendTotalEur: 310,
  },
];

const originalEnv = {
  CRON_SECRET: process.env.CRON_SECRET,
  DATABASE_URL: process.env.DATABASE_URL,
};

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

function makeFlightRow(
  overrides: Partial<CachedFlightRow> & {
    id: string;
    originIata: string;
    destIata: string;
    departDate: string;
    returnDate: string;
    priceEur: number;
  },
): CachedFlightRow {
  return {
    weekendWindow: "fri-sun",
    departAt: new Date(`${overrides.departDate}T17:45:00.000Z`),
    returnAt: new Date(`${overrides.returnDate}T20:15:00.000Z`),
    airline: "Ryanair",
    stops: 0,
    durationMin: 130,
    affiliateUrl: `https://www.aviasales.com/search/${overrides.originIata}1501${overrides.destIata}17012?currency=EUR`,
    partnerName: "Aviasales",
    foundAt: FIXED_NOW,
    expiresAt: FUTURE_EXPIRY,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  };
}

function makeHotelRow(
  overrides: Partial<CachedHotelRow> & {
    id: string;
    citySlug: string;
    checkInDate: string;
    checkOutDate: string;
    tier: "budget" | "value" | "upgrade";
    name: string;
    priceTotalEur: number;
    pricePerNightEur: number;
  },
): CachedHotelRow {
  return {
    weekendWindow: "fri-sun",
    guests: 2,
    stars: 4,
    rating: 8.6,
    reviewCount: 720,
    distanceKm: 0.8,
    perks: ["Free cancellation", "Breakfast included"],
    affiliateUrl: `https://www.booking.com/hotel/eu/${overrides.citySlug}-${overrides.tier}.html?selected_currency=EUR`,
    partnerName: "Booking.com",
    meetsQualityFloor: true,
    foundAt: FIXED_NOW,
    expiresAt: FUTURE_EXPIRY,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  };
}

function createInMemoryMatrixRepository(input: {
  cities: readonly CityDestination[];
  flights: readonly CachedFlightRow[];
  hotels: readonly CachedHotelRow[];
  initialTrapRows?: readonly NewTrapAlertRow[];
}) {
  const dealRows = new Map<string, NewWeekendDealRow>();
  const trapRows = new Map<string, NewTrapAlertRow>();
  for (const row of input.initialTrapRows ?? []) {
    trapRows.set(row.id, row);
  }

  const repository: DealMatrixRepository = {
    async getCities() {
      return [...input.cities];
    },
    async getCachedFlights(options) {
      return input.flights.filter((flight) => {
        if (flight.departDate < options.minDepartDate) return false;
        if (!options.includeExpired && flight.expiresAt <= options.now) {
          return false;
        }
        if (
          options.origins &&
          options.origins.length > 0 &&
          !options.origins.includes(flight.originIata)
        ) {
          return false;
        }
        return true;
      });
    },
    async getCachedHotels(options) {
      return input.hotels.filter((hotel) => {
        if (hotel.checkInDate < options.minCheckInDate) return false;
        if (!options.includeExpired && hotel.expiresAt <= options.now) {
          return false;
        }
        return true;
      });
    },
    async upsertWeekendDeals(rows) {
      for (const row of rows) {
        dealRows.set(row.id, row);
      }
      return rows.length;
    },
    async upsertTrapAlerts(rows) {
      for (const row of rows) {
        trapRows.set(row.id, row);
      }
      return rows.length;
    },
    async pruneResolvedTrapAlerts(options) {
      const originSet = new Set(options.origins);
      const windowSet = new Set(options.windows);
      const activeSet = new Set(options.activeTrapIds);
      let pruned = 0;

      for (const [id, row] of trapRows.entries()) {
        if (
          originSet.has(row.originIata) &&
          windowSet.has(row.weekendWindow) &&
          row.departDate >= options.minDepartDate &&
          !activeSet.has(id)
        ) {
          trapRows.delete(id);
          pruned += 1;
        }
      }
      return pruned;
    },
  };

  return { repository, dealRows, trapRows };
}

function createCapturingLogger(): {
  logger: DealMatrixLogger;
  infoLogs: Record<string, unknown>[];
  errorLogs: Record<string, unknown>[];
} {
  const infoLogs: Record<string, unknown>[] = [];
  const errorLogs: Record<string, unknown>[] = [];

  return {
    logger: {
      info(payload) {
        infoLogs.push(payload);
      },
      error(payload) {
        errorLogs.push(payload);
      },
    },
    infoLogs,
    errorLogs,
  };
}

describe("POST / GET /api/cron/build-deals", () => {
  it("enforces header-only CRON_SECRET auth, query validation, and DATABASE_URL checks", async () => {
    delete process.env.CRON_SECRET;

    const unconfigured = await POST(
      new NextRequest("http://localhost:3000/api/cron/build-deals", {
        method: "POST",
      }),
    );
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.headers.get("cache-control")).toBe("no-store");

    process.env.CRON_SECRET = TEST_CRON_SECRET;

    // Query-string secret rejected
    const querySecret = await GET(
      new NextRequest(
        `http://localhost:3000/api/cron/build-deals?secret=${TEST_CRON_SECRET}`,
      ),
    );
    expect(querySecret.status).toBe(401);

    // Invalid query params return 400
    const handler = createBuildDealsHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET },
      repository: createInMemoryMatrixRepository({
        cities: SEED_CITIES,
        flights: [],
        hotels: [],
      }).repository,
    });

    const badParams = await handler(
      new Request(
        "http://localhost:3000/api/cron/build-deals?origins=BAD1&guests=4",
        {
          headers: { "X-Cron-Secret": TEST_CRON_SECRET },
        },
      ),
    );
    expect(badParams.status).toBe(400);

    // Missing DATABASE_URL when repository is not injected returns 503
    delete process.env.DATABASE_URL;
    const noDbHandler = createBuildDealsHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET },
    });
    const noDbRes = await noDbHandler(
      new Request("http://localhost:3000/api/cron/build-deals", {
        headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
      }),
    );
    expect(noDbRes.status).toBe(503);
  });

  it("joins cached flights + hotels via scoring.ts & traps.ts, upserts DB rows, prunes resolved traps, and pre-warms Redis Tier-1 keys", async () => {
    const flights: CachedFlightRow[] = [
      // Weekend 1 (2027-01-15 fri-sun): Krakow (€34), Porto (€38), London trap (€19)
      makeFlightRow({
        id: "flt-mil-krk-2027-01-15-fri-sun",
        originIata: "MIL",
        destIata: "KRK",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        priceEur: 34,
      }),
      makeFlightRow({
        id: "flt-mil-opo-2027-01-15-fri-sun",
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        priceEur: 38,
      }),
      makeFlightRow({
        id: "flt-mil-lon-2027-01-15-fri-sun",
        originIata: "MIL",
        destIata: "LON",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        priceEur: 19,
      }),
      // Weekend 2 (2027-01-22 fri-sun): Porto non-trap (€42)
      makeFlightRow({
        id: "flt-mil-opo-2027-01-22-fri-sun",
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-22",
        returnDate: "2027-01-24",
        priceEur: 42,
      }),
    ];

    const hotels: CachedHotelRow[] = [
      // Krakow Weekend 1 (guests=2 only -> solo automatically falls back to room price!)
      makeHotelRow({
        id: "htl-krk-2027-01-15-fri-sun-g2-budget",
        citySlug: "krakow",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        tier: "budget",
        name: "Kazimierz Corner",
        stars: 3,
        rating: 7.8,
        distanceKm: 1.4,
        priceTotalEur: 136,
        pricePerNightEur: 68,
      }),
      makeHotelRow({
        id: "htl-krk-2027-01-15-fri-sun-g2-value",
        citySlug: "krakow",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        tier: "value",
        name: "Stary Rynek House",
        stars: 3,
        rating: 8.6,
        distanceKm: 0.9,
        priceTotalEur: 168,
        pricePerNightEur: 84,
      }),
      // Porto Weekend 1: explicit guests=2 AND explicit guests=1 solo rate
      makeHotelRow({
        id: "htl-opo-2027-01-15-fri-sun-g2-value",
        citySlug: "porto",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        guests: 2,
        tier: "value",
        name: "Casa da Ribeira",
        stars: 4,
        rating: 8.7,
        distanceKm: 0.7,
        priceTotalEur: 208,
        pricePerNightEur: 104,
      }),
      makeHotelRow({
        id: "htl-opo-2027-01-15-fri-sun-g1-value",
        citySlug: "porto",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        guests: 1,
        tier: "value",
        name: "Casa da Ribeira Solo",
        stars: 4,
        rating: 8.7,
        distanceKm: 0.7,
        priceTotalEur: 170,
        pricePerNightEur: 85,
      }),
      // London Weekend 1: Hotel Trap (€240/night median >= €160 + €19 flight <= €40!)
      makeHotelRow({
        id: "htl-lon-2027-01-15-fri-sun-g2-value",
        citySlug: "london",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        tier: "value",
        name: "Soho Boutique Hotel",
        stars: 4,
        rating: 8.5,
        distanceKm: 1.1,
        priceTotalEur: 480,
        pricePerNightEur: 240,
      }),
      // Porto Weekend 2
      makeHotelRow({
        id: "htl-opo-2027-01-22-fri-sun-g2-value",
        citySlug: "porto",
        checkInDate: "2027-01-22",
        checkOutDate: "2027-01-24",
        tier: "value",
        name: "Baixa Central Porto",
        stars: 4,
        rating: 8.8,
        distanceKm: 0.5,
        priceTotalEur: 196,
        pricePerNightEur: 98,
      }),
    ];

    // Pre-existing resolved trap in fri-sun (should be pruned) + sat-mon trap (should NOT be pruned when windows=fri-sun)
    const initialTrapRows: NewTrapAlertRow[] = [
      {
        id: "trap-mil-opo-2027-01-15-fri-sun",
        originIata: "MIL",
        destCitySlug: "porto",
        weekendWindow: "fri-sun",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        flightPriceEur: 29,
        medianHotelNightEur: 180,
        totalSoloWeekendEur: 389,
        severityRatio: 6.21,
        headline: "Old resolved Porto trap",
        cachedAt: FIXED_NOW,
      },
      {
        id: "trap-mil-lon-2027-01-16-sat-mon",
        originIata: "MIL",
        destCitySlug: "london",
        weekendWindow: "sat-mon",
        departDate: "2027-01-16",
        returnDate: "2027-01-18",
        flightPriceEur: 22,
        medianHotelNightEur: 230,
        totalSoloWeekendEur: 482,
        severityRatio: 10.45,
        headline: "Other window trap preserved",
        cachedAt: FIXED_NOW,
      },
    ];

    const { repository, dealRows, trapRows } = createInMemoryMatrixRepository({
      cities: SEED_CITIES,
      flights,
      hotels,
      initialTrapRows,
    });
    const cache = new CacheClient(new MemoryCacheBackend());
    const { logger, infoLogs, errorLogs } = createCapturingLogger();

    const handler = createBuildDealsHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET },
      repository,
      cache,
      logger,
      now: () => FIXED_NOW,
      runId: "run-matrix-001",
    });

    const response = await handler(
      new Request(
        "http://localhost:3000/api/cron/build-deals?origins=MIL&windows=fri-sun",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );

    expect(response.status).toBe(200);
    const summary = (await response.json()) as BuildDealsSummary;

    expect(summary.ok).toBe(true);
    expect(summary.status).toBe("ok");
    expect(summary.originsProcessed).toEqual(["MIL"]);
    // 4 flights x 2 guest counts = 8 weekend_deals rows
    expect(summary.dealsBuilt).toBe(8);
    expect(summary.dealsUpserted).toBe(8);
    expect(summary.trapsDetected).toBe(1);
    expect(summary.trapsUpserted).toBe(1);
    expect(summary.trapsPruned).toBe(1); // resolved Porto fri-sun trap pruned; sat-mon preserved!
    expect(summary.roccosPicksAssigned).toBe(4); // 2 weekends x 2 guest counts
    expect(summary.soloRoomFallbacksUsed).toBe(3); // Krakow W1, London W1, Porto W2 (Porto W1 had explicit g1!)
    expect(summary.freshnessCached).toBe(true);
    expect(summary.redisErrors).toBe(0);
    expect(dealRows.size).toBe(8);
    expect(Array.from(trapRows.keys()).sort()).toEqual([
      "trap-mil-lon-2027-01-15-fri-sun",
      "trap-mil-lon-2027-01-16-sat-mon",
    ]);

    // Verify exact Redis Tier-1 payloads for 2-sharing (Weekend 1)
    const dealsG2 = await cache.get<CachedDealsPayload>(
      buildDealsCacheKey({
        origin: "MIL",
        weekend: "2027-01-15_fri-sun",
        guests: 2,
      }),
      { now: FIXED_NOW },
    );
    expect(dealsG2?.data.deals).toHaveLength(3);
    // Pre-sorted by Rocco's Value: Krakow (€34 + €84 = €118, score 108) -> Porto (€38 + €104 = €142, score 132) -> London trap (€19 + €240 = €259, score 249)
    expect(
      dealsG2!.data.deals.map((d) => [
        d.destCity.slug,
        d.totalPerPersonEur,
        d.totalGroupEur,
        d.valueScore,
        d.isRoccosPick,
        d.isTrap,
      ]),
    ).toEqual([
      ["krakow", 118, 236, 108, true, false],
      ["porto", 142, 284, 132, false, false],
      ["london", 259, 518, 249, false, true],
    ]);
    expect(dealsG2!.data.deals[2].trapReason).toBe(
      "€19 flight, €240/night hotel. Nice try, London.",
    );

    // Verify Solo (guests=1): Porto uses explicit g1 rate (€38 + €170 = €208) while Krakow falls back to room price (€34 + €168 = €202)
    const dealsG1 = await cache.get<CachedDealsPayload>(
      buildDealsCacheKey({
        origin: "MIL",
        weekend: "2027-01-15_fri-sun",
        guests: 1,
      }),
      { now: FIXED_NOW },
    );
    expect(
      dealsG1!.data.deals.map((d) => [
        d.destCity.slug,
        d.selectedHotel.name,
        d.totalPerPersonEur,
        d.isRoccosPick,
      ]),
    ).toEqual([
      ["krakow", "Stary Rynek House", 202, true],
      ["porto", "Casa da Ribeira Solo", 208, false],
      ["london", "Soho Boutique Hotel", 499, false],
    ]);

    // Verify window-level default Redis key points to nearest upcoming weekend (2027-01-15, not 2027-01-22)
    const defaultWindowDeals = await cache.get<CachedDealsPayload>(
      buildDealsCacheKey({ origin: "MIL", weekend: "fri-sun", guests: 2 }),
      { now: FIXED_NOW },
    );
    expect(defaultWindowDeals?.data.weekendId).toBe("2027-01-15_fri-sun");

    // Verify Trap Alerts Redis keys (exact + window default)
    const trapsW1 = await cache.get<CachedTrapAlertsPayload>(
      buildTrapAlertsCacheKey({ origin: "MIL", weekend: "2027-01-15_fri-sun" }),
      { now: FIXED_NOW },
    );
    expect(trapsW1?.data.trapAlerts).toHaveLength(1);
    expect(trapsW1!.data.trapAlerts[0]).toMatchObject({
      id: "trap-mil-lon-2027-01-15-fri-sun",
      flightPriceEur: 19,
      medianHotelNightEur: 240,
      totalSoloWeekendEur: 499,
      severityRatio: 12.63,
    });

    const defaultWindowTraps = await cache.get<CachedTrapAlertsPayload>(
      buildTrapAlertsCacheKey({ origin: "MIL", weekend: "fri-sun" }),
      { now: FIXED_NOW },
    );
    expect(defaultWindowTraps?.data.weekendId).toBe("2027-01-15_fri-sun");

    // Verify cron:freshness:deals key
    const freshness = await cache.get<DealMatrixFreshnessRecord>(
      buildCronFreshnessCacheKey("deals"),
      { now: FIXED_NOW },
    );
    expect(freshness?.data).toMatchObject({
      job: "deals",
      runId: "run-matrix-001",
      status: "ok",
      dealsUpserted: 8,
      trapsUpserted: 1,
    });

    // Zero secret leakage
    const serialized = JSON.stringify({ summary, infoLogs, errorLogs });
    expect(serialized).not.toContain(TEST_CRON_SECRET);
    expect(errorLogs).toHaveLength(0);
  });

  it("returns 207 partial when Redis pre-warming fails while PostgreSQL upserts succeed, and supports skipCacheWarm=1", async () => {
    const { repository, dealRows } = createInMemoryMatrixRepository({
      cities: [SEED_CITIES[0]],
      flights: [
        makeFlightRow({
          id: "flt-mil-krk-2027-01-15-fri-sun",
          originIata: "MIL",
          destIata: "KRK",
          departDate: "2027-01-15",
          returnDate: "2027-01-17",
          priceEur: 34,
        }),
      ],
      hotels: [
        makeHotelRow({
          id: "htl-krk-2027-01-15-fri-sun-g2-value",
          citySlug: "krakow",
          checkInDate: "2027-01-15",
          checkOutDate: "2027-01-17",
          tier: "value",
          name: "Stary Rynek House",
          priceTotalEur: 168,
          pricePerNightEur: 84,
        }),
      ],
    });

    const brokenCache: Pick<CacheClient, "set"> = {
      async set() {
        throw new Error("Redis connection refused");
      },
    };

    const handler = createBuildDealsHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET },
      repository,
      cache: brokenCache,
      logger: createCapturingLogger().logger,
      now: () => FIXED_NOW,
    });

    const partialRes = await handler(
      new Request("http://localhost:3000/api/cron/build-deals?guests=2", {
        method: "POST",
        headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
      }),
    );
    expect(partialRes.status).toBe(207);
    const partialSum = (await partialRes.json()) as BuildDealsSummary;
    expect(partialSum.status).toBe("partial");
    expect(partialSum.dealsUpserted).toBe(1);
    expect(partialSum.redisErrors).toBeGreaterThan(0);
    expect(dealRows.size).toBe(1);

    // skipCacheWarm=1 succeeds with 200 and warms 0 deal/trap keys
    const cache = new CacheClient(new MemoryCacheBackend());
    const skipHandler = createBuildDealsHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET },
      repository,
      cache,
      logger: createCapturingLogger().logger,
      now: () => FIXED_NOW,
    });
    const skipRes = await skipHandler(
      new Request(
        "http://localhost:3000/api/cron/build-deals?guests=2&skipCacheWarm=1",
        {
          headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );
    expect(skipRes.status).toBe(200);
    const skipSum = (await skipRes.json()) as BuildDealsSummary;
    expect(skipSum.redisKeysWarmed).toBe(0);
    expect(skipSum.freshnessCached).toBe(true);
  });

  it("compiles conflict-safe Drizzle upsert SQL preserving primary-key id on weekend_deals and trap_alerts", () => {
    const db = createDb("postgresql://user:pass@localhost:5432/oncrumbs");

    const dealSql = buildWeekendDealsUpsertQuery(db, [
      {
        id: buildWeekendDealId({
          originIata: "MIL",
          destCitySlug: "krakow",
          departDate: "2027-01-15",
          weekendWindow: "fri-sun",
          guests: 2,
        }),
        originIata: "MIL",
        destCitySlug: "krakow",
        weekendWindow: "fri-sun",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        guests: 2,
        flightId: "flt-mil-krk-2027-01-15-fri-sun",
        selectedHotelId: "htl-krk-2027-01-15-fri-sun-g2-value",
        hotelIds: ["htl-krk-2027-01-15-fri-sun-g2-value"],
        totalPerPersonEur: 118,
        totalGroupEur: 236,
        valueScore: 108,
        isRoccosPick: true,
        isTrap: false,
        trapReason: null,
        cachedAt: FIXED_NOW,
      },
    ]).toSQL();

    expect(dealSql.sql).toContain('insert into "weekend_deals"');
    expect(dealSql.sql).toContain(
      'on conflict ("origin_iata","dest_city_slug","weekend_window","depart_date","guests") do update set',
    );
    expect(dealSql.sql).not.toContain('"id" =');

    const trapSql = buildTrapAlertsUpsertQuery(db, [
      {
        id: "trap-mil-lon-2027-01-15-fri-sun",
        originIata: "MIL",
        destCitySlug: "london",
        weekendWindow: "fri-sun",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        flightPriceEur: 19,
        medianHotelNightEur: 240,
        totalSoloWeekendEur: 499,
        severityRatio: 12.63,
        headline:
          "Skipped: London. €19 flight, €240/night hotel = €499 solo total.",
        cachedAt: FIXED_NOW,
      },
    ]).toSQL();

    expect(trapSql.sql).toContain('insert into "trap_alerts"');
    expect(trapSql.sql).toContain(
      'on conflict ("origin_iata","dest_city_slug","weekend_window","depart_date") do update set',
    );
    expect(trapSql.sql).not.toContain('"id" =');
  });
});
