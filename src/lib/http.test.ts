import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  buildRequestUrl,
  computeBackoffDelayMs,
  createHttpClient,
  fetchJson,
  fetchWithRetry,
  HttpAbortError,
  HttpInvalidJsonError,
  HttpNetworkError,
  HttpSchemaError,
  HttpStatusError,
  HttpTimeoutError,
  isHttpError,
  isRetryableHttpError,
  parseRetryAfterMs,
  sanitizeUrlForLogs,
  type HttpRetryInfo,
} from "./http";

const instantSleep = vi.fn(async () => {});

function jsonResponse(
  payload: unknown,
  init: ResponseInit = { status: 200 },
): Response {
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return new Response(JSON.stringify(payload), {
    ...init,
    headers,
  });
}

describe("http utilities", () => {
  it("joins base URLs preserving path prefixes and skips nullish query params", () => {
    const joined = buildRequestUrl(
      "https://api.liteapi.travel/v3.0/",
      "/hotels/rates?currency=EUR",
      {
        city: "OPO",
        adults: 2,
        direct: true,
        ignoredUndefined: undefined,
        ignoredNull: null,
      },
    );

    expect(joined).toBe(
      "https://api.liteapi.travel/v3.0/hotels/rates?currency=EUR&city=OPO&adults=2&direct=true",
    );

    expect(
      buildRequestUrl(
        "https://api.travelpayouts.com",
        "https://override.example/v1/prices",
      ),
    ).toBe("https://override.example/v1/prices");

    expect(() => buildRequestUrl("javascript:alert(1)")).toThrow(
      /must use http:\/\/ or https:\/\//i,
    );
  });

  it("sanitizes credentials and sensitive query params for safe logging", () => {
    const safe = sanitizeUrlForLogs(
      "https://user:super-secret@api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=MIL&token=tp_secret_99&api_key=k123&currency=eur",
    );

    expect(safe).toBe(
      "https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=MIL&token=REDACTED&api_key=REDACTED&currency=eur",
    );
    expect(safe).not.toContain("super-secret");
    expect(safe).not.toContain("tp_secret_99");
    expect(safe).not.toContain("k123");
    expect(sanitizeUrlForLogs("not a url")).toBe("[invalid-url]");
  });

  it("parses Retry-After seconds and HTTP-date headers accurately", () => {
    const nowMs = Date.parse("2026-12-15T10:00:00.000Z");

    expect(parseRetryAfterMs("3", nowMs)).toBe(3_000);
    expect(parseRetryAfterMs("0", nowMs)).toBe(0);
    expect(parseRetryAfterMs("Tue, 15 Dec 2026 10:00:05 GMT", nowMs)).toBe(
      5_000,
    );
    expect(parseRetryAfterMs("Tue, 15 Dec 2026 09:59:50 GMT", nowMs)).toBe(0);
    expect(parseRetryAfterMs("invalid-date", nowMs)).toBeUndefined();
    expect(parseRetryAfterMs(null, nowMs)).toBeUndefined();
  });

  it("computes bounded exponential equal-jitter backoff and respects Retry-After", () => {
    // Attempt 1: cap = 300ms -> equal jitter [150, 300]
    expect(
      computeBackoffDelayMs(1, { baseDelayMs: 300, maxRetryDelayMs: 10_000, random: () => 0 }),
    ).toBe(150);
    expect(
      computeBackoffDelayMs(1, { baseDelayMs: 300, maxRetryDelayMs: 10_000, random: () => 1 }),
    ).toBe(300);

    // Attempt 2: cap = 600ms -> equal jitter [300, 600]
    expect(
      computeBackoffDelayMs(2, { baseDelayMs: 300, maxRetryDelayMs: 10_000, random: () => 0.5 }),
    ).toBe(450);

    // Retry-After overrides exponential backoff and clamps to maxRetryDelayMs
    expect(
      computeBackoffDelayMs(1, {
        baseDelayMs: 300,
        maxRetryDelayMs: 5_000,
        retryAfterMs: 2_500,
      }),
    ).toBe(2_500);
    expect(
      computeBackoffDelayMs(1, {
        baseDelayMs: 300,
        maxRetryDelayMs: 5_000,
        retryAfterMs: 60_000,
      }),
    ).toBe(5_000);
  });
});

