import path from "node:path";
import { pathToFileURL } from "node:url";
import { config } from "dotenv";
import { sql } from "drizzle-orm";
import {
  AirportHubSchema,
  CityDestinationSchema,
  type AirportHub,
  type CityDestination,
} from "../types/deal";
import { closeDb, getDb, type Database } from "./index";
import { airports, cities, type NewAirportRow, type NewCityRow } from "./schema";

/**
 * Top 20 European departure airport hubs used for Tier-0 weekend flight syncs.
 */
export const EUROPEAN_AIRPORT_HUBS: readonly AirportHub[] =
  AirportHubSchema.array().parse([
    { iata: "MIL", city: "Milan", country: "Italy", lat: 45.4642, lng: 9.19, isLaunchHub: true },
    { iata: "LON", city: "London", country: "United Kingdom", lat: 51.5072, lng: -0.1276, isLaunchHub: true },
    { iata: "ROM", city: "Rome", country: "Italy", lat: 41.9028, lng: 12.4964, isLaunchHub: true },
    { iata: "PAR", city: "Paris", country: "France", lat: 48.8566, lng: 2.3522, isLaunchHub: true },
    { iata: "MAD", city: "Madrid", country: "Spain", lat: 40.4168, lng: -3.7038, isLaunchHub: true },
    { iata: "BCN", city: "Barcelona", country: "Spain", lat: 41.3874, lng: 2.1686, isLaunchHub: true },
    { iata: "BER", city: "Berlin", country: "Germany", lat: 52.52, lng: 13.405, isLaunchHub: true },
    { iata: "AMS", city: "Amsterdam", country: "Netherlands", lat: 52.3676, lng: 4.9041, isLaunchHub: true },
    { iata: "DUB", city: "Dublin", country: "Ireland", lat: 53.3498, lng: -6.2603, isLaunchHub: true },
    { iata: "MUC", city: "Munich", country: "Germany", lat: 48.1351, lng: 11.582, isLaunchHub: true },
    { iata: "FRA", city: "Frankfurt", country: "Germany", lat: 50.1109, lng: 8.6821, isLaunchHub: true },
    { iata: "VIE", city: "Vienna", country: "Austria", lat: 48.2082, lng: 16.3738, isLaunchHub: true },
    { iata: "ZRH", city: "Zurich", country: "Switzerland", lat: 47.3769, lng: 8.5417, isLaunchHub: true },
    { iata: "BRU", city: "Brussels", country: "Belgium", lat: 50.8503, lng: 4.3517, isLaunchHub: true },
    { iata: "LIS", city: "Lisbon", country: "Portugal", lat: 38.7223, lng: -9.1393, isLaunchHub: true },
    { iata: "CPH", city: "Copenhagen", country: "Denmark", lat: 55.6761, lng: 12.5683, isLaunchHub: true },
    { iata: "STO", city: "Stockholm", country: "Sweden", lat: 59.3293, lng: 18.0686, isLaunchHub: true },
    { iata: "PRG", city: "Prague", country: "Czechia", lat: 50.0755, lng: 14.4378, isLaunchHub: true },
    { iata: "WAW", city: "Warsaw", country: "Poland", lat: 52.2297, lng: 21.0122, isLaunchHub: true },
    { iata: "ATH", city: "Athens", country: "Greece", lat: 37.9838, lng: 23.7275, isLaunchHub: true },
  ]);

/**
 * Top 50 European weekend destination cities (first 12 align 1:1 with launch
 * fixtures in `src/data/mock-deals.ts` and `public/images/cities/*.jpg`).
 */
