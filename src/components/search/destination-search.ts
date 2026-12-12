import { MOCK_DESTINATIONS } from "@/data/mock-deals";
import type { CityDestination } from "@/types/deal";
import { ANYWHERE_DESTINATION, type DestinationQuery } from "@/types/search";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function formatDestinationLabel(
  destination: DestinationQuery,
  cities: readonly CityDestination[] = MOCK_DESTINATIONS,
): string {
  if (destination === ANYWHERE_DESTINATION) {
    return "Anywhere";
  }
  const city = findDestinationCity(destination, cities);
  return city ? `${city.name} (${city.iata})` : destination;
}

export function findDestinationCity(
  query: string | undefined,
  cities: readonly CityDestination[] = MOCK_DESTINATIONS,
): CityDestination | undefined {
  if (!query) return undefined;
  const trimmed = query.trim();
  if (!trimmed || trimmed.toUpperCase() === ANYWHERE_DESTINATION) {
    return undefined;
  }

  const upper = trimmed.toUpperCase();
  const lower = trimmed.toLowerCase();

  return cities.find(
    (city) =>
      city.slug === lower ||
      city.iata === upper ||
      normalizeText(city.name) === normalizeText(trimmed),
  );
}

export function matchesAnywhereQuery(query: string): boolean {
  const normalized = normalizeText(query);
  if (!normalized) return true;
  return (
    "anywhere".startsWith(normalized) ||
    "europe".startsWith(normalized) ||
    "all cities".startsWith(normalized)
  );
}

export function searchDestinationCities(
  query: string,
  cities: readonly CityDestination[] = MOCK_DESTINATIONS,
): CityDestination[] {
  const normalized = normalizeText(query);
  if (!normalized) {
    return [...cities];
  }

  const scored: { city: CityDestination; rank: number; index: number }[] = [];

  for (const [index, city] of cities.entries()) {
    const iata = city.iata.toLowerCase();
    const name = normalizeText(city.name);
    const country = normalizeText(city.country);
    const formatted = normalizeText(`${city.name} (${city.iata})`);

    let rank: number | null = null;
    if (normalized === iata || normalized === name || normalized === formatted) {
      rank = 0;
    } else if (iata.startsWith(normalized)) {
      rank = 1;
    } else if (name.startsWith(normalized)) {
      rank = 2;
    } else if (country.startsWith(normalized)) {
      rank = 3;
    } else if (name.includes(normalized) || country.includes(normalized)) {
      rank = 4;
    }

    if (rank !== null) {
      scored.push({ city, rank, index });
    }
  }

  scored.sort((a, b) =>
    a.rank !== b.rank ? a.rank - b.rank : a.index - b.index,
  );

  return scored.map((entry) => entry.city);
}
