import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import type { NewCachedFlightRow } from "@/db/schema";
import {
  buildCronFreshnessCacheKey,
  CacheClient,
  MemoryCacheBackend,
} from "@/lib/cache";
import {
  buildCachedFlightsUpsertQuery,
  createFlightSyncHandler,
  getDistinctDepartureMonths,
  type FlightSyncFreshnessRecord,
  type FlightSyncLogger,
  type FlightSyncRepository,
  type SyncFlightsSummary,
} from "@/lib/flights/sync-worker";
import { createTravelpayoutsClient } from "@/lib/providers/travelpayouts";
import { GET, POST } from "./route";

const TEST_CRON_SECRET = "test-cron-secret-value-at-least-16-chars";
const TEST_TP_TOKEN = "tp-live-secret-token-should-never-leak";
const TEST_TP_MARKER = "512345";
const TEST_TP_TRS = "301999";
const FIXED_NOW = new Date("2026-12-15T10:00:00.000Z");

const originalEnv = {
  CRON_SECRET: process.env.CRON_SECRET,
  TRAVELPAYOUTS_API_TOKEN: process.env.TRAVELPAYOUTS_API_TOKEN,
  TRAVELPAYOUTS_MARKER: process.env.TRAVELPAYOUTS_MARKER,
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

function createInMemoryRepository(options: {
  launchHubs: string[];
  destinations: string[];
}): {
  repository: FlightSyncRepository;
  storedRows: Map<string, NewCachedFlightRow>;
} {
  const storedRows = new Map<string, NewCachedFlightRow>();

  const repository: FlightSyncRepository = {
    async getLaunchHubIatas() {
      return [...options.launchHubs];
    },
    async getDestinationIatas() {
      return [...options.destinations];
    },
    async upsertCachedFlights(rows) {
      for (const row of rows) {
        const key = `${row.originIata}|${row.destIata}|${row.weekendWindow}|${row.departDate}`;
        storedRows.set(key, row);
      }
      return rows.length;
    },
  };

  return { repository, storedRows };
}

function createCapturingLogger(): {
  logger: FlightSyncLogger;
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

// Realistic Travelpayouts Data API v3 wire fixtures keyed by `ORIGIN:YYYY-MM`
const TRAVELPAYOUTS_FIXTURES: Readonly<Record<string, unknown[]>> = {
  "MIL:2026-12": [
    // Valid Fri-Sun direct Porto fare (wins dedupe against 1-stop €35 below)
    {
      origin: "MIL",
      destination: "OPO",
      origin_airport: "BGY",
      destination_airport: "OPO",
      price: 38,
      airline: "FR",
      flight_number: "4512",
      departure_at: "2026-12-18T17:45:00+01:00",
      return_at: "2026-12-20T20:15:00+00:00",
      transfers: 0,
      return_transfers: 0,
      duration: 315,
      duration_to: 160,
      duration_back: 155,
      link: "/search/MIL1812OPO20121?t=FR4512",
      expires_at: "2026-12-17T12:00:00Z",
    },
    // Competing 1-stop €35 Porto fare on same weekend -> deduplicated
    {
      origin: "MIL",
      destination: "OPO",
      origin_airport: "MXP",
      destination_airport: "OPO",
      price: 35,
      airline: "VY",
      flight_number: "6302",
      departure_at: "2026-12-18T14:10:00+01:00",
      return_at: "2026-12-20T21:00:00+00:00",
      transfers: 1,
      return_transfers: 1,
      duration: 620,
      duration_to: 310,
      duration_back: 310,
      link: "/search/MIL1812OPO20121?t=VY6302",
    },
    // Midweek Tue-Thu fare -> rejected (outside weekend windows)
    {
      origin: "MIL",
      destination: "KRK",
      origin_airport: "BGY",
      destination_airport: "KRK",
      price: 22,
      airline: "FR",
      flight_number: "1100",
      departure_at: "2026-12-22T11:00:00+01:00",
      return_at: "2026-12-24T15:00:00+01:00",
      transfers: 0,
      return_transfers: 0,
      duration: 220,
      duration_to: 110,
      duration_back: 110,
      link: "/search/MIL2212KRK24121?t=FR1100",
    },
    // Non-EU unlisted destination JFK -> rejected (not in cities table)
    {
      origin: "MIL",
      destination: "JFK",
      origin_airport: "MXP",
      destination_airport: "JFK",
      price: 410,
      airline: "AZ",
      flight_number: "604",
      departure_at: "2026-12-18T12:00:00+01:00",
      return_at: "2026-12-20T22:00:00-05:00",
      transfers: 0,
      return_transfers: 0,
      duration: 940,
      duration_to: 470,
      duration_back: 470,
      link: "/search/MIL1812JFK20121?t=AZ604",
    },
  ],
  "MIL:2027-01": [
    // Valid Fri-Mon Krakow fare in January
    {
      origin: "MIL",
      destination: "KRK",
      origin_airport: "BGY",
      destination_airport: "KRK",
      price: 34,
      airline: "W6",
      flight_number: "1204",
      departure_at: "2027-01-15T18:10:00+01:00",
      return_at: "2027-01-18T20:25:00+01:00",
      transfers: 0,
      return_transfers: 0,
      duration: 230,
      duration_to: 115,
      duration_back: 115,
      link: "/search/MIL1501KRK18011?t=W61204",
    },
  ],
  "ROM:2026-12": [
    // Valid Sat-Mon Budapest fare
    {
      origin: "ROM",
      destination: "BUD",
      origin_airport: "FCO",
      destination_airport: "BUD",
      price: 36,
      airline: "W6",
      flight_number: "2340",
      departure_at: "2026-12-19T09:15:00+01:00",
      return_at: "2026-12-21T20:40:00+01:00",
      transfers: 0,
      return_transfers: 0,
      duration: 210,
      duration_to: 105,
      duration_back: 105,
      link: "/search/ROM1912BUD21121?t=W62340",
    },
  ],
  "ROM:2027-01": [],
};

describe("/api/cron/sync-flights security & validation", () => {
  it("enforces CRON_SECRET via headers only (503 unconfigured, 401 unauthorized/query-param)", async () => {
    delete process.env.CRON_SECRET;

    const missingConfigRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/sync-flights"),
    );
    expect(missingConfigRes.status).toBe(503);
    expect(missingConfigRes.headers.get("cache-control")).toBe("no-store");

    process.env.CRON_SECRET = TEST_CRON_SECRET;

    const missingHeaderRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/sync-flights"),
    );
    expect(missingHeaderRes.status).toBe(401);

    // Passing secret in query string must be rejected
    const querySecretRes = await GET(
      new NextRequest(
        `http://localhost:3000/api/cron/sync-flights?secret=${TEST_CRON_SECRET}`,
      ),
    );
    expect(querySecretRes.status).toBe(401);

    const wrongBearerRes = await POST(
      new NextRequest("http://localhost:3000/api/cron/sync-flights", {
        method: "POST",
        headers: { authorization: "Bearer wrong-secret-value-1234" },
      }),
    );
    expect(wrongBearerRes.status).toBe(401);
  });

  it("rejects malformed query parameters (400) and missing provider/DB config (503)", async () => {
    process.env.CRON_SECRET = TEST_CRON_SECRET;

    const badHubRes = await GET(
      new NextRequest(
        "http://localhost:3000/api/cron/sync-flights?hubs=INVALID_IATA",
        {
          headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );
    expect(badHubRes.status).toBe(400);

    const missingBatchSizeRes = await GET(
      new NextRequest(
        "http://localhost:3000/api/cron/sync-flights?batchIndex=1",
        {
          headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
        },
      ),
    );
    expect(missingBatchSizeRes.status).toBe(400);

    delete process.env.TRAVELPAYOUTS_API_TOKEN;
    delete process.env.TRAVELPAYOUTS_MARKER;
    const missingProviderRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/sync-flights", {
        headers: { "x-cron-secret": TEST_CRON_SECRET },
      }),
    );
    expect(missingProviderRes.status).toBe(503);
    const body = (await missingProviderRes.json()) as {
      ok: boolean;
      missingKeys?: string[];
    };
    expect(body.ok).toBe(false);
    expect(body.missingKeys).toEqual([
      "TRAVELPAYOUTS_API_TOKEN",
      "TRAVELPAYOUTS_MARKER",
    ]);
  });
});