export const EUROPEAN_DESTINATIONS: readonly CityDestination[] =
  CityDestinationSchema.array().parse([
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
      slug: "budapest",
      name: "Budapest",
      country: "Hungary",
      iata: "BUD",
      imageUrl: "/images/cities/budapest.jpg",
      centerLat: 47.4979,
      centerLng: 19.0402,
      avgWeekendTotalEur: 165,
    },
    {
      slug: "lisbon",
      name: "Lisbon",
      country: "Portugal",
      iata: "LIS",
      imageUrl: "/images/cities/lisbon.jpg",
      centerLat: 38.7223,
      centerLng: -9.1393,
      avgWeekendTotalEur: 195,
    },
    {
      slug: "amsterdam",
      name: "Amsterdam",
      country: "Netherlands",
      iata: "AMS",
      imageUrl: "/images/cities/amsterdam.jpg",
      centerLat: 52.3676,
      centerLng: 4.9041,
      avgWeekendTotalEur: 285,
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
    {
      slug: "gdansk",
      name: "Gdansk",
      country: "Poland",
      iata: "GDN",
      imageUrl: "/images/cities/gdansk.jpg",
      centerLat: 54.352,
      centerLng: 18.6466,
      avgWeekendTotalEur: 155,
    },
    {
      slug: "prague",
      name: "Prague",
      country: "Czechia",
      iata: "PRG",
      imageUrl: "/images/cities/prague.jpg",
      centerLat: 50.0755,
      centerLng: 14.4378,
      avgWeekendTotalEur: 180,
    },
    {
      slug: "seville",
      name: "Seville",
      country: "Spain",
      iata: "SVQ",
      imageUrl: "/images/cities/seville.jpg",
      centerLat: 37.3891,
      centerLng: -5.9845,
      avgWeekendTotalEur: 225,
    },
    {
      slug: "athens",
      name: "Athens",
      country: "Greece",
      iata: "ATH",
      imageUrl: "/images/cities/athens.jpg",
      centerLat: 37.9838,
      centerLng: 23.7275,
      avgWeekendTotalEur: 170,
    },
    {
      slug: "valencia",
      name: "Valencia",
      country: "Spain",
      iata: "VLC",
      imageUrl: "/images/cities/valencia.jpg",
      centerLat: 39.4699,
      centerLng: -0.3763,
      avgWeekendTotalEur: 185,
    },
    {
      slug: "vienna",
      name: "Vienna",
      country: "Austria",
      iata: "VIE",
      imageUrl: "/images/cities/vienna.jpg",
      centerLat: 48.2082,
      centerLng: 16.3738,
      avgWeekendTotalEur: 255,
    },
    {
      slug: "barcelona",
      name: "Barcelona",
      country: "Spain",
      iata: "BCN",
      imageUrl: "/images/cities/barcelona.jpg",
      centerLat: 41.3874,
      centerLng: 2.1686,
      avgWeekendTotalEur: 235,
    },
    {
      slug: "madrid",
      name: "Madrid",
      country: "Spain",
      iata: "MAD",
      imageUrl: "/images/cities/madrid.jpg",
      centerLat: 40.4168,
      centerLng: -3.7038,
      avgWeekendTotalEur: 215,
    },
    {
      slug: "malaga",
      name: "Malaga",
      country: "Spain",
      iata: "AGP",
      imageUrl: "/images/cities/malaga.jpg",
      centerLat: 36.7213,
      centerLng: -4.4214,
      avgWeekendTotalEur: 195,
    },
    {
      slug: "palma",
      name: "Palma de Mallorca",
      country: "Spain",
      iata: "PMI",
      imageUrl: "/images/cities/palma.jpg",
      centerLat: 39.5696,
      centerLng: 2.6502,
      avgWeekendTotalEur: 230,
    },
    {
      slug: "bilbao",
      name: "Bilbao",
      country: "Spain",
      iata: "BIO",
      imageUrl: "/images/cities/bilbao.jpg",
      centerLat: 43.263,
      centerLng: -2.935,
      avgWeekendTotalEur: 205,
    },
    {
      slug: "rome",
      name: "Rome",
      country: "Italy",
      iata: "ROM",
      imageUrl: "/images/cities/rome.jpg",
      centerLat: 41.9028,
      centerLng: 12.4964,
      avgWeekendTotalEur: 230,
    },
    {
      slug: "milan",
      name: "Milan",
      country: "Italy",
      iata: "MIL",
      imageUrl: "/images/cities/milan.jpg",
      centerLat: 45.4642,
      centerLng: 9.19,
      avgWeekendTotalEur: 240,
    },
    {
      slug: "naples",
      name: "Naples",
      country: "Italy",
      iata: "NAP",
      imageUrl: "/images/cities/naples.jpg",
      centerLat: 40.8518,
      centerLng: 14.2681,
      avgWeekendTotalEur: 175,
    },
    {
      slug: "bologna",
      name: "Bologna",
      country: "Italy",
      iata: "BLQ",
      imageUrl: "/images/cities/bologna.jpg",
      centerLat: 44.4949,
      centerLng: 11.3426,
      avgWeekendTotalEur: 195,
    },
    {
      slug: "venice",
      name: "Venice",
      country: "Italy",
      iata: "VCE",
      imageUrl: "/images/cities/venice.jpg",
      centerLat: 45.4408,
      centerLng: 12.3155,
      avgWeekendTotalEur: 265,
    },
    {
      slug: "florence",
      name: "Florence",
      country: "Italy",
      iata: "FLR",
      imageUrl: "/images/cities/florence.jpg",
      centerLat: 43.7696,
      centerLng: 11.2558,
      avgWeekendTotalEur: 250,
    },
    {
      slug: "palermo",
      name: "Palermo",
      country: "Italy",
      iata: "PMO",
      imageUrl: "/images/cities/palermo.jpg",
      centerLat: 38.1157,
      centerLng: 13.3615,
      avgWeekendTotalEur: 170,
    },
    {
      slug: "paris",
      name: "Paris",
      country: "France",
      iata: "PAR",
      imageUrl: "/images/cities/paris.jpg",
      centerLat: 48.8566,
      centerLng: 2.3522,
      avgWeekendTotalEur: 290,
    },
    {
      slug: "nice",
      name: "Nice",
      country: "France",
      iata: "NCE",
      imageUrl: "/images/cities/nice.jpg",
      centerLat: 43.7102,
      centerLng: 7.262,
      avgWeekendTotalEur: 245,
    },
    {
      slug: "lyon",
      name: "Lyon",
      country: "France",
      iata: "LYS",
      imageUrl: "/images/cities/lyon.jpg",
      centerLat: 45.764,
      centerLng: 4.8357,
      avgWeekendTotalEur: 210,
    },
    {
      slug: "bordeaux",
      name: "Bordeaux",
      country: "France",
      iata: "BOD",
      imageUrl: "/images/cities/bordeaux.jpg",
      centerLat: 44.8378,
      centerLng: -0.5792,
      avgWeekendTotalEur: 215,
    },
    {
      slug: "marseille",
      name: "Marseille",
      country: "France",
      iata: "MRS",
      imageUrl: "/images/cities/marseille.jpg",
      centerLat: 43.2965,
      centerLng: 5.3698,
      avgWeekendTotalEur: 195,
    },
    {
      slug: "berlin",
      name: "Berlin",
      country: "Germany",
      iata: "BER",
      imageUrl: "/images/cities/berlin.jpg",
      centerLat: 52.52,
      centerLng: 13.405,
      avgWeekendTotalEur: 215,
    },
    {
      slug: "munich",
      name: "Munich",
      country: "Germany",
      iata: "MUC",
      imageUrl: "/images/cities/munich.jpg",
      centerLat: 48.1351,
      centerLng: 11.582,
      avgWeekendTotalEur: 255,
    },
    {
      slug: "hamburg",
      name: "Hamburg",
      country: "Germany",
      iata: "HAM",
      imageUrl: "/images/cities/hamburg.jpg",
      centerLat: 53.5511,
      centerLng: 9.9937,
      avgWeekendTotalEur: 230,
    },
    {
      slug: "cologne",
      name: "Cologne",
      country: "Germany",
      iata: "CGN",
      imageUrl: "/images/cities/cologne.jpg",
      centerLat: 50.9375,
      centerLng: 6.9603,
      avgWeekendTotalEur: 205,
    },
    {
      slug: "edinburgh",
      name: "Edinburgh",
      country: "United Kingdom",
      iata: "EDI",
      imageUrl: "/images/cities/edinburgh.jpg",
      centerLat: 55.9533,
      centerLng: -3.1883,
      avgWeekendTotalEur: 265,
    },
    {
      slug: "dublin",
      name: "Dublin",
      country: "Ireland",
      iata: "DUB",
      imageUrl: "/images/cities/dublin.jpg",
      centerLat: 53.3498,
      centerLng: -6.2603,
      avgWeekendTotalEur: 275,
    },
    {
      slug: "brussels",
      name: "Brussels",
      country: "Belgium",
      iata: "BRU",
      imageUrl: "/images/cities/brussels.jpg",
      centerLat: 50.8503,
      centerLng: 4.3517,
      avgWeekendTotalEur: 220,
    },
    {
      slug: "copenhagen",
      name: "Copenhagen",
      country: "Denmark",
      iata: "CPH",
      imageUrl: "/images/cities/copenhagen.jpg",
      centerLat: 55.6761,
      centerLng: 12.5683,
      avgWeekendTotalEur: 280,
    },
    {
      slug: "stockholm",
      name: "Stockholm",
      country: "Sweden",
      iata: "STO",
      imageUrl: "/images/cities/stockholm.jpg",
      centerLat: 59.3293,
      centerLng: 18.0686,
      avgWeekendTotalEur: 260,
    },
    {
      slug: "oslo",
      name: "Oslo",
      country: "Norway",
      iata: "OSL",
      imageUrl: "/images/cities/oslo.jpg",
      centerLat: 59.9139,
      centerLng: 10.7522,
      avgWeekendTotalEur: 270,
    },
    {
      slug: "helsinki",
      name: "Helsinki",
      country: "Finland",
      iata: "HEL",
      imageUrl: "/images/cities/helsinki.jpg",
      centerLat: 60.1699,
      centerLng: 24.9384,
      avgWeekendTotalEur: 250,
    },
    {
      slug: "zurich",
      name: "Zurich",
      country: "Switzerland",
      iata: "ZRH",
      imageUrl: "/images/cities/zurich.jpg",
      centerLat: 47.3769,
      centerLng: 8.5417,
      avgWeekendTotalEur: 325,
    },
    {
      slug: "warsaw",
      name: "Warsaw",
      country: "Poland",
      iata: "WAW",
      imageUrl: "/images/cities/warsaw.jpg",
      centerLat: 52.2297,
      centerLng: 21.0122,
      avgWeekendTotalEur: 150,
    },
    {
      slug: "wroclaw",
      name: "Wroclaw",
      country: "Poland",
      iata: "WRO",
      imageUrl: "/images/cities/wroclaw.jpg",
      centerLat: 51.1079,
      centerLng: 17.0385,
      avgWeekendTotalEur: 145,
    },
    {
      slug: "bucharest",
      name: "Bucharest",
      country: "Romania",
      iata: "BUH",
      imageUrl: "/images/cities/bucharest.jpg",
      centerLat: 44.4268,
      centerLng: 26.1025,
      avgWeekendTotalEur: 140,
    },
    {
      slug: "sofia",
      name: "Sofia",
      country: "Bulgaria",
      iata: "SOF",
      imageUrl: "/images/cities/sofia.jpg",
      centerLat: 42.6977,
      centerLng: 23.3219,
      avgWeekendTotalEur: 135,
    },
    {
      slug: "thessaloniki",
      name: "Thessaloniki",
      country: "Greece",
      iata: "SKG",
      imageUrl: "/images/cities/thessaloniki.jpg",
      centerLat: 40.6401,
      centerLng: 22.9444,
      avgWeekendTotalEur: 160,
    },
    {
      slug: "split",
      name: "Split",
      country: "Croatia",
      iata: "SPU",
      imageUrl: "/images/cities/split.jpg",
      centerLat: 43.5081,
      centerLng: 16.4402,
      avgWeekendTotalEur: 205,
    },
    {
      slug: "dubrovnik",
      name: "Dubrovnik",
      country: "Croatia",
      iata: "DBV",
      imageUrl: "/images/cities/dubrovnik.jpg",
      centerLat: 42.6507,
      centerLng: 18.0944,
      avgWeekendTotalEur: 235,
    },
    {
      slug: "tallinn",
      name: "Tallinn",
      country: "Estonia",
      iata: "TLL",
      imageUrl: "/images/cities/tallinn.jpg",
      centerLat: 59.437,
      centerLng: 24.7536,
      avgWeekendTotalEur: 175,
    },
    {
      slug: "riga",
      name: "Riga",
      country: "Latvia",
      iata: "RIX",
      imageUrl: "/images/cities/riga.jpg",
      centerLat: 56.9496,
      centerLng: 24.1052,
      avgWeekendTotalEur: 155,
    },
  ]);