describe("resilient HTTP client", () => {
  it("retries 429 with Retry-After and recovers cleanly with Zod schema validation", async () => {
    const sleepCalls: number[] = [];
    const retryEvents: HttpRetryInfo[] = [];

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("rate limited", {
          status: 429,
          statusText: "Too Many Requests",
          headers: { "retry-after": "2" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: [{ destination: "OPO", price: 38 }] }),
      );

    const ResponseSchema = z.object({
      success: z.boolean(),
      data: z.array(
        z.object({
          destination: z.string(),
          price: z.number(),
        }),
      ),
    });

    const result = await fetchJson(
      "https://api.travelpayouts.com/aviasales/v3/prices_for_dates",
      {
        query: { origin: "MIL", currency: "eur", token: "secret-query-token" },
        schema: ResponseSchema,
        maxRetries: 2,
        fetchImpl: fetchMock,
        sleep: async (ms) => {
          sleepCalls.push(ms);
        },
        onRetry: (info) => {
          retryEvents.push(info);
        },
      },
    );

    expect(result.status).toBe(200);
    expect(result.attempts).toBe(2);
    expect(result.data).toEqual({
      success: true,
      data: [{ destination: "OPO", price: 38 }],
    });
    expect(result.url).toContain("token=REDACTED");
    expect(result.url).not.toContain("secret-query-token");

    expect(sleepCalls).toEqual([2_000]);
    expect(retryEvents).toHaveLength(1);
    expect(retryEvents[0]).toMatchObject({
      attempt: 1,
      maxAttempts: 3,
      delayMs: 2_000,
      reason: "HTTP_STATUS_ERROR",
      status: 429,
    });
    expect(retryEvents[0].url).not.toContain("secret-query-token");
  });

  it("retries 5xx errors and throws structured HttpStatusError when retries are exhausted", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response("upstream gateway unavailable", {
        status: 503,
        statusText: "Service Unavailable",
      }),
    );

    let caught: unknown;
    try {
      await fetchJson("https://api.travelpayouts.com/v3/prices", {
        maxRetries: 2,
        baseDelayMs: 100,
        random: () => 1,
        fetchImpl: fetchMock,
        sleep: instantSleep,
      });
    } catch (error) {
      caught = error;
    }

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(caught).toBeInstanceOf(HttpStatusError);
    expect(isHttpError(caught)).toBe(true);
    expect(isRetryableHttpError(caught)).toBe(true);

    const err = caught as HttpStatusError;
    expect(err.code).toBe("HTTP_STATUS_ERROR");
    expect(err.status).toBe(503);
    expect(err.statusText).toBe("Service Unavailable");
    expect(err.attempts).toBe(3);
    expect(err.responseBodySnippet).toBe("upstream gateway unavailable");
    expect(err.toJSON()).toMatchObject({
      name: "HttpStatusError",
      code: "HTTP_STATUS_ERROR",
      status: 503,
      attempts: 3,
      retryable: true,
    });
  });

  it("does not retry non-retryable 4xx or 501 responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('{"error":"invalid token"}', {
          status: 401,
          statusText: "Unauthorized",
        }),
      );

    await expect(
      fetchJson("https://api.travelpayouts.com/v3/prices", {
        maxRetries: 3,
        fetchImpl: fetchMock,
        sleep: instantSleep,
      }),
    ).rejects.toMatchObject({
      code: "HTTP_STATUS_ERROR",
      status: 401,
      attempts: 1,
      retryable: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const fetch501 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Not Implemented", { status: 501 }));
    await expect(
      fetchJson("https://api.example.com/endpoint", {
        maxRetries: 2,
        fetchImpl: fetch501,
        sleep: instantSleep,
      }),
    ).rejects.toMatchObject({
      code: "HTTP_STATUS_ERROR",
      status: 501,
      attempts: 1,
      retryable: false,
    });
    expect(fetch501).toHaveBeenCalledTimes(1);
  });

  it("guards non-idempotent POST retries unless retryNonIdempotent is explicitly enabled", async () => {
    const postDefaultFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("busy", { status: 503 }));

    await expect(
      fetchJson("https://api.liteapi.travel/v3.0/hotels/rates", {
        method: "POST",
        body: { city: "Porto" },
        maxRetries: 2,
        fetchImpl: postDefaultFetch,
        sleep: instantSleep,
      }),
    ).rejects.toMatchObject({
      code: "HTTP_STATUS_ERROR",
      status: 503,
      attempts: 1,
    });
    expect(postDefaultFetch).toHaveBeenCalledTimes(1);

    const postOptInFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ hotels: [] }));

    const result = await fetchJson<{ hotels: unknown[] }>(
      "https://api.liteapi.travel/v3.0/hotels/rates",
      {
        method: "POST",
        body: { city: "Porto" },
        maxRetries: 2,
        retryNonIdempotent: true,
        fetchImpl: postOptInFetch,
        sleep: instantSleep,
      },
    );

    expect(result.attempts).toBe(2);
    expect(result.data).toEqual({ hotels: [] });
  });

  it("retries transient network failures and surfaces HttpNetworkError after exhaustion", async () => {
    const recoveringFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("fetch failed: ECONNRESET"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const recovered = await fetchJson<{ ok: boolean }>(
      "https://api.example.com/ping",
      {
        maxRetries: 1,
        fetchImpl: recoveringFetch,
        sleep: instantSleep,
      },
    );
    expect(recovered.attempts).toBe(2);
    expect(recovered.data).toEqual({ ok: true });

    const alwaysDownFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("fetch failed: ENOTFOUND"));

    let caught: unknown;
    try {
      await fetchJson("https://api.example.com/ping", {
        maxRetries: 1,
        fetchImpl: alwaysDownFetch,
        sleep: instantSleep,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(HttpNetworkError);
    expect(caught).toMatchObject({
      code: "HTTP_NETWORK_ERROR",
      attempts: 2,
      retryable: true,
    });
  });

  it("enforces per-attempt AbortController timeout on slow upstream requests and stalled JSON bodies", async () => {
    const hangingFetch: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("The operation was aborted.", "AbortError")),
          { once: true },
        );
      });

    let caughtTimeout: unknown;
    try {
      await fetchJson("https://api.example.com/slow", {
        timeoutMs: 25,
        maxRetries: 1,
        fetchImpl: hangingFetch,
        sleep: instantSleep,
      });
    } catch (error) {
      caughtTimeout = error;
    }

    expect(caughtTimeout).toBeInstanceOf(HttpTimeoutError);
    expect(caughtTimeout).toMatchObject({
      code: "HTTP_TIMEOUT",
      timeoutMs: 25,
      attempts: 2,
      retryable: true,
    });

    // Stalled response body read on attempt 1 times out and recovers on attempt 2
    let callCount = 0;
    const stalledBodyFetch: typeof fetch = async (_input, init) => {
      callCount += 1;
      if (callCount === 1) {
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: new Headers({ "content-type": "application/json" }),
          text: () =>
            new Promise<string>((_resolve, reject) => {
              init?.signal?.addEventListener(
                "abort",
                () => reject(new DOMException("Body timeout", "AbortError")),
                { once: true },
              );
            }),
        } as unknown as Response;
      }
      return jsonResponse({ recovered: true });
    };

    const recovered = await fetchJson<{ recovered: boolean }>(
      "https://api.example.com/stream",
      {
        timeoutMs: 25,
        maxRetries: 1,
        fetchImpl: stalledBodyFetch,
        sleep: instantSleep,
      },
    );

    expect(recovered.attempts).toBe(2);
    expect(recovered.data).toEqual({ recovered: true });
  });

  it("propagates external caller AbortSignal immediately before fetch and during retry backoff", async () => {
    const preAborted = new AbortController();
    preAborted.abort("user navigated away");

    const neverCalledFetch = vi.fn<typeof fetch>();
    await expect(
      fetchWithRetry("https://api.example.com/deals", {
        signal: preAborted.signal,
        fetchImpl: neverCalledFetch,
      }),
    ).rejects.toBeInstanceOf(HttpAbortError);
    expect(neverCalledFetch).not.toHaveBeenCalled();

    // Abort mid-backoff sleep between attempt 1 (503) and attempt 2
    const midRetryController = new AbortController();
    const retryFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("try later", { status: 503 }));

    const pending = fetchWithRetry("https://api.example.com/deals", {
      maxRetries: 2,
      baseDelayMs: 5_000,
      signal: midRetryController.signal,
      fetchImpl: retryFetch,
      onRetry: () => {
        midRetryController.abort("cancelled during backoff");
      },
    });

    await expect(pending).rejects.toMatchObject({
      code: "HTTP_ABORTED",
      attempts: 1,
      retryable: false,
    });
    expect(retryFetch).toHaveBeenCalledTimes(1);
  });

  it("throws non-retryable HttpInvalidJsonError and HttpSchemaError on bad payloads", async () => {
    const htmlFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("<html>502 bad proxy</html>", { status: 200 }),
      );

    await expect(
      fetchJson("https://api.example.com/json", {
        maxRetries: 2,
        fetchImpl: htmlFetch,
        sleep: instantSleep,
      }),
    ).rejects.toBeInstanceOf(HttpInvalidJsonError);
    expect(htmlFetch).toHaveBeenCalledTimes(1);

    const schemaMismatchFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ price: "not-a-number" }));

    let schemaError: unknown;
    try {
      await fetchJson("https://api.example.com/deal", {
        schema: z.object({ price: z.number() }),
        maxRetries: 2,
        fetchImpl: schemaMismatchFetch,
        sleep: instantSleep,
      });
    } catch (error) {
      schemaError = error;
    }

    expect(schemaError).toBeInstanceOf(HttpSchemaError);
    const err = schemaError as HttpSchemaError;
    expect(err.code).toBe("HTTP_SCHEMA_ERROR");
    expect(err.attempts).toBe(1);
    expect(err.retryable).toBe(false);
    expect(err.issues[0]?.path).toBe("price");

    const noContentFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const emptyResult = await fetchJson<undefined>(
      "https://api.example.com/empty",
      { fetchImpl: noContentFetch },
    );
    expect(emptyResult.status).toBe(204);
    expect(emptyResult.data).toBeUndefined();
  });

  it("creates reusable provider clients with merged headers, base URL, and JSON POST serialization", async () => {
    const capturedCalls: Array<{
      url: string;
      method: string | undefined;
      headers: Headers;
      body: BodyInit | null | undefined;
      cache: RequestCache | undefined;
    }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      capturedCalls.push({
        url: String(input),
        method: init?.method,
        headers: new Headers(init?.headers),
        body: init?.body,
        cache: init?.cache,
      });
      return jsonResponse({ ok: true });
    };

    const client = createHttpClient({
      baseUrl: "https://api.liteapi.travel/v3.0",
      headers: {
        "X-API-Key": "secret-provider-key",
        "X-Client": "oncrumbs",
      },
      timeoutMs: 4_000,
      maxRetries: 1,
      fetchImpl: mockFetch,
      sleep: instantSleep,
    });

    await client.getJson<{ ok: boolean }>("/data/hotels", {
      query: { cityName: "Porto" },
      headers: { "X-Client": "oncrumbs-override" },
    });

    await client.postJson<{ ok: boolean }>(
      "/hotels/rates",
      { checkin: "2027-01-15", checkout: "2027-01-17" },
    );

    expect(capturedCalls).toHaveLength(2);

    expect(capturedCalls[0].url).toBe(
      "https://api.liteapi.travel/v3.0/data/hotels?cityName=Porto",
    );
    expect(capturedCalls[0].method).toBe("GET");
    expect(capturedCalls[0].headers.get("x-api-key")).toBe("secret-provider-key");
    expect(capturedCalls[0].headers.get("x-client")).toBe("oncrumbs-override");
    expect(capturedCalls[0].headers.get("accept")).toBe("application/json");
    expect(capturedCalls[0].cache).toBe("no-store");

    expect(capturedCalls[1].url).toBe(
      "https://api.liteapi.travel/v3.0/hotels/rates",
    );
    expect(capturedCalls[1].method).toBe("POST");
    expect(capturedCalls[1].headers.get("content-type")).toBe("application/json");
    expect(capturedCalls[1].body).toBe(
      JSON.stringify({ checkin: "2027-01-15", checkout: "2027-01-17" }),
    );
  });
});