describe("/api/cron/sync-flights fixture-backed integration", () => {
  it("batches origin hubs end-to-end from Travelpayouts fixtures into cached_flights and Redis freshness", async () => {
    const requestedUrls: URL[] = [];
    const seenTokens: Array<string | null> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      requestedUrls.push(url);
      seenTokens.push(new Headers(init?.headers).get("x-access-token"));

      const origin = url.searchParams.get("origin") ?? "";
      const departureAt = url.searchParams.get("departure_at") ?? "";
      const key = `${origin}:${departureAt}`;
      return jsonResponse({
        success: true,
        currency: "eur",
        data: TRAVELPAYOUTS_FIXTURES[key] ?? [],
      });
    };

    const { repository, storedRows } = createInMemoryRepository({
      launchHubs: ["MIL", "ROM"],
      destinations: ["OPO", "KRK", "BUD", "LIS"],
    });
    const memoryBackend = new MemoryCacheBackend({
      now: () => FIXED_NOW.getTime(),
    });
    const cache = new CacheClient(memoryBackend, { now: () => FIXED_NOW });
    const { logger, infoLogs, errorLogs } = createCapturingLogger();

    const handler = createFlightSyncHandler({
      env: {
        CRON_SECRET: TEST_CRON_SECRET,
        TRAVELPAYOUTS_API_TOKEN: TEST_TP_TOKEN,
        TRAVELPAYOUTS_MARKER: TEST_TP_MARKER,
        TRAVELPAYOUTS_TRS: TEST_TP_TRS,
      },
      repository,
      travelpayouts: createTravelpayoutsClient({
        token: TEST_TP_TOKEN,
        fetchImpl: mockFetch,
        sleep: async () => {},
        now: () => FIXED_NOW.getTime(),
      }),
      cache,
      logger,
      now: () => FIXED_NOW,
      runId: "run-sync-ok-1",
    });

    const response = await handler(
      new Request("http://localhost:3000/api/cron/sync-flights?concurrency=2", {
        method: "GET",
        headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const summary = (await response.json()) as SyncFlightsSummary;
    expect(summary).toMatchObject({
      ok: true,
      runId: "run-sync-ok-1",
      status: "ok",
      monthsQueried: getDistinctDepartureMonths(FIXED_NOW, 6),
      hubsTotal: 2,
      hubsSucceeded: 2,
      hubsFailed: 0,
      apiRequestsTotal: 4, // 2 hubs x 2 months (2026-12, 2027-01)
      rawFaresTotal: 6,
      normalizedFlightsTotal: 3,
      rowsUpsertedTotal: 3,
      deduplicatedTotal: 1,
      rejectedTotal: 2, // 1 midweek + 1 unlisted JFK
      freshnessCached: true,
    });

    // All upstream calls authenticated via header only and forced to EUR
    expect(seenTokens).toEqual([
      TEST_TP_TOKEN,
      TEST_TP_TOKEN,
      TEST_TP_TOKEN,
      TEST_TP_TOKEN,
    ]);
    for (const url of requestedUrls) {
      expect(url.searchParams.get("currency")).toBe("eur");
      expect(url.searchParams.get("one_way")).toBe("false");
      expect(url.searchParams.get("token")).toBeNull();
    }

    // Verify persisted cached_flights rows & affiliate deep-links
    expect(storedRows.size).toBe(3);
    const milPorto = storedRows.get("MIL|OPO|fri-sun|2026-12-18");
    expect(milPorto).toMatchObject({
      id: "flt-mil-opo-2026-12-18-fri-sun",
      originIata: "MIL",
      destIata: "OPO",
      weekendWindow: "fri-sun",
      departDate: "2026-12-18",
      returnDate: "2026-12-20",
      airline: "Ryanair",
      stops: 0,
      durationMin: 160,
      priceEur: 38,
      partnerName: "Aviasales",
    });

    const affiliateUrl = new URL(milPorto!.affiliateUrl);
    expect(affiliateUrl.origin).toBe("https://tp.media");
    expect(affiliateUrl.searchParams.get("marker")).toBe(TEST_TP_MARKER);
    expect(affiliateUrl.searchParams.get("trs")).toBe(TEST_TP_TRS);
    expect(affiliateUrl.searchParams.get("sub_id")).toBe(
      "oc_cron_sync_flights_mil_opo_fri_sun",
    );

    // Verify Redis/memory cron freshness metadata
    const freshness = await cache.get<FlightSyncFreshnessRecord>(
      buildCronFreshnessCacheKey("flights"),
      { now: FIXED_NOW },
    );
    expect(freshness?.data).toMatchObject({
      job: "flights",
      runId: "run-sync-ok-1",
      status: "ok",
      hubsSucceeded: 2,
      hubsFailed: 0,
      rowsUpserted: 3,
    });

    // Verify structured metrics logging & zero secret leakage
    expect(errorLogs).toHaveLength(0);
    expect(infoLogs).toHaveLength(1);
    expect(infoLogs[0]).toMatchObject({
      event: "cron.sync_flights.completed",
      runId: "run-sync-ok-1",
      status: "ok",
      rowsUpsertedTotal: 3,
    });
    const combinedLogs = JSON.stringify({ summary, infoLogs, errorLogs });
    expect(combinedLogs).not.toContain(TEST_TP_TOKEN);
    expect(combinedLogs).not.toContain(TEST_CRON_SECRET);
  });

  it("isolates per-hub upstream errors so healthy hubs persist (207 partial) and returns 502 if all hubs fail", async () => {
    const partialFetch: typeof fetch = async (input) => {
      const url = new URL(String(input));
      const origin = url.searchParams.get("origin") ?? "";
      const departureAt = url.searchParams.get("departure_at") ?? "";

      if (origin === "LON") {
        return new Response("upstream unavailable", {
          status: 503,
          statusText: "Service Unavailable",
        });
      }

      return jsonResponse({
        success: true,
        currency: "eur",
        data: TRAVELPAYOUTS_FIXTURES[`${origin}:${departureAt}`] ?? [],
      });
    };

    const { repository, storedRows } = createInMemoryRepository({
      launchHubs: ["MIL", "LON", "ROM"],
      destinations: ["OPO", "KRK", "BUD"],
    });
    const cache = new CacheClient(
      new MemoryCacheBackend({ now: () => FIXED_NOW.getTime() }),
      { now: () => FIXED_NOW },
    );
    const { logger, infoLogs, errorLogs } = createCapturingLogger();

    const partialHandler = createFlightSyncHandler({
      env: {
        CRON_SECRET: TEST_CRON_SECRET,
        TRAVELPAYOUTS_API_TOKEN: TEST_TP_TOKEN,
        TRAVELPAYOUTS_MARKER: TEST_TP_MARKER,
      },
      repository,
      travelpayouts: createTravelpayoutsClient({
        token: TEST_TP_TOKEN,
        maxRetries: 1,
        fetchImpl: partialFetch,
        sleep: async () => {},
        now: () => FIXED_NOW.getTime(),
      }),
      cache,
      logger,
      now: () => FIXED_NOW,
      runId: "run-partial-1",
    });

    const partialRes = await partialHandler(
      new Request("http://localhost:3000/api/cron/sync-flights", {
        method: "POST",
        headers: { "x-cron-secret": TEST_CRON_SECRET },
      }),
    );

    expect(partialRes.status).toBe(207);
    const partialBody = (await partialRes.json()) as SyncFlightsSummary;
    expect(partialBody).toMatchObject({
      ok: true,
      status: "partial",
      hubsTotal: 3,
      hubsSucceeded: 2,
      hubsFailed: 1,
      rowsUpsertedTotal: 3,
      freshnessCached: true,
    });

    const lonHub = partialBody.hubs.find((h) => h.originIata === "LON");
    expect(lonHub).toMatchObject({
      originIata: "LON",
      status: "error",
      errorCode: "HTTP_STATUS_ERROR",
      rowsUpserted: 0,
    });
    expect(storedRows.size).toBe(3); // MIL + ROM rows persisted cleanly
    expect(errorLogs).toHaveLength(1);
    expect(errorLogs[0]).toMatchObject({
      event: "cron.sync_flights.hub_error",
      originIata: "LON",
      errorCode: "HTTP_STATUS_ERROR",
    });
    expect(infoLogs).toHaveLength(1);

    // All-hubs-failed -> HTTP 502 and freshness cache NOT overwritten
    const allFailCache = new CacheClient(
      new MemoryCacheBackend({ now: () => FIXED_NOW.getTime() }),
      { now: () => FIXED_NOW },
    );
    const allFailLogs = createCapturingLogger();
    const allFailHandler = createFlightSyncHandler({
      env: {
        CRON_SECRET: TEST_CRON_SECRET,
        TRAVELPAYOUTS_API_TOKEN: TEST_TP_TOKEN,
        TRAVELPAYOUTS_MARKER: TEST_TP_MARKER,
      },
      repository,
      travelpayouts: createTravelpayoutsClient({
        token: TEST_TP_TOKEN,
        maxRetries: 0,
        fetchImpl: async () => new Response("down", { status: 502 }),
        sleep: async () => {},
        now: () => FIXED_NOW.getTime(),
      }),
      cache: allFailCache,
      logger: allFailLogs.logger,
      now: () => FIXED_NOW,
      runId: "run-failed-1",
    });

    const failRes = await allFailHandler(
      new Request("http://localhost:3000/api/cron/sync-flights?hubs=MIL,LON", {
        headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
      }),
    );

    expect(failRes.status).toBe(502);
    const failBody = (await failRes.json()) as SyncFlightsSummary;
    expect(failBody).toMatchObject({
      ok: false,
      status: "failed",
      hubsSucceeded: 0,
      hubsFailed: 2,
      freshnessCached: false,
    });
    expect(
      await allFailCache.get(buildCronFreshnessCacheKey("flights"), {
        now: FIXED_NOW,
      }),
    ).toBeNull();
  });

  it("supports batchIndex/batchSize hub slicing and compiles idempotent Drizzle upsert SQL", async () => {
    const calledOrigins: string[] = [];
    const { repository } = createInMemoryRepository({
      launchHubs: ["AMS", "BCN", "MIL", "ROM"],
      destinations: ["OPO", "BUD"],
    });

    const handler = createFlightSyncHandler({
      env: {
        CRON_SECRET: TEST_CRON_SECRET,
        TRAVELPAYOUTS_API_TOKEN: TEST_TP_TOKEN,
        TRAVELPAYOUTS_MARKER: TEST_TP_MARKER,
      },
      repository,
      travelpayouts: {
        async getPricesForDates(params) {
          calledOrigins.push(
            typeof params.origin === "string" ? params.origin : "",
          );
          return {
            currency: "eur",
            endpoint: "/aviasales/v3/prices_for_dates",
            fares: [],
            attempts: 1,
            elapsedMs: 5,
            fetchedAt: FIXED_NOW.toISOString(),
          };
        },
      },
      cache: new CacheClient(new MemoryCacheBackend()),
      logger: { info: vi.fn(), error: vi.fn() },
      now: () => FIXED_NOW,
    });

    const batchRes = await handler(
      new Request(
        "http://localhost:3000/api/cron/sync-flights?batchIndex=1&batchSize=2",
        { headers: { authorization: `Bearer ${TEST_CRON_SECRET}` } },
      ),
    );
    expect(batchRes.status).toBe(200);
    const batchBody = (await batchRes.json()) as SyncFlightsSummary;
    expect(batchBody.hubs.map((h) => h.originIata)).toEqual(["MIL", "ROM"]);
    expect(new Set(calledOrigins)).toEqual(new Set(["MIL", "ROM"]));

    // Verify compiled PostgreSQL ON CONFLICT DO UPDATE SQL preserves PK id
    const mockDb = createDb("postgresql://rocco:pw@localhost:5432/oncrumbs");
    try {
      const sampleRow: NewCachedFlightRow = {
        id: "flt-mil-opo-2026-12-18-fri-sun",
        originIata: "MIL",
        destIata: "OPO",
        weekendWindow: "fri-sun",
        departDate: "2026-12-18",
        returnDate: "2026-12-20",
        departAt: new Date("2026-12-18T16:45:00.000Z"),
        returnAt: new Date("2026-12-20T20:15:00.000Z"),
        airline: "Ryanair",
        stops: 0,
        durationMin: 160,
        priceEur: 38,
        affiliateUrl:
          "https://www.aviasales.com/search/MIL1812OPO20122?currency=EUR&marker=512345",
        partnerName: "Aviasales",
        foundAt: FIXED_NOW,
        expiresAt: new Date("2026-12-15T14:00:00.000Z"),
      };
      const { sql: compiledSql } = buildCachedFlightsUpsertQuery(mockDb, [
        sampleRow,
      ]).toSQL();

      expect(compiledSql).toContain('insert into "cached_flights"');
      expect(compiledSql).toContain(
        'on conflict ("origin_iata","dest_iata","weekend_window","depart_date") do update set',
      );
      expect(compiledSql).toContain('"price_eur" = excluded.price_eur');
      expect(compiledSql).toContain('"updated_at" = now()');
      expect(compiledSql).not.toContain('"id" = excluded.id');
    } finally {
      await mockDb.$client.end();
    }
  });
});
