import { describe, expect, it, vi } from "vitest";
import { EUROPEAN_DESTINATIONS } from "@/db/seed";
import { EnvValidationError } from "@/lib/env";
import { HttpSchemaError } from "@/lib/http";
import {
  createHotelProviderClient,
  createHotelProviderClientFromEnv,
  DEFAULT_LITEAPI_BASE_URL,
  DEFAULT_STAYINGAPI_BASE_URL,
  HOTEL_CURRENCY,
  HotelProviderApiError,
  isHotelProviderApiError,
  LITEAPI_ENDPOINTS,
  resolveIsoCountryCode,
  STAYINGAPI_ENDPOINTS,
} from "./hotels";

const FIXED_NOW_MS = Date.parse("2026-12-16T08:00:00.000Z");

function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json",
      ...extraHeaders,
    },
  });
}

describe("Hotel provider API adapter (LiteAPI v3.0 & StayingAPI v1)", () => {
  it("resolves ISO-2 country codes for all 50 seeded European destinations and aliases", () => {
    for (const city of EUROPEAN_DESTINATIONS) {
      const code = resolveIsoCountryCode(city.country);
      expect(code).toMatch(/^[A-Z]{2}$/);
    }
    expect(resolveIsoCountryCode("United Kingdom")).toBe("GB");
    expect(resolveIsoCountryCode("uk")).toBe("GB");
    expect(resolveIsoCountryCode("pt")).toBe("PT");
    expect(resolveIsoCountryCode("Czechia")).toBe("CZ");
    expect(resolveIsoCountryCode("Czech Republic")).toBe("CZ");
    expect(resolveIsoCountryCode("")).toBeUndefined();
    expect(resolveIsoCountryCode("Atlantis")).toBeUndefined();
  });

  it("queries LiteAPI POST /hotels/rates with X-API-Key header, merges hotel metadata, and selects cheapest EUR rate", async () => {
    const captured: Array<{
      url: URL;
      method: string;
      headers: Headers;
      body: Record<string, unknown>;
    }> = [];
    const apiKey = "lite_live_secret_key_999";

    const mockFetch: typeof fetch = async (input, init) => {
      captured.push({
        url: new URL(String(input)),
        method: init?.method ?? "GET",
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });

      return jsonResponse({
        data: [
          {
            hotelId: "lp_opo_1",
            roomTypes: [
              {
                offerId: "off_nonref",
                roomName: "Standard Double",
                rates: [
                  {
                    rateId: "rate_1",
                    boardType: "RO",
                    retailRate: {
                      total: [{ amount: 180, currency: "EUR" }],
                      taxesAndFees: [{ included: true, amount: 14, currency: "EUR" }],
                    },
                    cancellationPolicies: { refundableTag: "NRFN" },
                  },
                ],
              },
              {
                offerId: "off_best_tie",
                roomName: "Superior Double",
                rates: [
                  {
                    rateId: "rate_2",
                    boardName: "Breakfast included",
                    retailRate: {
                      total: [{ amount: 180, currency: "EUR" }],
                      taxesAndFees: [{ included: true, amount: 14, currency: "EUR" }],
                    },
                    cancellationPolicies: { refundableTag: "RFN" },
                    perks: ["Free Wi-Fi", { name: "Late checkout" }],
                  },
                ],
              },
            ],
          },
          {
            hotelId: "lp_opo_expensive",
            roomTypes: [
              {
                offerId: "off_exp",
                roomName: "Suite",
                rates: [
                  {
                    rateId: "rate_exp",
                    retailRate: {
                      total: [{ amount: 520, currency: "EUR" }],
                    },
                  },
                ],
              },
            ],
          },
          {
            hotelId: "lp_opo_orphan",
            roomTypes: [
              {
                offerId: "off_orphan",
                rates: [
                  {
                    retailRate: {
                      total: [{ amount: 120, currency: "EUR" }],
                    },
                  },
                ],
              },
            ],
          },
        ],
        hotels: [
          {
            id: "lp_opo_1",
            name: "Casa da Ribeira Boutique",
            starRating: 4,
            rating: 8.84,
            reviewCount: 412,
            latitude: 41.1408,
            longitude: -8.613,
            city: "Porto",
            country: "Portugal",
            address: "Rua das Flores 12",
            main_photo: "https://cdn.example.com/porto-hotel.jpg",
            facilities: ["Free Wi-Fi", { name: "24h front desk" }],
          },
          {
            id: "lp_opo_expensive",
            name: "Grand Palace Porto",
            stars: 5,
            rating: 9.2,
            reviewsCount: 890,
            mainPhoto: "javascript:alert(1)",
          },
        ],
      });
    };

    const client = createHotelProviderClient({
      provider: "liteapi",
      apiKey,
      fetchImpl: mockFetch,
      sleep: vi.fn(async () => {}),
      now: () => FIXED_NOW_MS,
    });

    const result = await client.searchRates({
      cityName: "Porto",
      country: "Portugal",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
      minRating: 7.5,
      maxNightlyPriceEur: 200,
      limit: 25,
    });

    expect(captured).toHaveLength(1);
    const req = captured[0];
    expect(req.method).toBe("POST");
    expect(req.url.toString()).toBe(
      `${DEFAULT_LITEAPI_BASE_URL}${LITEAPI_ENDPOINTS.rates}`,
    );
    expect(req.url.searchParams.get("apiKey")).toBeNull();
    expect(req.headers.get("x-api-key")).toBe(apiKey);
    expect(req.headers.get("authorization")).toBeNull();
    expect(req.headers.get("content-type")).toBe("application/json");
    expect(req.body).toEqual({
      checkin: "2027-01-15",
      checkout: "2027-01-17",
      currency: HOTEL_CURRENCY,
      guestNationality: "DE",
      occupancies: [{ adults: 2 }],
      includeHotelData: true,
      maxRatesPerHotel: 3,
      limit: 25,
      cityName: "Porto",
      countryCode: "PT",
      minRating: 7.5,
    });

    expect(result.provider).toBe("liteapi");
    expect(result.currency).toBe("EUR");
    expect(result.nights).toBe(2);
    expect(result.guests).toBe(2);
    expect(result.fetchedAt).toBe("2026-12-16T08:00:00.000Z");
    // Expensive (> 200/night) and orphan (no hotel name) are filtered cleanly
    expect(result.hotels).toEqual([
      {
        provider: "liteapi",
        providerHotelId: "lp_opo_1",
        name: "Casa da Ribeira Boutique",
        partnerName: "LiteAPI",
        stars: 4,
        rating: 8.8,
        reviewCount: 412,
        latitude: 41.1408,
        longitude: -8.613,
        city: "Porto",
        countryCode: "PT",
        address: "Rua das Flores 12",
        imageUrl: "https://cdn.example.com/porto-hotel.jpg",
        priceTotalEur: 180,
        pricePerNightEur: 90,
        nights: 2,
        taxesIncluded: true,
        boardName: "Breakfast included",
        freeCancellation: true,
        amenities: ["Free Wi-Fi", "24h front desk", "Late checkout"],
        roomName: "Superior Double",
        offerId: "off_best_tie",
      },
    ]);
  });

  it("supports LiteAPI coordinate search, live single-hotel verification, and 429 retry on POST", async () => {
    let callCount = 0;
    const sleep = vi.fn(async () => {});

    const mockFetch: typeof fetch = async (_input, init) => {
      callCount += 1;
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;

      if (callCount === 1) {
        expect(body.latitude).toBe(50.0647);
        expect(body.longitude).toBe(19.945);
        expect(body.radius).toBe(5000);
        return jsonResponse({ error: { message: "Too many requests" } }, 429, {
          "Retry-After": "1",
        });
      }

      if (callCount === 2) {
        return jsonResponse({
          data: [
            {
              hotelId: "lp_krk_1",
              name: "Kazimierz Loft Hotel",
              roomTypes: [
                {
                  offerId: "off_krk",
                  offerRetailRate: { amount: 156, currency: "EUR" },
                  rates: [],
                },
              ],
            },
          ],
        });
      }

      if (callCount === 3) {
        expect(body.hotelIds).toEqual(["lp_krk_1"]);
        return jsonResponse({
          data: [
            {
              hotelId: "lp_krk_1",
              roomTypes: [
                {
                  offerId: "off_live_1",
                  rates: [
                    {
                      boardType: "BB",
                      retailRate: {
                        total: [{ amount: 162.5, currency: "EUR" }],
                        taxesAndFees: [{ included: false }],
                      },
                      cancellationPolicies: { refundableTag: "refundable" },
                    },
                  ],
                },
              ],
            },
          ],
        });
      }

      return jsonResponse({ data: [] });
    };

    const client = createHotelProviderClient({
      provider: "liteapi",
      apiKey: "lite_key_123",
      fetchImpl: mockFetch,
      sleep,
      now: () => FIXED_NOW_MS,
    });

    const search = await client.searchRates({
      latitude: 50.0647,
      longitude: 19.945,
      radiusMeters: 5000,
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 1,
    });

    expect(search.attempts).toBe(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(search.hotels).toHaveLength(1);
    expect(search.hotels[0].priceTotalEur).toBe(156);
    expect(search.hotels[0].pricePerNightEur).toBe(78);

    const liveAvailable = await client.getLivePrice({
      hotelId: "lp_krk_1",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });
    expect(liveAvailable.available).toBe(true);
    expect(liveAvailable.priceTotalEur).toBe(162.5);
    expect(liveAvailable.pricePerNightEur).toBe(81.25);
    expect(liveAvailable.boardName).toBe("Breakfast included");
    expect(liveAvailable.freeCancellation).toBe(true);
    expect(liveAvailable.taxesIncluded).toBe(false);

    const liveUnavailable = await client.getLivePrice({
      hotelId: "lp_sold_out",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });
    expect(liveUnavailable.available).toBe(false);
    expect(liveUnavailable.priceTotalEur).toBeUndefined();
  });

  it("rejects LiteAPI error envelopes, non-EUR currencies, and malformed responses", async () => {
    const apiErrorClient = createHotelProviderClient({
      provider: "liteapi",
      apiKey: "lite_key",
      fetchImpl: async () =>
        jsonResponse({
          error: { code: 4001, description: "Unsupported destination" },
        }),
    });

    await expect(
      apiErrorClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(isHotelProviderApiError(error)).toBe(true);
      if (isHotelProviderApiError(error)) {
        expect(error.code).toBe("HOTEL_API_ERROR");
        expect(error.provider).toBe("liteapi");
        expect(error.apiError).toBe("Unsupported destination");
      }
      return true;
    });

    const usdClient = createHotelProviderClient({
      provider: "liteapi",
      apiKey: "lite_key",
      fetchImpl: async () =>
        jsonResponse({
          data: [
            {
              hotelId: "lp_1",
              name: "Hotel USD",
              roomTypes: [
                {
                  rates: [
                    {
                      retailRate: { total: [{ amount: 210, currency: "USD" }] },
                    },
                  ],
                },
              ],
            },
          ],
        }),
    });

    await expect(
      usdClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(HotelProviderApiError);
      if (isHotelProviderApiError(error)) {
        expect(error.code).toBe("HOTEL_CURRENCY_MISMATCH");
        expect(error.receivedCurrency).toBe("USD");
      }
      return true;
    });

    const malformedClient = createHotelProviderClient({
      provider: "liteapi",
      apiKey: "lite_key",
      fetchImpl: async () => jsonResponse({ unexpected: true }),
    });

    await expect(
      malformedClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toBeInstanceOf(HttpSchemaError);
  });

  it("queries StayingAPI GET /v1/search with Bearer auth, enforces EUR, and scales 5-point ratings to 10", async () => {
    const captured: Array<{ url: URL; headers: Headers }> = [];
    const apiKey = "stay_live_secret_token_123";

    const mockFetch: typeof fetch = async (input, init) => {
      captured.push({
        url: new URL(String(input)),
        headers: new Headers(init?.headers),
      });

      return jsonResponse({
        data: [
          {
            id: "stays_booking_ribeira-charm",
            platform: "booking",
            platformListingId: "ribeira-charm",
            url: "https://www.booking.com/hotel/pt/ribeira-charm.html",
            name: "Ribeira Charm Hotel",
            propertyType: "hotel",
            location: {
              lat: 41.1412,
              lng: -8.6135,
              city: "Porto",
              country: "PT",
            },
            starRating: 4,
            guestRating: 8.7,
            ratingScale: 10,
            reviewCount: 530,
            amenities: ["wifi", "breakfast", "wifi"],
            images: ["javascript:alert(1)", "https://img.example.com/r.jpg"],
            price: {
              currency: "EUR",
              nightlyPrice: 92,
              totalPrice: 184,
              nights: 2,
            },
          },
          {
            id: "stays_google_baixa-suites",
            platform: "google",
            platformListingId: "baixa-suites",
            url: "https://hotels.google.com/example/baixa-suites",
            name: "Baixa Central Suites",
            location: { lat: 41.149, lng: -8.611, city: "Porto", country: "pt" },
            starRating: 3,
            guestRating: 4.4,
            ratingScale: 5,
            reviewCount: 190,
            amenities: ["air_conditioning"],
            price: {
              currency: "EUR",
              totalPrice: 150,
              nights: 2,
            },
          },
          {
            id: "stays_booking_unavailable",
            platform: "booking",
            platformListingId: "no-price-stay",
            name: "Sold Out Lodge",
            price: null,
          },
        ],
        meta: {
          requestId: "req_abc",
          platforms: ["booking", "google"],
          cached: true,
          partial: false,
          creditsCharged: 18,
          currency: "EUR",
          warnings: [{ code: "partial_details", message: "Google omits rooms" }],
        },
      });
    };

    const client = createHotelProviderClient({
      provider: "stayingapi",
      apiKey,
      fetchImpl: mockFetch,
      sleep: vi.fn(async () => {}),
      now: () => FIXED_NOW_MS,
    });

    const result = await client.searchRates({
      cityName: "Porto",
      country: "Portugal",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
      platforms: ["booking", "google"],
      limit: 60, // clamped to StayingAPI max 40
      minRating: 7.5,
      sort: "price_asc",
    });

    expect(captured).toHaveLength(1);
    const { url, headers } = captured[0];
    expect(url.origin).toBe(DEFAULT_STAYINGAPI_BASE_URL);
    expect(url.pathname).toBe(STAYINGAPI_ENDPOINTS.search);
    expect(url.searchParams.get("location")).toBe("Porto, Portugal");
    expect(url.searchParams.get("checkIn")).toBe("2027-01-15");
    expect(url.searchParams.get("checkOut")).toBe("2027-01-17");
    expect(url.searchParams.get("adults")).toBe("2");
    expect(url.searchParams.get("rooms")).toBe("1");
    expect(url.searchParams.get("currency")).toBe("EUR");
    expect(url.searchParams.get("limit")).toBe("40");
    expect(url.searchParams.get("platforms")).toBe("booking,google");
    expect(url.searchParams.get("propertyType")).toBe("hotel");
    expect(url.searchParams.get("minGuestRating")).toBe("7.5");
    expect(url.searchParams.get("sort")).toBe("price_asc");
    expect(headers.get("authorization")).toBe(`Bearer ${apiKey}`);
    expect(headers.get("x-api-key")).toBeNull();

    expect(result.provider).toBe("stayingapi");
    expect(result.currency).toBe("EUR");
    expect(result.creditsCharged).toBe(18);
    expect(result.partial).toBe(false);
    expect(result.warnings).toEqual(["partial_details: Google omits rooms"]);
    expect(result.hotels).toHaveLength(2);
    expect(result.hotels[0]).toEqual({
      provider: "stayingapi",
      providerHotelId: "ribeira-charm",
      name: "Ribeira Charm Hotel",
      partnerName: "Booking.com",
      platform: "booking",
      stars: 4,
      rating: 8.7,
      reviewCount: 530,
      latitude: 41.1412,
      longitude: -8.6135,
      city: "Porto",
      countryCode: "PT",
      imageUrl: "https://img.example.com/r.jpg",
      sourceUrl: "https://www.booking.com/hotel/pt/ribeira-charm.html",
      priceTotalEur: 184,
      pricePerNightEur: 92,
      nights: 2,
      amenities: ["wifi", "breakfast"],
    });
    expect(result.hotels[1]).toMatchObject({
      providerHotelId: "baixa-suites",
      partnerName: "Google Hotels",
      rating: 8.8, // 4.4 / 5 doubled cleanly to 10-point scale
      priceTotalEur: 150,
      pricePerNightEur: 75,
    });
  });

  it("auto-polls StayingAPI HTTP 202 async jobs for searchRates and getLivePrice, and handles failed/timed-out jobs", async () => {
    const requestedUrls: string[] = [];
    const sleepDelays: number[] = [];
    const sleep = vi.fn(async (ms: number) => {
      sleepDelays.push(ms);
    });

    let callIndex = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      callIndex += 1;

      // 1. Initial search -> HTTP 202 Accepted (with malicious pollUrl ignored)
      if (callIndex === 1) {
        return jsonResponse(
          {
            data: {
              jobId: "job_search_42",
              status: "running",
              pollUrl: "https://evil.example.com/steal-bearer",
              estimatedSeconds: 8,
            },
            meta: { requestId: "req_1", creditsCharged: 0 },
          },
          202,
          { "Retry-After": "3" },
        );
      }

      // 2. First poll -> still running
      if (callIndex === 2) {
        return jsonResponse({
          data: { jobId: "job_search_42", status: "running" },
          meta: { requestId: "req_2", creditsCharged: 0 },
        });
      }

      // 3. Second poll -> completed with properties
      if (callIndex === 3) {
        return jsonResponse({
          data: {
            jobId: "job_search_42",
            status: "completed",
            result: [
              {
                id: "stays_booking_kazimierz",
                platform: "booking",
                platformListingId: "kazimierz-inn",
                name: "Kazimierz Inn",
                location: { city: "Krakow", country: "PL" },
                guestRating: 8.9,
                ratingScale: 10,
                price: { currency: "EUR", nightlyPrice: 54, totalPrice: 108, nights: 2 },
              },
            ],
          },
          meta: { requestId: "req_3", creditsCharged: 5, currency: "EUR" },
        });
      }

      // 4. Live price -> sync 200 EUR response
      if (callIndex === 4) {
        return jsonResponse({
          data: {
            platform: "booking",
            listingId: "kazimierz-inn",
            currency: "EUR",
            nightlyPrice: 58,
            totalPrice: 116,
            nights: 2,
            url: "https://www.booking.com/hotel/pl/kazimierz-inn.html",
          },
          meta: { requestId: "req_4", currency: "EUR", creditsCharged: 3 },
        });
      }

      // 5. Failed async job on HTTP 200
      if (callIndex === 5) {
        return jsonResponse(
          { data: { jobId: "job_fail_1", status: "pending" } },
          202,
        );
      }
      return jsonResponse({
        data: {
          jobId: "job_fail_1",
          status: "failed",
          error: {
            type: "upstream_unavailable",
            code: "all_actors_failed",
            message: "All sources failed.",
            retryable: true,
          },
        },
      });
    };

    const client = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_live_poll_test",
      jobPollIntervalMs: 1_500,
      maxJobPolls: 5,
      fetchImpl: mockFetch,
      sleep,
      now: () => FIXED_NOW_MS,
    });

    const search = await client.searchRates({
      cityName: "Krakow",
      countryCode: "PL",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });

    expect(search.hotels).toHaveLength(1);
    expect(search.hotels[0].name).toBe("Kazimierz Inn");
    expect(search.attempts).toBe(3);
    expect(requestedUrls[1]).toBe(
      `${DEFAULT_STAYINGAPI_BASE_URL}/v1/jobs/job_search_42`,
    );
    expect(requestedUrls[2]).toBe(
      `${DEFAULT_STAYINGAPI_BASE_URL}/v1/jobs/job_search_42`,
    );
    expect(sleepDelays).toEqual([3000, 1500]);

    const quote = await client.getLivePrice({
      hotelId: "kazimierz-inn",
      platform: "booking",
      countryCode: "PL",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });
    expect(quote.available).toBe(true);
    expect(quote.priceTotalEur).toBe(116);
    expect(quote.pricePerNightEur).toBe(58);
    expect(quote.partnerName).toBe("Booking.com");
    expect(quote.sourceUrl).toBe(
      "https://www.booking.com/hotel/pl/kazimierz-inn.html",
    );

    await expect(
      client.searchRates({
        cityName: "Krakow",
        countryCode: "PL",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(isHotelProviderApiError(error)).toBe(true);
      if (isHotelProviderApiError(error)) {
        expect(error.code).toBe("HOTEL_API_ERROR");
        expect(error.jobId).toBe("job_fail_1");
        expect(error.retryable).toBe(true);
      }
      return true;
    });

    // Timeout when job never finishes within maxJobPolls
    const timeoutClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_live_timeout",
      jobPollIntervalMs: 100,
      maxJobPolls: 2,
      sleep: vi.fn(async () => {}),
      fetchImpl: async () =>
        jsonResponse({ data: { jobId: "job_slow_9", status: "running" } }, 202),
    });

    await expect(
      timeoutClient.searchRates({
        cityName: "Lisbon",
        countryCode: "PT",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(isHotelProviderApiError(error)).toBe(true);
      if (isHotelProviderApiError(error)) {
        expect(error.code).toBe("HOTEL_JOB_TIMEOUT");
        expect(error.jobId).toBe("job_slow_9");
        expect(error.retryable).toBe(true);
      }
      return true;
    });
  });

  it("rejects invalid parameters upfront before calling upstream fetch", async () => {
    const mockFetch = vi.fn<typeof fetch>();

    expect(() =>
      createHotelProviderClient({
        provider: "liteapi",
        apiKey: "   ",
        fetchImpl: mockFetch,
      }),
    ).toThrow(HotelProviderApiError);

    const liteClient = createHotelProviderClient({
      provider: "liteapi",
      apiKey: "lite_valid_key",
      fetchImpl: mockFetch,
    });

    // checkOut <= checkIn
    await expect(
      liteClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-17",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    // Stay > 30 nights
    await expect(
      liteClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-01",
        checkOut: "2027-02-15",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    // Latitude without longitude
    await expect(
      liteClient.searchRates({
        latitude: 41.15,
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    // LiteAPI cityName without countryCode or country
    await expect(
      liteClient.searchRates({
        cityName: "Porto",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    const stayingClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_valid_key",
      fetchImpl: mockFetch,
    });

    // StayingAPI bare coordinates (no cityName)
    await expect(
      stayingClient.searchRates({
        latitude: 41.15,
        longitude: -8.62,
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    // StayingAPI Booking.com live price without countryCode
    await expect(
      stayingClient.getLivePrice({
        hotelId: "ribeira-charm",
        platform: "booking",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({ code: "HOTEL_INVALID_PARAMS" });

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("constructs provider client from validated env vars and rejects missing HOTEL_API_KEY without leaking secrets", async () => {
    expect(() => createHotelProviderClientFromEnv({})).toThrow(
      EnvValidationError,
    );

    const captured: Array<{ url: string; headers: Headers }> = [];
    const client = createHotelProviderClientFromEnv(
      {
        HOTEL_API_PROVIDER: "stayingapi",
        HOTEL_API_KEY: "stay_env_secret_value",
        HOTEL_API_BASE_URL: "https://sandbox.stayingapi.example",
        UPSTREAM_HTTP_TIMEOUT_MS: "5000",
        UPSTREAM_HTTP_MAX_RETRIES: "1",
      },
      {
        fetchImpl: async (input, init) => {
          captured.push({
            url: String(input),
            headers: new Headers(init?.headers),
          });
          return jsonResponse({
            data: [],
            meta: { currency: "EUR", creditsCharged: 0 },
          });
        },
        now: () => FIXED_NOW_MS,
      },
    );

    expect(client.provider).toBe("stayingapi");
    const result = await client.searchRates({
      cityName: "Vienna",
      country: "Austria",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });

    expect(result.hotels).toEqual([]);
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toContain(
      "https://sandbox.stayingapi.example/v1/search?",
    );
    expect(captured[0].headers.get("authorization")).toBe(
      "Bearer stay_env_secret_value",
    );

    // Default HOTEL_API_PROVIDER falls back to liteapi with X-API-Key
    const liteCaptured: Headers[] = [];
    const defaultClient = createHotelProviderClientFromEnv(
      { HOTEL_API_KEY: "lite_default_secret" },
      {
        fetchImpl: async (_input, init) => {
          liteCaptured.push(new Headers(init?.headers));
          return jsonResponse({ data: [] });
        },
        now: () => FIXED_NOW_MS,
      },
    );
    expect(defaultClient.provider).toBe("liteapi");
    await defaultClient.searchRates({
      cityName: "Porto",
      countryCode: "PT",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
    });
    expect(liteCaptured[0].get("x-api-key")).toBe("lite_default_secret");
  });

  it("enforces EUR on StayingAPI responses and supports async 202 polling and embedded country slugs on getLivePrice", async () => {
    const usdMetaClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_usd_meta",
      fetchImpl: async () =>
        jsonResponse({
          data: [],
          meta: { currency: "USD" },
        }),
    });

    await expect(
      usdMetaClient.searchRates({
        cityName: "Porto",
        countryCode: "PT",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(isHotelProviderApiError(error)).toBe(true);
      if (isHotelProviderApiError(error)) {
        expect(error.code).toBe("HOTEL_CURRENCY_MISMATCH");
        expect(error.receivedCurrency).toBe("USD");
        expect(error.toJSON()).toMatchObject({
          code: "HOTEL_CURRENCY_MISMATCH",
          provider: "stayingapi",
          receivedCurrency: "USD",
          retryable: false,
        });
      }
      return true;
    });

    const gbpPriceClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_gbp_price",
      fetchImpl: async () =>
        jsonResponse({
          data: {
            platform: "booking",
            listingId: "pt/ribeira-charm",
            currency: "GBP",
            nightlyPrice: 80,
            totalPrice: 160,
            nights: 2,
          },
          meta: { currency: "EUR" },
        }),
    });

    await expect(
      gbpPriceClient.getLivePrice({
        hotelId: "pt/ribeira-charm",
        platform: "booking",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
      }),
    ).rejects.toMatchObject({
      code: "HOTEL_CURRENCY_MISMATCH",
      receivedCurrency: "GBP",
    });

    let priceStep = 0;
    const asyncPriceClient = createHotelProviderClient({
      provider: "stayingapi",
      apiKey: "stay_async_price",
      jobPollIntervalMs: 50,
      sleep: vi.fn(async () => {}),
      now: () => FIXED_NOW_MS,
      fetchImpl: async () => {
        priceStep += 1;
        if (priceStep === 1) {
          return jsonResponse(
            { data: { jobId: "job_price_7", status: "pending" } },
            202,
          );
        }
        return jsonResponse({
          data: {
            jobId: "job_price_7",
            status: "completed",
            result: {
              platform: "booking",
              listingId: "pt/ribeira-charm",
              currency: "EUR",
              totalPrice: 190,
              nights: 2,
            },
          },
          meta: { currency: "EUR", creditsCharged: 3 },
        });
      },
    });

    const liveQuote = await asyncPriceClient.getLivePrice({
      hotelId: "pt/ribeira-charm",
      platform: "booking",
      checkIn: "2027-01-15",
      checkOut: "2027-01-17",
      guests: 2,
    });
    expect(liveQuote.available).toBe(true);
    expect(liveQuote.priceTotalEur).toBe(190);
    expect(liveQuote.pricePerNightEur).toBe(95);
    expect(liveQuote.attempts).toBe(2);
  });
});
