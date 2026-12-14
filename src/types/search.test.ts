import { describe, expect, it } from "vitest";
import { MOCK_CACHED_AT, MOCK_DEALS, MOCK_TRAP_ALERTS } from "@/data/mock-deals";
import {
  ANYWHERE_DESTINATION,
  buildDealsUrl,
  DealsApiResponseSchema,
  DEFAULT_SEARCH_PARAMS,
  parseDealsSearchQuery,
  parseSearchParamsWithDefaults,
  SEARCH_QUERY_KEYS,
  serializeDealsSearchParams,
} from "./search";

describe("search schemas and URL query helpers (src/types/search.ts)", () => {
  it("returns canonical defaults when query is empty and serializes all-defaults to bare /", () => {
    expect(parseDealsSearchQuery(new URLSearchParams())).toEqual(
      DEFAULT_SEARCH_PARAMS,
    );
    expect(parseDealsSearchQuery({})).toEqual(DEFAULT_SEARCH_PARAMS);
    expect(serializeDealsSearchParams({}).toString()).toBe("");
    expect(serializeDealsSearchParams(DEFAULT_SEARCH_PARAMS).toString()).toBe(
      "",
    );
    expect(buildDealsUrl("/", DEFAULT_SEARCH_PARAMS)).toBe("/");
  });

  it("exposes a centralized short-key map and parses short lowercase query parameters", () => {
    expect(SEARCH_QUERY_KEYS).toEqual({
      from: "from",
      to: "to",
      weekend: "date",
      window: "win",
      guests: "adults",
      directOnly: "direct",
      minRating: "rating",
      maxBudget: "max",
      maxDistanceKm: "km",
      extremeBudget: "extreme",
      sort: "sort",
      deal: "deal",
    });

    const parsed = parseDealsSearchQuery(
      new URLSearchParams(
        "from=lon&to=opo&date=2027-01-15_fri-mon&adults=1&direct=1&rating=8.5&max=200&km=3&extreme=0&sort=cheapest&deal=deal-lon-prg-2027-01-15-fri-sun",
      ),
    );

    expect(parsed).toEqual({
      from: "LON",
      to: "OPO",
      weekend: "2027-01-15_fri-mon",
      window: "fri-mon",
      guests: 1,
      directOnly: true,
      minRating: 8.5,
      maxBudget: 200,
      maxDistanceKm: 3,
      extremeBudget: false,
      sort: "cheapest",
      deal: "deal-lon-prg-2027-01-15-fri-sun",
    });

    expect(parseDealsSearchQuery({ to: "anywhere" }).to).toBe(
      ANYWHERE_DESTINATION,
    );
    expect(parseDealsSearchQuery({ to: "Porto" }).to).toBe("porto");
  });

  it("handles boolean flags cleanly and omits default or reset values on serialization", () => {
    const parsedFalse = parseDealsSearchQuery({
      direct: "0",
      extreme: "false",
    });
    expect(parsedFalse.directOnly).toBe(false);
    expect(parsedFalse.extremeBudget).toBe(false);
    expect(serializeDealsSearchParams(parsedFalse).toString()).toBe("");

    const parsedTrue = parseDealsSearchQuery({
      direct: "1",
      extreme: "1",
    });
    expect(parsedTrue.directOnly).toBe(true);
    expect(parsedTrue.extremeBudget).toBe(true);
    expect(parsedTrue.minRating).toBe(0);
    expect(serializeDealsSearchParams(parsedTrue).toString()).toBe(
      "direct=1&extreme=1",
    );

    // Resetting individual values back to defaults removes those keys cleanly
    const partial = serializeDealsSearchParams({
      from: "MIL",
      to: "ANYWHERE",
      window: "fri-sun",
      guests: 2,
      directOnly: false,
      minRating: 7.5,
      maxBudget: undefined,
      maxDistanceKm: 5,
      extremeBudget: false,
      sort: "value",
    });
    expect(partial.toString()).toBe("");
    expect(buildDealsUrl("/", { from: "LON", maxBudget: 200, directOnly: true })).toBe(
      "/?from=LON&direct=1&max=200",
    );
  });

  it("strictly rejects malformed query params in parseDealsSearchQuery", () => {
    expect(() => parseDealsSearchQuery({ from: "INVALID" })).toThrow();
    expect(() => parseDealsSearchQuery({ adults: "3" })).toThrow();
    expect(() => parseDealsSearchQuery({ sort: "popular" })).toThrow();
    expect(() => parseDealsSearchQuery({ rating: "12" })).toThrow();
    expect(() => parseDealsSearchQuery({ direct: "maybe" })).toThrow();
    expect(() => parseDealsSearchQuery({ max: "-50" })).toThrow();
    expect(() => parseDealsSearchQuery({ km: "99" })).toThrow();
    expect(() => parseDealsSearchQuery({ win: "tue-thu" })).toThrow();
    expect(() =>
      parseDealsSearchQuery({ date: "2027-02-30_fri-sun" }),
    ).toThrow();
  });

  it("falls back per invalid field in parseSearchParamsWithDefaults while preserving valid short params", () => {
    const recovered = parseSearchParamsWithDefaults({
      from: "rom",
      to: "athens",
      adults: "99",
      sort: "bogus",
      max: "180",
      direct: "1",
      rating: "99",
      km: "-2",
      extreme: "nah",
      date: "2027-02-30_fri-sun",
      win: "invalid",
    });

    expect(recovered).toEqual({
      from: "ROM",
      to: "athens",
      weekend: undefined,
      window: "fri-sun",
      guests: 2,
      directOnly: true,
      minRating: 7.5,
      maxBudget: 180,
      maxDistanceKm: undefined,
      extremeBudget: false,
      sort: "value",
      deal: undefined,
    });
  });

  it("round-trips serialized short URLSearchParams cleanly without emitting defaults", () => {
    const original = {
      from: "MIL",
      to: "ANYWHERE" as const,
      weekend: "2027-01-16_sat-mon",
      window: "sat-mon" as const,
      guests: 1 as const,
      directOnly: true,
      minRating: 8.5,
      maxBudget: 200,
      maxDistanceKm: 3,
      extremeBudget: false,
      sort: "rating" as const,
      deal: "deal-mil-bud-2027-01-16-sat-mon",
    };

    const query = serializeDealsSearchParams(original);
    expect(query.toString()).toBe(
      "date=2027-01-16_sat-mon&adults=1&direct=1&rating=8.5&max=200&km=3&sort=rating&deal=deal-mil-bud-2027-01-16-sat-mon",
    );
    expect(parseDealsSearchQuery(query)).toEqual(original);
  });

  it("validates DealsApiResponse envelopes", () => {
    const milDeals = MOCK_DEALS.filter((deal) => deal.originIata === "MIL");
    const response = {
      deals: milDeals,
      trapAlerts: [...MOCK_TRAP_ALERTS],
      meta: {
        originIata: "MIL",
        totalCount: milDeals.length,
        cachedAt: MOCK_CACHED_AT,
        source: "mock" as const,
      },
    };

    expect(DealsApiResponseSchema.safeParse(response).success).toBe(true);
  });
});
