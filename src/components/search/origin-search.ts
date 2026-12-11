import { MOCK_AIRPORT_HUBS } from "@/data/mock-deals";
import type { AirportHub } from "@/types/deal";
import { DEFAULT_ORIGIN_IATA } from "@/types/search";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isOrderedSubsequence(query: string, target: string): boolean {
  if (query.length < 2) return false;
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) {
      qi += 1;
    }
  }
  return qi === query.length;
}

function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;

  // Adjacent transposition (e.g. "milna" vs "milan")
  if (a.length === b.length) {
    let mismatches = 0;
    let firstMismatch = -1;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        mismatches += 1;
        if (firstMismatch === -1) firstMismatch = i;
        if (mismatches > 2) return false;
      }
    }
    if (mismatches <= 1) return true;
    return (
      mismatches === 2 &&
      firstMismatch + 1 < a.length &&
      a[firstMismatch] === b[firstMismatch + 1] &&
      a[firstMismatch + 1] === b[firstMismatch]
    );
  }

  // Single insertion or deletion
  const shorter = a.length < b.length ? a : b;
  const longer = a.length < b.length ? b : a;
  let si = 0;
  let li = 0;
  let skipped = false;
  while (si < shorter.length && li < longer.length) {
    if (shorter[si] === longer[li]) {
      si += 1;
      li += 1;
    } else {
      if (skipped) return false;
      skipped = true;
      li += 1;
    }
  }
  return true;
}

export function formatOriginLabel(hub: AirportHub): string {
  return `${hub.city} (${hub.iata})`;
}

export function findAirportHubByIata(
  iata: string | undefined,
  hubs: readonly AirportHub[] = MOCK_AIRPORT_HUBS,
): AirportHub | undefined {
  if (!iata) return undefined;
  const normalized = iata.trim().toUpperCase();
  return hubs.find((hub) => hub.iata === normalized);
}

export function getDefaultOriginHub(
  hubs: readonly AirportHub[] = MOCK_AIRPORT_HUBS,
): AirportHub {
  return findAirportHubByIata(DEFAULT_ORIGIN_IATA, hubs) ?? hubs[0];
}

export function findNearestAirportHub(
  lat: number,
  lng: number,
  hubs: readonly AirportHub[] = MOCK_AIRPORT_HUBS,
): AirportHub {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let best = getDefaultOriginHub(hubs);
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const hub of hubs) {
    const dLat = toRad(hub.lat - lat);
    const dLng = toRad(hub.lng - lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const a =
      sinLat * sinLat +
      Math.cos(toRad(lat)) * Math.cos(toRad(hub.lat)) * sinLng * sinLng;
    const distance = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = hub;
    }
  }

  return best;
}

function rankHubMatch(hub: AirportHub, normalizedQuery: string): number | null {
  const iata = hub.iata.toLowerCase();
  const city = normalizeText(hub.city);
  const country = normalizeText(hub.country);
  const formatted = normalizeText(formatOriginLabel(hub));

  if (normalizedQuery === iata || normalizedQuery === formatted) return 0;
  if (iata.startsWith(normalizedQuery)) return 1;
  if (city.startsWith(normalizedQuery)) return 2;
  if (country.startsWith(normalizedQuery)) return 3;
  if (city.includes(normalizedQuery) || country.includes(normalizedQuery)) {
    return 4;
  }
  if (
    isWithinEditDistanceOne(normalizedQuery, iata) ||
    isWithinEditDistanceOne(normalizedQuery, city) ||
    (normalizedQuery.length >= 4 &&
      isWithinEditDistanceOne(
        normalizedQuery,
        city.slice(0, normalizedQuery.length),
      ))
  ) {
    return 5;
  }
  if (
    isOrderedSubsequence(normalizedQuery, city) ||
    isOrderedSubsequence(normalizedQuery, `${city} ${iata}`)
  ) {
    return 6;
  }

  return null;
}

export function searchAirportHubs(
  query: string,
  hubs: readonly AirportHub[] = MOCK_AIRPORT_HUBS,
): AirportHub[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return [...hubs];
  }

  const scored: { hub: AirportHub; rank: number; index: number }[] = [];
  for (const [index, hub] of hubs.entries()) {
    const rank = rankHubMatch(hub, normalizedQuery);
    if (rank !== null) {
      scored.push({ hub, rank, index });
    }
  }

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.hub.isLaunchHub !== b.hub.isLaunchHub) {
      return a.hub.isLaunchHub ? -1 : 1;
    }
    return a.index - b.index;
  });

  return scored.map((entry) => entry.hub);
}
