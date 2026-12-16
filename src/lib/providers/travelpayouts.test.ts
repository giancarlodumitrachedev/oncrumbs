import { describe, expect, it, vi } from "vitest";
import { EnvValidationError } from "@/lib/env";
import { HttpSchemaError } from "@/lib/http";
import {
  createTravelpayoutsClient,
  createTravelpayoutsClientFromEnv,
  isTravelpayoutsApiError,
  TRAVELPAYOUTS_CURRENCY,
  TRAVELPAYOUTS_ENDPOINTS,
  TravelpayoutsApiError,
} from "./travelpayouts";

const instantSleep = vi.fn(async () => {});
const FIXED_NOW_MS = Date.parse("2026-12-15T11:00:00.000Z");

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Travelpayouts Data API v3 adapter", () => {
  it("queries prices_for_dates in EUR with X-Access-Token header and parses fares strictly", async () => {
    const captured: Array<{ url: URL; headers: Headers }> = [];
    const token = "tp-super-secret-token-999";

    const mockFetch: typeof fetch = async (input, init) => {
      captured.push({
        url: new URL(String(input)),
        headers: new Headers(init?.headers),
      });
      return jsonResponse({
        success: true,
        currency: "eur",
        data: [
          {
            origin: "MIL",
            destination: "OPO",
            origin_airport: "BGY",
            destination_airport: "OPO",
            price: 38,
            airline: "fr",
            flight_number: 4512,
            departure_at: "2027-01-15T17:45:00+01:00",
            return_at: "2027-01-17T20:15:00+00:00",
            transfers: 0,
            return_transfers: 0,
            duration: 315,
            duration_to: 160,
            duration_back: 155,
            link: "/search/MIL1501OPO17011?t=FR123",
            expires_at: "2027-01-14T12:00:00Z",
          },
          {
            origin: "MIL",
            destination: "KRK",
            origin_airport: "BGY",
            destination_airport: "KRK",
            price: 34,
            airline: "W6",
            flight_number: "1204",
            departure_at: "2027-01-15T18:20:00+01:00",
            return_at: "",
            transfers: 0,
            duration: 110,
            link: "/search/MIL1501KRK1?t=W61204",
          },
        ],
      });
    };

    const client = createTravelpayoutsClient({
      token,
      defaultMarket: "IT",
      fetchImpl: mockFetch,
      sleep: instantSleep,
      now: () => FIXED_NOW_MS,
    });

    const result = await client.getPricesForDates({
      origin: " mil ",
      departureAt: "2027-01-15",
      returnAt: "2027-01-17",
      direct: true,
      unique: true,
      limit: 50,
    });

    expect(captured).toHaveLength(1);
    const { url, headers } = captured[0];

    expect(url.origin).toBe("https://api.travelpayouts.com");
    expect(url.pathname).toBe(TRAVELPAYOUTS_ENDPOINTS.pricesForDates);
    expect(url.searchParams.get("currency")).toBe(TRAVELPAYOUTS_CURRENCY);
    expect(url.searchParams.get("origin")).toBe("MIL");
    expect(url.searchParams.get("destination")).toBeNull();
    expect(url.searchParams.get("departure_at")).toBe("2027-01-15");
    expect(url.searchParams.get("return_at")).toBe("2027-01-17");
    expect(url.searchParams.get("one_way")).toBe("false");
    expect(url.searchParams.get("direct")).toBe("true");
    expect(url.searchParams.get("unique")).toBe("true");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(url.searchParams.get("market")).toBe("it");
    expect(url.searchParams.get("token")).toBeNull();
    expect(headers.get("x-access-token")).toBe(token);
    expect(headers.get("accept")).toBe("application/json");

    expect(result.currency).toBe("eur");
    expect(result.endpoint).toBe(TRAVELPAYOUTS_ENDPOINTS.pricesForDates);
    expect(result.attempts).toBe(1);
    expect(result.fetchedAt).toBe("2026-12-15T11:00:00.000Z");
    expect(result.fares).toEqual([
      {
        origin: "MIL",
        destination: "OPO",
        originAirport: "BGY",
        destinationAirport: "OPO",
        priceEur: 38,
        airline: "FR",
        flightNumber: "4512",
        departureAt: "2027-01-15T17:45:00+01:00",
        returnAt: "2027-01-17T20:15:00+00:00",
        transfers: 0,
        returnTransfers: 0,
        durationMin: 315,
        durationToMin: 160,
        durationBackMin: 155,
        searchLinkPath: "/search/MIL1501OPO17011?t=FR123",
        expiresAt: "2027-01-14T12:00:00Z",
      },
      {
        origin: "MIL",
        destination: "KRK",
        originAirport: "BGY",
        destinationAirport: "KRK",
        priceEur: 34,
        airline: "W6",
        flightNumber: "1204",
        departureAt: "2027-01-15T18:20:00+01:00",
        transfers: 0,
        durationMin: 110,
        searchLinkPath: "/search/MIL1501KRK1?t=W61204",
      },
    ]);
  });

  it("queries grouped_prices and handles both keyed date maps and empty array quirks", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          currency: "EUR",
          data: {
            "2027-01-15": {
              origin: "MIL",
              destination: "LIS",
              origin_airport: "MXP",
              destination_airport: "LIS",
              price: 48,
              airline: "TP",
              flight_number: "825",
              departure_at: "2027-01-15T18:10:00+01:00",
              return_at: "2027-01-17T21:00:00+00:00",
              transfers: 0,
              return_transfers: 0,
              duration: 340,
              link: "/search/MIL1501LIS17011?t=TP825",
            },
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          currency: "eur",
          data: [],
        }),
      );

    const client = createTravelpayoutsClient({
      token: "tp-token",
      fetchImpl: fetchMock,
      sleep: instantSleep,
      now: () => FIXED_NOW_MS,
    });

    const populated = await client.getGroupedPrices({
      origin: "MIL",
      destination: "LIS",
      departureAt: "2027-01",
      minTripDuration: 2,
      maxTripDuration: 3,
      direct: true,
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(calledUrl.pathname).toBe(TRAVELPAYOUTS_ENDPOINTS.groupedPrices);
    expect(calledUrl.searchParams.get("currency")).toBe("eur");
    expect(calledUrl.searchParams.get("group_by")).toBe("departure_at");
    expect(calledUrl.searchParams.get("min_trip_duration")).toBe("2");
    expect(calledUrl.searchParams.get("max_trip_duration")).toBe("3");

    expect(populated.fares).toHaveLength(1);
    expect(populated.groups["2027-01-15"]?.priceEur).toBe(48);

    const empty = await client.getGroupedPrices({
      origin: "MIL",
      destination: "LIS",
      departureAt: "2027-02",
    });
    expect(empty.groups).toEqual({});
    expect(empty.fares).toEqual([]);
  });

  it("queries get_latest_prices and normalizes distance=-1 and numeric actual flags", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        success: true,
        currency: "eur",
        data: [
          {
            origin: "ROM",
            destination: "BUD",
            depart_date: "2027-01-15",
            return_date: "2027-01-17",
            number_of_changes: 0,
            value: 36,
            found_at: "2026-12-15T09:15:00Z",
            distance: -1,
            duration: 105,
            trip_class: 0,
            actual: 1,
            show_to_affiliates: true,
            gate: "Aviasales",
          },
          {
            origin: "ROM",
            destination: "VIE",
            depart_date: "2027-01-16",
            return_date: "2027-01-18",
            number_of_changes: 1,
            value: 62,
            found_at: "2026-12-15T08:00:00+01:00",
            distance: 765,
            actual: 0,
          },
        ],
      }),
    );

    const client = createTravelpayoutsClient({
      token: "tp-token",
      fetchImpl: fetchMock,
      sleep: instantSleep,
      now: () => FIXED_NOW_MS,
    });

    const result = await client.getLatestPrices({
      origin: "rom",
      beginningOfPeriod: "2027-01-01",
      periodType: "month",
      tripDuration: 2,
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(calledUrl.pathname).toBe(TRAVELPAYOUTS_ENDPOINTS.latestPrices);
    expect(calledUrl.searchParams.get("currency")).toBe("eur");
    expect(calledUrl.searchParams.get("one_way")).toBe("false");
    expect(calledUrl.searchParams.get("trip_class")).toBe("0");
    expect(calledUrl.searchParams.get("trip_duration")).toBe("2");
    expect(calledUrl.searchParams.get("show_to_affiliates")).toBe("true");

    expect(result.fares).toEqual([
      {
        origin: "ROM",
        destination: "BUD",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        stops: 0,
        priceEur: 36,
        foundAt: "2026-12-15T09:15:00Z",
        durationMin: 105,
        tripClass: 0,
        actual: true,
        showToAffiliates: true,
        gate: "Aviasales",
      },
      {
        origin: "ROM",
        destination: "VIE",
        departDate: "2027-01-16",
        returnDate: "2027-01-18",
        stops: 1,
        priceEur: 62,
        foundAt: "2026-12-15T08:00:00+01:00",
        distanceKm: 765,
        actual: false,
      },
    ]);
  });

  it("throws TravelpayoutsApiError on success=false or non-EUR currency responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: false,
          error: "Invalid origin IATA",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          currency: "rub",
          data: [],
        }),
      );

    const client = createTravelpayoutsClient({
      token: "tp-token",
      fetchImpl: fetchMock,
      sleep: instantSleep,
    });

    let apiErr: unknown;
    try {
      await client.getPricesForDates({ origin: "MIL" });
    } catch (error) {
      apiErr = error;
    }

    expect(isTravelpayoutsApiError(apiErr)).toBe(true);
    expect(apiErr).toMatchObject({
      code: "TRAVELPAYOUTS_API_ERROR",
      endpoint: TRAVELPAYOUTS_ENDPOINTS.pricesForDates,
      apiError: "Invalid origin IATA",
      retryable: false,
    });
    expect((apiErr as TravelpayoutsApiError).toJSON()).toMatchObject({
      code: "TRAVELPAYOUTS_API_ERROR",
      apiError: "Invalid origin IATA",
    });

    await expect(client.getPricesForDates({ origin: "MIL" })).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_CURRENCY_MISMATCH",
      receivedCurrency: "rub",
      retryable: false,
    });
  });

  it("rejects malformed upstream fare payloads with HttpSchemaError pointing to exact fields", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        success: true,
        currency: "eur",
        data: [
          {
            origin: "MIL",
            destination: "OPO",
            origin_airport: "MXP",
            destination_airport: "OPO",
            price: "38", // invalid: string instead of number
            airline: "FR",
            flight_number: "4512",
            departure_at: "2027-01-15T17:45:00+01:00",
            transfers: 0,
            duration: 160,
            link: "https://evil.example/redirect", // invalid: must start with '/'
          },
        ],
      }),
    );

    const client = createTravelpayoutsClient({
      token: "tp-token",
      fetchImpl: fetchMock,
      sleep: instantSleep,
    });

    let caught: unknown;
    try {
      await client.getPricesForDates({ origin: "MIL", destination: "OPO" });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(HttpSchemaError);
    const err = caught as HttpSchemaError;
    const issuePaths = err.issues.map((issue) => issue.path);
    expect(issuePaths).toContain("data.0.price");
    expect(issuePaths).toContain("data.0.link");
  });

  it("validates caller parameters upfront before issuing any HTTP call", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    expect(() =>
      createTravelpayoutsClient({ token: "   ", fetchImpl: fetchMock }),
    ).toThrow(TravelpayoutsApiError);

    expect(() =>
      createTravelpayoutsClient({
        token: "valid-token",
        defaultMarket: "europe",
        fetchImpl: fetchMock,
      }),
    ).toThrow(TravelpayoutsApiError);

    const client = createTravelpayoutsClient({
      token: "valid-token",
      fetchImpl: fetchMock,
    });

    await expect(client.getPricesForDates({})).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
    });

    await expect(
      client.getPricesForDates({ origin: "MIL", destination: "MIL" }),
    ).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
    });

    await expect(
      client.getPricesForDates({
        origin: "MIL",
        departureAt: "2027-01-18",
        returnAt: "2027-01-15",
      }),
    ).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
    });

    await expect(
      client.getPricesForDates({
        origin: "MIL",
        oneWay: true,
        returnAt: "2027-01-17",
      }),
    ).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
    });

    await expect(
      client.getGroupedPrices({
        origin: "MIL",
        destination: "OPO",
        minTripDuration: 4,
        maxTripDuration: 2,
      }),
    ).rejects.toMatchObject({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries transient 429/503 responses through http.ts and supports env-based construction", async () => {
    expect(() => createTravelpayoutsClientFromEnv({})).toThrow(EnvValidationError);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "1" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          currency: "eur",
          data: [],
        }),
      );

    const client = createTravelpayoutsClientFromEnv(
      {
        TRAVELPAYOUTS_API_TOKEN: "env-secret-token",
        TRAVELPAYOUTS_API_BASE_URL: "https://staging.travelpayouts.example/",
        UPSTREAM_HTTP_TIMEOUT_MS: "5000",
        UPSTREAM_HTTP_MAX_RETRIES: "2",
      },
      {
        fetchImpl: fetchMock,
        sleep: instantSleep,
      },
    );

    const result = await client.getPricesForDates({
      origin: "LON",
      destination: "LIS",
    });

    expect(result.attempts).toBe(2);
    expect(result.fares).toEqual([]);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(calledUrl).toMatch(
      /^https:\/\/staging\.travelpayouts\.example\/aviasales\/v3\/prices_for_dates\?/,
    );
    expect(headers.get("x-access-token")).toBe("env-secret-token");
  });
});
