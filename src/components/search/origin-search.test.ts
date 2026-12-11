import { describe, expect, it } from "vitest";
import { MOCK_AIRPORT_HUBS } from "@/data/mock-deals";
import {
  findAirportHubByIata,
  findNearestAirportHub,
  formatOriginLabel,
  getDefaultOriginHub,
  searchAirportHubs,
} from "./origin-search";

describe("EU airport fuzzy search (src/components/search/origin-search.ts)", () => {
  it("defaults cleanly to Milan (MIL) and formats labels consistently", () => {
    const defaultHub = getDefaultOriginHub();
    expect(defaultHub.iata).toBe("MIL");
    expect(formatOriginLabel(defaultHub)).toBe("Milan (MIL)");
    expect(findAirportHubByIata("lon")?.city).toBe("London");
  });

  it("returns all 20 European hubs when query is empty", () => {
    const all = searchAirportHubs("");
    expect(all).toHaveLength(20);
    expect(all[0].iata).toBe("MIL");
    expect(all[1].iata).toBe("LON");
    expect(all[2].iata).toBe("ROM");
  });

  it("ranks exact IATA codes and prefixes first", () => {
    expect(searchAirportHubs("MAD")[0].iata).toBe("MAD");
    expect(searchAirportHubs("ams")[0].iata).toBe("AMS");
    expect(searchAirportHubs("ber")[0].iata).toBe("BER");
  });

  it("matches by city, country, diacritics, typos, and ordered subsequences", () => {
    // Country search
    const italianHubs = searchAirportHubs("Italy").map((hub) => hub.iata);
    expect(italianHubs).toEqual(["MIL", "ROM"]);

    // Diacritics normalized
    expect(searchAirportHubs("Zürich")[0].iata).toBe("ZRH");

    // 1-edit typo / transposition tolerance
    expect(searchAirportHubs("Roma")[0].iata).toBe("ROM");
    expect(searchAirportHubs("Milna")[0].iata).toBe("MIL");
    expect(searchAirportHubs("Londn")[0].iata).toBe("LON");

    // Subsequence match
    expect(searchAirportHubs("mln")[0].iata).toBe("MIL");
    expect(searchAirportHubs("bcn")[0].iata).toBe("BCN");
  });

  it("returns an empty array when no EU hub matches", () => {
    expect(searchAirportHubs("zzzzz")).toEqual([]);
  });

  it("resolves nearest European hub from coordinates via Haversine distance", () => {
    expect(findNearestAirportHub(51.5, -0.1, MOCK_AIRPORT_HUBS).iata).toBe(
      "LON",
    );
    expect(findNearestAirportHub(48.85, 2.35, MOCK_AIRPORT_HUBS).iata).toBe(
      "PAR",
    );
    expect(findNearestAirportHub(45.5, 9.2, MOCK_AIRPORT_HUBS).iata).toBe(
      "MIL",
    );
  });
});
