"use client";

import { useSyncExternalStore } from "react";

const HOTEL_SELECTION_STORAGE_KEY = "oncrumbs:selected-hotel:v1";

type SelectedHotelMap = Readonly<Record<string, string>>;

const EMPTY_SELECTIONS: SelectedHotelMap = Object.freeze({});

let cachedRaw: string | null | undefined;
let cachedSnapshot: SelectedHotelMap = EMPTY_SELECTIONS;
let memoryFallbackSnapshot: SelectedHotelMap = EMPTY_SELECTIONS;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function parseStoredSelections(raw: string | null): SelectedHotelMap {
  if (!raw) return EMPTY_SELECTIONS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return EMPTY_SELECTIONS;
    }
    const clean: Record<string, string> = {};
    for (const [dealId, hotelId] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (typeof hotelId === "string" && hotelId.trim().length > 0) {
        clean[dealId] = hotelId;
      }
    }
    return clean;
  } catch {
    return EMPTY_SELECTIONS;
  }
}

function getSelectedHotelSnapshot(): SelectedHotelMap {
  if (typeof window === "undefined") {
    return EMPTY_SELECTIONS;
  }
  try {
    const raw = window.sessionStorage.getItem(HOTEL_SELECTION_STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = parseStoredSelections(raw);
    }
    return cachedSnapshot;
  } catch {
    return memoryFallbackSnapshot;
  }
}

function getServerSelectedHotelSnapshot(): SelectedHotelMap {
  return EMPTY_SELECTIONS;
}

function subscribeSelectedHotels(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Persists the user's chosen hotel ID for a deal in sessionStorage so mobile
 * tab eviction/reloads during Step 1 never reset Budget/Upgrade back to Value.
 */
export function recordSelectedHotelSession(dealId: string, hotelId: string) {
  if (!dealId || !hotelId) return;
  const current = getSelectedHotelSnapshot();
  if (current[dealId] === hotelId) {
    return;
  }

  const next: SelectedHotelMap = {
    ...current,
    [dealId]: hotelId,
  };

  memoryFallbackSnapshot = next;
  try {
    if (typeof window !== "undefined") {
      const serialized = JSON.stringify(next);
      window.sessionStorage.setItem(HOTEL_SELECTION_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedSnapshot = next;
    }
  } catch {
    cachedSnapshot = next;
  }
  notifyListeners();
}

/**
 * Clears session hotel-tier selection state (used in tests).
 */
export function resetHotelSelectionSession() {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_SELECTIONS;
  memoryFallbackSnapshot = EMPTY_SELECTIONS;
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(HOTEL_SELECTION_STORAGE_KEY);
    }
  } catch {
    // ignore restricted storage errors
  }
  notifyListeners();
}

export function useSelectedHotelIdForDeal(
  dealId: string | null | undefined,
): string | null {
  const selections = useSyncExternalStore(
    subscribeSelectedHotels,
    getSelectedHotelSnapshot,
    getServerSelectedHotelSnapshot,
  );
  return dealId ? (selections[dealId] ?? null) : null;
}
