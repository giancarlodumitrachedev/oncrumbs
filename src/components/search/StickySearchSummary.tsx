"use client";

import { ANYWHERE_DESTINATION } from "@/types/search";
import { findDestinationCity } from "./destination-search";
import { findAirportHubByIata } from "./origin-search";
import type { SearchBarValues } from "./SearchBar";
import { formatWeekendIdLabel } from "./weekends";
import styles from "./StickySearchSummary.module.css";

export interface StickySearchSummaryProps {
  visible: boolean;
  values: SearchBarValues;
  onEdit: () => void;
}

function SearchIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.editIcon}
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function StickySearchSummary({
  visible,
  values,
  onEdit,
}: StickySearchSummaryProps) {
  const originCity = findAirportHubByIata(values.from)?.city ?? values.from;
  const destinationName =
    values.to === ANYWHERE_DESTINATION
      ? "Anywhere"
      : (findDestinationCity(values.to)?.name ?? values.to);
  const routeLabel = `${originCity} to ${destinationName}`;
  const datesLabel = formatWeekendIdLabel(values.weekend);
  const guestsLabel = values.guests === 1 ? "1 solo" : "2 sharing";

  return (
    <div
      data-visible={visible ? "true" : "false"}
      aria-hidden={!visible || undefined}
      className={styles.bar}
    >
      <div className={styles.inner}>
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={onEdit}
          aria-label={`Edit search: ${routeLabel}, ${datesLabel}, ${guestsLabel}`}
          className={styles.summaryButton}
        >
          <span className={styles.summaryContent}>
            <span className={styles.route}>{routeLabel}</span>
            <span className={styles.meta}>
              <span className={styles.metaItem}>{datesLabel}</span>
              <span className={styles.dot} aria-hidden="true">
                ·
              </span>
              <span className={styles.metaItem}>{guestsLabel}</span>
            </span>
          </span>

          <span className={styles.editChip} aria-hidden="true">
            <SearchIcon />
            <span>Edit</span>
          </span>
        </button>
      </div>
    </div>
  );
}
