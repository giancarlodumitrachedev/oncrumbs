"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { formatEur } from "@/components/deals/deal-format";
import type { FlightOffer, GuestCount, HotelOffer } from "@/types/deal";
import styles from "./BookingChecklistFooter.module.css";

const SESSION_STORAGE_KEY = "oncrumbs:booking-steps:v1";

interface OpenedStepsSnapshot {
  readonly flights: readonly string[];
  readonly hotels: readonly string[];
}

const EMPTY_SNAPSHOT: OpenedStepsSnapshot = Object.freeze({
  flights: Object.freeze([]),
  hotels: Object.freeze([]),
});

let cachedRaw: string | null | undefined;
let cachedSnapshot: OpenedStepsSnapshot = EMPTY_SNAPSHOT;
let memoryFallbackSnapshot: OpenedStepsSnapshot = EMPTY_SNAPSHOT;
const storeListeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of storeListeners) {
    listener();
  }
}

function parseStoredSteps(raw: string | null): OpenedStepsSnapshot {
  if (!raw) return EMPTY_SNAPSHOT;
  try {
    const parsed = JSON.parse(raw) as Partial<{
      flights: unknown;
      hotels: unknown;
    }>;
    const flights = Array.isArray(parsed.flights)
      ? parsed.flights.filter((item): item is string => typeof item === "string")
      : [];
    const hotels = Array.isArray(parsed.hotels)
      ? parsed.hotels.filter((item): item is string => typeof item === "string")
      : [];
    return { flights, hotels };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function getOpenedStepsSnapshot(): OpenedStepsSnapshot {
  if (typeof window === "undefined") {
    return EMPTY_SNAPSHOT;
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = parseStoredSteps(raw);
    }
    return cachedSnapshot;
  } catch {
    return memoryFallbackSnapshot;
  }
}

function getServerStepsSnapshot(): OpenedStepsSnapshot {
  return EMPTY_SNAPSHOT;
}

function subscribeOpenedSteps(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function recordStepOpened(step: "flight" | "hotel", offerId: string) {
  const current = getOpenedStepsSnapshot();
  const list = step === "flight" ? current.flights : current.hotels;
  if (list.includes(offerId)) {
    return;
  }

  const next: OpenedStepsSnapshot =
    step === "flight"
      ? { flights: [...current.flights, offerId], hotels: current.hotels }
      : { flights: current.flights, hotels: [...current.hotels, offerId] };

  memoryFallbackSnapshot = next;
  try {
    if (typeof window !== "undefined") {
      const serialized = JSON.stringify(next);
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedSnapshot = next;
    }
  } catch {
    cachedSnapshot = next;
  }
  notifyListeners();
}

/**
 * Clears session booking-step state (used in tests).
 */
export function resetBookingChecklistSession() {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_SNAPSHOT;
  memoryFallbackSnapshot = EMPTY_SNAPSHOT;
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted environments
  }
  notifyListeners();
}

function ExternalLinkIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.stepIcon}
    >
      <path d="M6.5 3.5h6v6" />
      <path d="M12.5 3.5 6 10" />
      <path d="M10.5 10.5v2a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.stepIcon}
    >
      <path d="M3.2 8.4 6.5 11.7 12.8 4.8" />
    </svg>
  );
}

export interface BookingChecklistFooterProps {
  flight: FlightOffer;
  hotel: HotelOffer;
  guests: GuestCount;
  /** Optional custom flight outbound href (Phase 42 `/api/out/flight`) */
  flightHref?: string;
  /** Optional custom hotel outbound href (Phase 42 `/api/out/hotel`) */
  hotelHref?: string;
  onStepOpened?: (step: "flight" | "hotel", offerId: string) => void;
  className?: string;
}

