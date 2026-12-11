import { describe, expect, it } from "vitest";
import {
  ANYWHERE_DESTINATION,
  DealsApiResponseSchema,
  DEFAULT_SEARCH_PARAMS,
  parseDealsSearchQuery,
  parseSearchParamsWithDefaults,
  serializeDealsSearchParams,
} from "./search";
import { MOCK_CACHED_AT, MOCK_DEALS, MOCK_TRAP_ALERTS } from "@/data/mock-deals";

describe("search schemas and URL query helpers (src/types/search.ts)", () => {
  it("returns canonical defaults when query is empty", () => {
    expect(parseDealsSearchQuery(new URLSearchParams())).toEqual(
      DEFAULT_SEARCH_PARAMS,
    );
    expect(parseDealsSearchQuery({})).toEqual(DEFAULT_SEARCH_PARAMS);
  });

  it("normalizes IATA codes, ANYWHERE, city slugs, booleans, and numbers", () => {
    const parsed = parseDealsSearchQuery(
      new URLSearchParams(
        "from=lon&to=opo&weekend=2027-01-15_fri-mon&guests=1&directOnly=true&minRating=8.5&maxBudget=200&maxDistanceKm=3&extremeBudget=false&sort=cheapest&deal=deal-lon-prg-2027-01-15-fri-sun",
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

  it("handles false boolean strings cleanly without coercing 'false' to true", () => {
    const parsed = parseDealsSearchQuery({
      directOnly: "false",
      extremeBudget: "0",
    });

    expect(parsed.directOnly).toBe(false);
    expect(parsed.extremeBudget).toBe(false);

    const parsedNumericTrue = parseDealsSearchQuery({
      directOnly: "1",
      extremeBudget: "true",
    });

    expect(parsedNumericTrue.directOnly).toBe(true);
    expect(parsedNumericTrue.extremeBudget).toBe(true);
  });

  it("strictly rejects malformed query params in parseDealsSearchQuery", () => {
    expect(() => parseDealsSearchQuery({ from: "INVALID" })).toThrow();
    expect(() => parseDealsSearchQuery({ guests: "3" })).toThrow();
    expect(() => parseDealsSearchQuery({ sort: "popular" })).toThrow();
    expect(() => parseDealsSearchQuery({ minRating: "12" })).toThrow();
    expect(() => parseDealsSearchQuery({ directOnly: "maybe" })).toThrow();
    expect(() =>
      parseDealsSearchQuery({ weekend: "2027-02-30_fri-sun" }),
    ).toThrow();
  });

  it("falls back per invalid field in parseSearchParamsWithDefaults while preserving valid params", () => {
    const recovered = parseSearchParamsWithDefaults({
      from: "rom",
      to: "athens",
      guests: "99",
      sort: "bogus",
      maxBudget: "180",
      directOnly: "1",
      weekend: "2027-02-30_fri-sun",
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

  it("round-trips serialized URLSearchParams cleanly", () => {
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