export interface SeedResult {
  airportsUpserted: number;
  citiesUpserted: number;
}

type DbExecutor = Pick<Database, "insert">;

export function toAirportSeedRows(
  hubs: readonly AirportHub[] = EUROPEAN_AIRPORT_HUBS,
): NewAirportRow[] {
  return hubs.map((hub) => ({
    iata: hub.iata,
    city: hub.city,
    country: hub.country,
    lat: hub.lat,
    lng: hub.lng,
    isLaunchHub: hub.isLaunchHub,
  }));
}

export function toCitySeedRows(
  destinations: readonly CityDestination[] = EUROPEAN_DESTINATIONS,
): NewCityRow[] {
  return destinations.map((city) => ({
    slug: city.slug,
    name: city.name,
    country: city.country,
    iata: city.iata,
    imageUrl: city.imageUrl,
    centerLat: city.centerLat,
    centerLng: city.centerLng,
    avgWeekendTotalEur: city.avgWeekendTotalEur,
  }));
}

export function buildAirportsUpsertQuery(
  executor: DbExecutor,
  hubs: readonly AirportHub[] = EUROPEAN_AIRPORT_HUBS,
) {
  return executor
    .insert(airports)
    .values(toAirportSeedRows(hubs))
    .onConflictDoUpdate({
      target: airports.iata,
      set: {
        city: sql.raw(`excluded.${airports.city.name}`),
        country: sql.raw(`excluded.${airports.country.name}`),
        lat: sql.raw(`excluded.${airports.lat.name}`),
        lng: sql.raw(`excluded.${airports.lng.name}`),
        isLaunchHub: sql.raw(`excluded.${airports.isLaunchHub.name}`),
        updatedAt: sql`now()`,
      },
    });
}

