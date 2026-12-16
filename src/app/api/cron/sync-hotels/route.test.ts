import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import type { NewCachedHotelRow } from "@/db/schema";
import {
  buildCronFreshnessCacheKey,
  CacheClient,
  MemoryCacheBackend,
} from "@/lib/cache";
import {
  buildCachedHotelsUpsertQuery,
  buildHotelSlotKey,
  createHotelSyncHandler,
  type HotelSyncCity,
  type HotelSyncFreshnessRecord,
  type HotelSyncLogger,
  type HotelSyncRepository,
  type SyncHotelsSummary,
} from "@/lib/hotels/sync-worker";
import { HttpStatusError } from "@/lib/http";
import {
  createHotelProviderClient,
  type HotelProviderClient,
  type HotelRateRecord,
} from "@/lib/providers/hotels";
import { GET, POST } from "./route";

const TEST_CRON_SECRET = "test-hotel-cron-secret-at-least-16-chars";
const TEST_HOTEL_API_KEY = "stay_live_super_secret_should_never_leak";
const TEST_HOTEL_AFFILIATE_ID = "818288";
const FIXED_NOW = new Date("2026-12-16T09:00:00.000Z");

const SEED_CITIES: readonly HotelSyncCity[] = [
  {
    slug: "krakow",
    name: "Krakow",
    country: "Poland",
    iata: "KRK",
    centerLat: 50.0647,
    centerLng: 19.945,
  },
  {
    slug: "porto",
    name: "Porto",
    country: "Portugal",
    iata: "OPO",
    centerLat: 41.1579,
    centerLng: -8.6291,
  },
  {
    slug: "budapest",
    name: "Budapest",
    country: "Hungary",
    iata: "BUD",
    centerLat: 47.4979,
    centerLng: 19.0402,
  },
];