export function BookingChecklistFooter({
  flight,
  hotel,
  guests,
  flightHref,
  hotelHref,
  onStepOpened,
  className,
}: BookingChecklistFooterProps) {
  const opened = useSyncExternalStore(
    subscribeOpenedSteps,
    getOpenedStepsSnapshot,
    getServerStepsSnapshot,
  );
  const [announcement, setAnnouncement] = useState("");

  const flightOpened = opened.flights.includes(flight.id);
  const hotelOpened = opened.hotels.includes(hotel.id);

  const flightPayableEur = Math.round(flight.priceEur * guests * 100) / 100;
  const hotelPayableEur = Math.round(hotel.priceTotalEur * 100) / 100;
  const combinedGroupEur =
    Math.round((flightPayableEur + hotelPayableEur) * 100) / 100;
  const combinedPerPersonEur =
    Math.round((combinedGroupEur / guests) * 100) / 100;
  const flightPriceLabel = formatEur(flightPayableEur);
  const hotelPriceLabel = formatEur(hotelPayableEur);
  const combinedPerPersonLabel = formatEur(combinedPerPersonEur);
  const combinedGroupLabel = formatEur(combinedGroupEur);

  const flightActionLabel =
    guests === 2
      ? `Step 1: Book Flight (${flightPriceLabel} for 2 on ${flight.partnerName})`
      : `Step 1: Book Flight (${flightPriceLabel} on ${flight.partnerName})`;
  const hotelActionLabel = `Step 2: Lock Hotel (${hotelPriceLabel} room on ${hotel.partnerName})`;
  const combinedSummaryValue =
    guests === 2
      ? `${combinedPerPersonLabel}/person · ${combinedGroupLabel} for 2`
      : `${combinedPerPersonLabel} total`;

  const handleFlightClick = useCallback(() => {
    recordStepOpened("flight", flight.id);
    setAnnouncement(`Flight opened in new tab on ${flight.partnerName}.`);
    onStepOpened?.("flight", flight.id);
  }, [flight.id, flight.partnerName, onStepOpened]);

  const handleHotelClick = useCallback(() => {
    recordStepOpened("hotel", hotel.id);
    setAnnouncement(`Hotel opened in new tab on ${hotel.partnerName}.`);
    onStepOpened?.("hotel", hotel.id);
  }, [hotel.id, hotel.partnerName, onStepOpened]);

  const flightVariantClass = flightOpened
    ? styles.stepOpened
    : styles.stepPrimary;
  const hotelVariantClass = hotelOpened
    ? styles.stepOpened
    : flightOpened
      ? styles.stepPrimary
      : styles.stepSecondary;

  const wrapperClasses = [styles.wrapper, className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClasses} data-booking-checklist="true">
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <div className={styles.summaryRow} data-footer-total="true">
        <span className={styles.summaryLabel}>Combined total</span>
        <data value={combinedPerPersonEur} className={styles.summaryValue}>
          {combinedSummaryValue}
        </data>
      </div>

      <div className={styles.steps}>
        <a
          href={flightHref ?? flight.affiliateUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          data-booking-step="flight"
          data-step-opened={flightOpened ? "true" : "false"}
          onClick={handleFlightClick}
          className={[styles.stepLink, flightVariantClass].join(" ")}
        >
          <span className={styles.stepCopy}>
            <span className={styles.stepLabel}>
              {flightActionLabel}
              {!flightOpened ? (
                <>
                  {" "}
                  <span className="sr-only">(opens in new tab)</span>
                </>
              ) : null}
            </span>
            {flightOpened ? (
              <span className={styles.openedStatus}>Opened in new tab</span>
            ) : null}
          </span>
          {flightOpened ? <CheckIcon /> : <ExternalLinkIcon />}
        </a>

        <a
          href={hotelHref ?? hotel.affiliateUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          data-booking-step="hotel"
          data-step-opened={hotelOpened ? "true" : "false"}
          onClick={handleHotelClick}
          className={[styles.stepLink, hotelVariantClass].join(" ")}
        >
          <span className={styles.stepCopy}>
            <span className={styles.stepLabel}>
              {hotelActionLabel}
              {!hotelOpened ? (
                <>
                  {" "}
                  <span className="sr-only">(opens in new tab)</span>
                </>
              ) : null}
            </span>
            {hotelOpened ? (
              <span className={styles.openedStatus}>Opened in new tab</span>
            ) : null}
          </span>
          {hotelOpened ? <CheckIcon /> : <ExternalLinkIcon />}
        </a>
      </div>

      <p className={styles.euNote}>
        2 separate partner bookings. €0 OnCrumbs markup. Not a travel package.
      </p>
    </div>
  );
}