export function buildCitiesUpsertQuery(
  executor: DbExecutor,
  destinations: readonly CityDestination[] = EUROPEAN_DESTINATIONS,
) {
  return executor
    .insert(cities)
    .values(toCitySeedRows(destinations))
    .onConflictDoUpdate({
      target: cities.slug,
      set: {
        name: sql.raw(`excluded.${cities.name.name}`),
        country: sql.raw(`excluded.${cities.country.name}`),
        iata: sql.raw(`excluded.${cities.iata.name}`),
        imageUrl: sql.raw(`excluded.${cities.imageUrl.name}`),
        centerLat: sql.raw(`excluded.${cities.centerLat.name}`),
        centerLng: sql.raw(`excluded.${cities.centerLng.name}`),
        avgWeekendTotalEur: sql.raw(
          `excluded.${cities.avgWeekendTotalEur.name}`,
        ),
        updatedAt: sql`now()`,
      },
    });
}

/**
 * Idempotently upserts all 20 European departure hubs and 50 weekend
 * destination cities inside a single PostgreSQL transaction.
 */
export async function seedDatabase(
  database: Pick<Database, "transaction">,
  options?: {
    hubs?: readonly AirportHub[];
    destinations?: readonly CityDestination[];
  },
): Promise<SeedResult> {
  const hubs = options?.hubs ?? EUROPEAN_AIRPORT_HUBS;
  const destinations = options?.destinations ?? EUROPEAN_DESTINATIONS;

  await database.transaction(async (tx) => {
    if (hubs.length > 0) {
      await buildAirportsUpsertQuery(tx, hubs);
    }
    if (destinations.length > 0) {
      await buildCitiesUpsertQuery(tx, destinations);
    }
  });

  return {
    airportsUpserted: hubs.length,
    citiesUpserted: destinations.length,
  };
}

function isDirectExecution(): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }
  return pathToFileURL(path.resolve(entryArg)).href === import.meta.url;
}

async function runSeedCli(): Promise<void> {
  config({ path: ".env.local" });
  config({ path: ".env" });

  try {
    const result = await seedDatabase(getDb());
    console.log(
      `Seeded ${result.airportsUpserted} European airport hubs and ${result.citiesUpserted} destination cities.`,
    );
  } finally {
    await closeDb();
  }
}

if (isDirectExecution()) {
  runSeedCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Database seed failed: ${message}`);
    process.exitCode = 1;
  });
}