const originalEnv = {
  CRON_SECRET: process.env.CRON_SECRET,
  HOTEL_API_KEY: process.env.HOTEL_API_KEY,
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

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createInMemoryHotelRepository(options: {
  cities: readonly HotelSyncCity[];
  freshSlotKeys?: Iterable<string>;
}): {
  repository: HotelSyncRepository;
  storedRows: Map<string, NewCachedHotelRow>;
} {
  const storedRows = new Map<string, NewCachedHotelRow>();
  const freshSet = new Set<string>(options.freshSlotKeys ?? []);

  const repository: HotelSyncRepository = {
    async getDestinationCities() {
      return [...options.cities];
    },
    async getFreshSlotKeys() {
      return new Set(freshSet);
    },
    async upsertCachedHotels(rows) {
      for (const row of rows) {
        const key = `${row.citySlug}|${row.weekendWindow}|${row.checkInDate}|${row.guests}|${row.tier}`;
        storedRows.set(key, row);
        freshSet.add(
          buildHotelSlotKey({
            citySlug: row.citySlug,
            weekendWindow: row.weekendWindow,
            checkInDate: row.checkInDate,
            guests: row.guests as 1 | 2,
          }),
        );
      }
      return rows.length;
    },
  };

  return { repository, storedRows };
}

function createCapturingLogger(): {
  logger: HotelSyncLogger;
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

function makeFixtureRates(city: HotelSyncCity): HotelRateRecord[] {
  return [
    {
      provider: "stayingapi",
      providerHotelId: `${city.slug}-budget`,
      name: `${city.name} Corner Inn`,
      partnerName: "Booking.com",
      platform: "booking",
      stars: 3,
      rating: 7.8,
      reviewCount: 410,
      latitude: city.centerLat + 0.008,
      longitude: city.centerLng + 0.008,
      city: city.name,
      sourceUrl: `https://www.booking.com/hotel/eu/${city.slug}-budget.html`,
      priceTotalEur: 140,
      pricePerNightEur: 70,
      nights: 2,
      freeCancellation: true,
      amenities: ["wifi"],
    },
    {
      provider: "stayingapi",
      providerHotelId: `${city.slug}-value`,
      name: `${city.name} Central House`,
      partnerName: "Booking.com",
      platform: "booking",
      stars: 4,
      rating: 8.7,
      reviewCount: 920,
      latitude: city.centerLat + 0.003,
      longitude: city.centerLng + 0.003,
      city: city.name,
      sourceUrl: `https://www.booking.com/hotel/eu/${city.slug}-value.html`,
      priceTotalEur: 184,
      pricePerNightEur: 92,
      nights: 2,
      freeCancellation: true,
      boardName: "Breakfast included",
      amenities: ["wifi", "breakfast"],
    },
    {
      provider: "stayingapi",
      providerHotelId: `${city.slug}-upgrade`,
      name: `${city.name} Grand Residence`,
      partnerName: "Booking.com",
      platform: "booking",
      stars: 4,
      rating: 9.2,
      reviewCount: 680,
      latitude: city.centerLat + 0.001,
      longitude: city.centerLng + 0.001,
      city: city.name,
      sourceUrl: `https://www.booking.com/hotel/eu/${city.slug}-upgrade.html`,
      priceTotalEur: 276,
      pricePerNightEur: 138,
      nights: 2,
      boardName: "Breakfast included",
      amenities: ["late_checkout", "spa"],
    },
  ];
}

describe("POST / GET /api/cron/sync-hotels", () => {
  it("enforces header-only CRON_SECRET auth and rejects invalid query params with 400", async () => {
    delete process.env.CRON_SECRET;

    const unconfigured = await POST(
      new NextRequest("http://localhost:3000/api/cron/sync-hotels", {
        method: "POST",
      }),
    );
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.headers.get("cache-control")).toBe("no-store");

    process.env.CRON_SECRET = TEST_CRON_SECRET;

    // Query-string secret rejected (must be header-only)
    const queryAttempt = await GET(
      new NextRequest(
        `http://localhost:3000/api/cron/sync-hotels?secret=${TEST_CRON_SECRET}`,
      ),
    );
    expect(queryAttempt.status).toBe(401);

    const wrongToken = await POST(
      new NextRequest("http://localhost:3000/api/cron/sync-hotels", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-secret-token" },
      }),
    );
    expect(wrongToken.status).toBe(401);

    // Invalid query params return 400 after valid auth
    const handler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository: createInMemoryHotelRepository({ cities: SEED_CITIES })
        .repository,
      hotelsClient: {
        provider: "stayingapi",
        searchRates: vi.fn(),
      },
    });

    const badBatch = await handler(
      new Request("http://localhost:3000/api/cron/sync-hotels?batchIndex=1", {
        headers: { "X-Cron-Secret": TEST_CRON_SECRET },
      }),
    );
    expect(badBatch.status).toBe(400);

    const badConcurrency = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?concurrency=99&guests=3",
        {
          headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );
    expect(badConcurrency.status).toBe(400);
  });

  it("ingests real StayingAPI fixtures through curateWeekendHotels + tracked Booking.com links + Redis freshness with zero secret leaks", async () => {
    const { repository, storedRows } = createInMemoryHotelRepository({
      cities: SEED_CITIES,
    });
    const cache = new CacheClient(new MemoryCacheBackend());
    const { logger, infoLogs, errorLogs } = createCapturingLogger();

    const stayingClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: TEST_HOTEL_API_KEY,
      sleep: vi.fn(async () => {}),
      now: () => FIXED_NOW.getTime(),
      fetchImpl: async (input) => {
        const url = new URL(String(input));
        const location = url.searchParams.get("location") ?? "";
        const city =
          SEED_CITIES.find((item) =>
            location.toLowerCase().startsWith(item.name.toLowerCase()),
          ) ?? SEED_CITIES[0];

        return jsonResponse({
          data: [
            {
              id: `stays_booking_${city.slug}_1`,
              platform: "booking",
              platformListingId: `${city.slug}-corner`,
              url: `https://www.booking.com/hotel/pt/${city.slug}-corner.html?aid=strip_me`,
              name: `${city.name} Corner Inn`,
              location: {
                lat: city.centerLat + 0.006,
                lng: city.centerLng + 0.006,
                city: city.name,
                country: city.country,
              },
              starRating: 3,
              guestRating: 7.9,
              reviewCount: 410,
              amenities: ["wifi", "free_cancellation"],
              price: { currency: "EUR", nightlyPrice: 70, totalPrice: 140, nights: 2 },
            },
            {
              id: `stays_booking_${city.slug}_2`,
              platform: "booking",
              platformListingId: `${city.slug}-central`,
              url: `https://www.booking.com/hotel/pt/${city.slug}-central.html`,
              name: `${city.name} Central House`,
              location: {
                lat: city.centerLat + 0.002,
                lng: city.centerLng + 0.002,
                city: city.name,
                country: city.country,
              },
              starRating: 4,
              guestRating: 8.8,
              reviewCount: 950,
              amenities: ["breakfast", "free_cancellation"],
              price: { currency: "EUR", nightlyPrice: 92, totalPrice: 184, nights: 2 },
            },
            {
              id: `stays_booking_${city.slug}_3`,
              platform: "booking",
              platformListingId: `${city.slug}-grand`,
              url: `https://www.booking.com/hotel/pt/${city.slug}-grand.html`,
              name: `${city.name} Grand Residence`,
              location: {
                lat: city.centerLat + 0.001,
                lng: city.centerLng + 0.001,
                city: city.name,
                country: city.country,
              },
              starRating: 4,
              guestRating: 9.2,
              reviewCount: 620,
              amenities: ["breakfast", "late_checkout"],
              price: { currency: "EUR", nightlyPrice: 136, totalPrice: 272, nights: 2 },
            },
          ],
          meta: {
            requestId: "req_hotel_sync_1",
            currency: "EUR",
            creditsCharged: 5,
          },
        });
      },
    });

    const handler = createHotelSyncHandler({
      env: {
        CRON_SECRET: TEST_CRON_SECRET,
        HOTEL_API_PROVIDER: "stayingapi",
        HOTEL_API_KEY: TEST_HOTEL_API_KEY,
        HOTEL_AFFILIATE_ID: TEST_HOTEL_AFFILIATE_ID,
      },
      repository,
      hotelsClient: stayingClient,
      cache,
      logger,
      now: () => FIXED_NOW,
      sleep: vi.fn(async () => {}),
      runId: "run-hotels-001",
    });

    const response = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?cities=porto,krakow&weekendCount=1&windows=fri-sun&guests=2&minDelayMs=0",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );

    expect(response.status).toBe(200);
    const summary = (await response.json()) as SyncHotelsSummary;
    expect(summary.ok).toBe(true);
    expect(summary.status).toBe("ok");
    expect(summary.provider).toBe("stayingapi");
    expect(summary.tasksPlanned).toBe(2);
    expect(summary.tasksSucceeded).toBe(2);
    expect(summary.tasksFailed).toBe(0);
    expect(summary.apiRequestsTotal).toBe(2);
    expect(summary.creditsChargedTotal).toBe(10);
    expect(summary.rowsUpsertedTotal).toBe(6); // 3 tiers x 2 cities
    expect(summary.freshnessCached).toBe(true);
    expect(storedRows.size).toBe(6);

    const portoValueRow = Array.from(storedRows.values()).find(
      (row) => row.citySlug === "porto" && row.tier === "value",
    );
    expect(portoValueRow).toBeDefined();
    expect(portoValueRow!.priceTotalEur).toBe(184);
    expect(portoValueRow!.meetsQualityFloor).toBe(true);
    const parsedLink = new URL(portoValueRow!.affiliateUrl);
    expect(parsedLink.origin).toBe("https://www.booking.com");
    expect(parsedLink.searchParams.get("aid")).toBe(TEST_HOTEL_AFFILIATE_ID);
    expect(parsedLink.searchParams.get("label")).toBe(
      "oc_cron_sync_hotels_porto_value_fri_sun",
    );
    expect(parsedLink.searchParams.get("selected_currency")).toBe("EUR");

    const freshness = await cache.get<HotelSyncFreshnessRecord>(
      buildCronFreshnessCacheKey("hotels"),
      { now: FIXED_NOW },
    );
    expect(freshness?.data).toMatchObject({
      job: "hotels",
      runId: "run-hotels-001",
      provider: "stayingapi",
      status: "ok",
      rowsUpserted: 6,
      creditsChargedTotal: 10,
    });

    // Zero secret leakage in logs or JSON response
    const serialized = JSON.stringify({ summary, infoLogs, errorLogs });
    expect(serialized).not.toContain(TEST_CRON_SECRET);
    expect(serialized).not.toContain(TEST_HOTEL_API_KEY);
    expect(errorLogs).toHaveLength(0);
  });

  it("enforces bounded concurrency throttling and dispatch pacing (minDelayMs)", async () => {
    const { repository } = createInMemoryHotelRepository({
      cities: SEED_CITIES,
    });

    let activeInFlight = 0;
    let peakInFlight = 0;
    let clockMs = FIXED_NOW.getTime();
    const sleepCalls: number[] = [];

    const mockClient: Pick<HotelProviderClient, "provider" | "searchRates"> = {
      provider: "liteapi",
      async searchRates(params) {
        activeInFlight += 1;
        peakInFlight = Math.max(peakInFlight, activeInFlight);
        await new Promise((resolve) => setTimeout(resolve, 15));
        activeInFlight -= 1;

        const city =
          SEED_CITIES.find((item) => item.name === params.cityName) ??
          SEED_CITIES[0];
        return {
          provider: "liteapi",
          currency: "EUR",
          endpoint: "/hotels/rates",
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          nights: 2,
          guests: params.guests ?? 2,
          hotels: makeFixtureRates(city),
          attempts: 1,
          elapsedMs: 15,
          fetchedAt: new Date(clockMs).toISOString(),
        };
      },
    };

    const handler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository,
      hotelsClient: mockClient,
      cache: new CacheClient(new MemoryCacheBackend()),
      logger: createCapturingLogger().logger,
      now: () => new Date(clockMs),
      sleep: async (ms) => {
        sleepCalls.push(ms);
        clockMs += ms;
      },
    });

    // 3 cities x 2 windows = 6 tasks with concurrency=2 and minDelayMs=300
    const res = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun,sat-mon&concurrency=2&minDelayMs=300",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );

    expect(res.status).toBe(200);
    const summary = (await res.json()) as SyncHotelsSummary;
    expect(summary.tasksPlanned).toBe(6);
    expect(summary.tasksSucceeded).toBe(6);
    expect(peakInFlight).toBeLessThanOrEqual(2);
    // 1st dispatch runs immediately; remaining 5 dispatches wait 300ms each
    expect(sleepCalls).toEqual([300, 300, 300, 300, 300]);
  });

  it("enforces maxRequests, maxCredits, maxDurationMs quota budgets and skips fresh cached slots unless force=1", async () => {
    const { repository } = createInMemoryHotelRepository({
      cities: SEED_CITIES,
    });
    const searchMock = vi.fn<HotelProviderClient["searchRates"]>(
      async (params) => {
        const city =
          SEED_CITIES.find((item) => item.name === params.cityName) ??
          SEED_CITIES[0];
        return {
          provider: "stayingapi",
          currency: "EUR",
          endpoint: "/v1/search",
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          nights: 2,
          guests: params.guests ?? 2,
          hotels: makeFixtureRates(city),
          creditsCharged: 6,
          attempts: 1,
          elapsedMs: 10,
          fetchedAt: FIXED_NOW.toISOString(),
        };
      },
    );

    const handler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository,
      hotelsClient: { provider: "stayingapi", searchRates: searchMock },
      cache: new CacheClient(new MemoryCacheBackend()),
      logger: createCapturingLogger().logger,
      now: () => FIXED_NOW,
      sleep: vi.fn(async () => {}),
    });

    // 1) maxRequests=2 across 6 planned tasks -> runs 2, skips 4 cleanly with HTTP 200
    const res1 = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun,sat-mon&concurrency=1&minDelayMs=0&maxRequests=2",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    expect(res1.status).toBe(200);
    const sum1 = (await res1.json()) as SyncHotelsSummary;
    expect(sum1.apiRequestsTotal).toBe(2);
    expect(sum1.tasksSucceeded).toBe(2);
    expect(sum1.tasksSkippedBudget).toBe(4);
    expect(sum1.budgetExhausted).toBe(true);
    expect(sum1.budgetExhaustedReason).toBe("max_requests");

    // 2) Second run skips the 2 already-fresh slots (0 quota spent!) and enforces maxCredits=10 (2 calls x 6 = 12 >= 10 -> stops before 3rd!)
    const res2 = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun,sat-mon&concurrency=1&minDelayMs=0&maxRequests=10&maxCredits=10",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    expect(res2.status).toBe(200);
    const sum2 = (await res2.json()) as SyncHotelsSummary;
    expect(sum2.tasksSkippedFresh).toBe(2);
    expect(sum2.tasksSucceeded).toBe(2);
    expect(sum2.creditsChargedTotal).toBe(12);
    expect(sum2.tasksSkippedBudget).toBe(2);
    expect(sum2.budgetExhaustedReason).toBe("max_credits");

    // 3) force=1 bypasses freshness skip and re-fetches even cached slots
    searchMock.mockClear();
    const resForce = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?cities=porto&weekendCount=1&windows=fri-sun&concurrency=1&minDelayMs=0&force=1",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    const sumForce = (await resForce.json()) as SyncHotelsSummary;
    expect(sumForce.tasksSkippedFresh).toBe(0);
    expect(sumForce.tasksSucceeded).toBe(1);
    expect(searchMock).toHaveBeenCalledTimes(1);

    // 4) maxDurationMs stops cleanly when elapsed wall-clock crosses budget
    let tickMs = FIXED_NOW.getTime();
    const durationHandler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository: createInMemoryHotelRepository({ cities: SEED_CITIES })
        .repository,
      hotelsClient: {
        provider: "liteapi",
        async searchRates(params) {
          tickMs += 1_500;
          return {
            provider: "liteapi",
            currency: "EUR",
            endpoint: "/hotels/rates",
            checkIn: params.checkIn,
            checkOut: params.checkOut,
            nights: 2,
            guests: 2,
            hotels: makeFixtureRates(SEED_CITIES[0]),
            attempts: 1,
            elapsedMs: 1_500,
            fetchedAt: new Date(tickMs).toISOString(),
          };
        },
      },
      cache: new CacheClient(new MemoryCacheBackend()),
      logger: createCapturingLogger().logger,
      now: () => new Date(tickMs),
      sleep: vi.fn(async () => {}),
    });

    const resDur = await durationHandler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun&concurrency=1&minDelayMs=0&maxDurationMs=1200",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    const sumDur = (await resDur.json()) as SyncHotelsSummary;
    expect(sumDur.tasksSucceeded).toBe(1);
    expect(sumDur.tasksSkippedBudget).toBe(2);
    expect(sumDur.budgetExhaustedReason).toBe("max_duration");
  });

  it("halts immediately on upstream HTTP 429 (207 partial vs 502 all-failed) and builds conflict-safe Drizzle upsert SQL", async () => {
    const { repository } = createInMemoryHotelRepository({
      cities: SEED_CITIES,
    });
    const cache = new CacheClient(new MemoryCacheBackend());
    let callNum = 0;

    const partialHandler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository,
      hotelsClient: {
        provider: "liteapi",
        async searchRates(params) {
          callNum += 1;
          if (callNum === 1) {
            return {
              provider: "liteapi",
              currency: "EUR",
              endpoint: "/hotels/rates",
              checkIn: params.checkIn,
              checkOut: params.checkOut,
              nights: 2,
              guests: 2,
              hotels: makeFixtureRates(SEED_CITIES[0]),
              attempts: 1,
              elapsedMs: 5,
              fetchedAt: FIXED_NOW.toISOString(),
            };
          }
          throw new HttpStatusError({
            url: "https://api.liteapi.travel/v3.0/hotels/rates",
            method: "POST",
            attempts: 3,
            elapsedMs: 400,
            retryable: true,
            status: 429,
            statusText: "Too Many Requests",
          });
        },
      },
      cache,
      logger: createCapturingLogger().logger,
      now: () => FIXED_NOW,
      sleep: vi.fn(async () => {}),
    });

    // 3 cities, concurrency=1: #1 succeeds, #2 gets 429, #3 is skipped_budget (never hammers upstream!)
    const partialRes = await partialHandler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun&concurrency=1&minDelayMs=0",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    expect(partialRes.status).toBe(207);
    const partialSummary = (await partialRes.json()) as SyncHotelsSummary;
    expect(partialSummary.status).toBe("partial");
    expect(partialSummary.tasksSucceeded).toBe(1);
    expect(partialSummary.tasksFailed).toBe(1);
    expect(partialSummary.tasksSkippedBudget).toBe(1);
    expect(partialSummary.budgetExhaustedReason).toBe("rate_limited");
    expect(partialSummary.freshnessCached).toBe(true);
    expect(callNum).toBe(2);

    // All tasks failing -> HTTP 502 and freshness NOT overwritten
    const failCache = new CacheClient(new MemoryCacheBackend());
    const allFailHandler = createHotelSyncHandler({
      env: { CRON_SECRET: TEST_CRON_SECRET, HOTEL_API_KEY: TEST_HOTEL_API_KEY },
      repository: createInMemoryHotelRepository({ cities: [SEED_CITIES[0]] })
        .repository,
      hotelsClient: {
        provider: "liteapi",
        async searchRates() {
          throw new Error("Upstream unavailable");
        },
      },
      cache: failCache,
      logger: createCapturingLogger().logger,
      now: () => FIXED_NOW,
      sleep: vi.fn(async () => {}),
    });

    const failRes = await allFailHandler(
      new Request(
        "http://localhost:3000/api/cron/sync-hotels?weekendCount=1&windows=fri-sun&concurrency=1&minDelayMs=0",
        { headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    expect(failRes.status).toBe(502);
    const failSummary = (await failRes.json()) as SyncHotelsSummary;
    expect(failSummary.status).toBe("failed");
    expect(failSummary.freshnessCached).toBe(false);

    // Verify Drizzle ON CONFLICT SQL preserves primary-key `id`
    const db = createDb("postgresql://user:pass@localhost:5432/oncrumbs");
    const sqlQuery = buildCachedHotelsUpsertQuery(db, [
      {
        id: "htl-porto-2026-12-18-fri-sun-g2-value",
        citySlug: "porto",
        weekendWindow: "fri-sun",
        checkInDate: "2026-12-18",
        checkOutDate: "2026-12-20",
        guests: 2,
        tier: "value",
        name: "Porto Central House",
        stars: 4,
        rating: 8.7,
        reviewCount: 920,
        distanceKm: 0.45,
        perks: ["Free cancellation", "Breakfast included"],
        priceTotalEur: 184,
        pricePerNightEur: 92,
        affiliateUrl: "https://www.booking.com/hotel/pt/porto-central.html",
        partnerName: "Booking.com",
        meetsQualityFloor: true,
        foundAt: FIXED_NOW,
        expiresAt: new Date(FIXED_NOW.getTime() + 6 * 3_600_000),
      },
    ]).toSQL();

    expect(sqlQuery.sql).toContain('insert into "cached_hotels"');
    expect(sqlQuery.sql).toContain(
      'on conflict ("city_slug","weekend_window","check_in_date","guests","tier") do update set',
    );
    expect(sqlQuery.sql).not.toContain('"id" =');
  });
});
