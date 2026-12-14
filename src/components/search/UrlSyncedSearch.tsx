"use client";

import { useEffect, useRef, useState } from "react";
import { ANYWHERE_DESTINATION } from "@/types/search";
import { findDestinationCity } from "./destination-search";
import { findAirportHubByIata } from "./origin-search";
import {
  SearchBar,
  type SearchBarProps,
  type SearchBarValues,
} from "./SearchBar";
import { StickySearchSummary } from "./StickySearchSummary";
import { useSearchUrlState } from "./useSearchUrlState";
import { formatWeekendIdLabel } from "./weekends";
import styles from "./UrlSyncedSearch.module.css";

const STICKY_NAVBAR_HEIGHT_PX = 64;

export interface UrlSyncedSearchProps
  extends Omit<SearchBarProps, "values" | "onValuesChange"> {
  onSearchCommit?: (values: SearchBarValues) => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function UrlSyncedSearch({
  referenceDate,
  onSearch,
  onSearchCommit,
  ...rest
}: UrlSyncedSearchProps) {
  const { values, wasWeekendAdjusted, updateValues, commitSearch } =
    useSearchUrlState({
      referenceDate,
    });

  const anchorRef = useRef<HTMLDivElement>(null);
  const [isSummaryVisible, setIsSummaryVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const submitCountRef = useRef(0);

  useEffect(() => {
    const target = anchorRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const scrolledPastHeader =
          !entry.isIntersecting &&
          entry.boundingClientRect.bottom <= STICKY_NAVBAR_HEIGHT_PX;
        setIsSummaryVisible(scrolledPastHeader);
      },
      {
        rootMargin: `-${STICKY_NAVBAR_HEIGHT_PX}px 0px 0px 0px`,
        threshold: 0,
      },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  function handleValuesChange(next: SearchBarValues) {
    updateValues(next, { history: "replace" });
  }

  function handleSearch(next: SearchBarValues) {
    commitSearch(next);
    onSearch?.(next);
    onSearchCommit?.(next);

    const originCity = findAirportHubByIata(next.from)?.city ?? next.from;
    const destinationName =
      next.to === ANYWHERE_DESTINATION
        ? "Anywhere"
        : (findDestinationCity(next.to)?.name ?? next.to);
    const datesLabel = formatWeekendIdLabel(next.weekend);
    const guestsLabel = next.guests === 1 ? "1 Solo" : "2 Sharing";
    submitCountRef.current += 1;
    const suffix = submitCountRef.current % 2 === 0 ? "\u00A0" : "";
    setStatusMessage(
      `Showing weekend deals from ${originCity} to ${destinationName}, ${datesLabel}, ${guestsLabel}.${suffix}`,
    );

    if (typeof document !== "undefined") {
      const dealsSection = document.getElementById("deals");
      if (dealsSection && typeof dealsSection.scrollIntoView === "function") {
        dealsSection.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      }
    }
  }

  function handleEditSearch() {
    const target = anchorRef.current;
    if (!target) return;

    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "center",
      });
    }

    const originInput = target.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    );
    if (originInput) {
      originInput.dataset.suppressOpen = "true";
      originInput.focus({ preventScroll: true });
    }
  }

  const adjustedWeekendLabel = formatWeekendIdLabel(values.weekend);

  return (
    <>
      <div ref={anchorRef}>
        <SearchBar
          {...rest}
          referenceDate={referenceDate}
          values={values}
          onValuesChange={handleValuesChange}
          onSearch={handleSearch}
        />

        {wasWeekendAdjusted && (
          <p role="status" className={styles.adjustedNotice}>
            That date is outside the next 6 bookable weekends. Showing{" "}
            <span className="tabular-nums">{adjustedWeekendLabel}</span>.
          </p>
        )}

        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {statusMessage}
        </p>
      </div>

      <StickySearchSummary
        visible={isSummaryVisible}
        values={values}
        onEdit={handleEditSearch}
      />
    </>
  );
}
