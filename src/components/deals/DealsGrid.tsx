"use client";

import { type ReactNode, useId, useMemo, useState } from "react";
import { findAirportHubByIata } from "@/components/search/origin-search";
import { Badge } from "@/components/ui";
import type { GuestCount, WeekendDeal } from "@/types/deal";
import { DEFAULT_SORT, type DealSortOption } from "@/types/search";
import { DealCard } from "./DealCard";
import {
  DEAL_SORT_ITEMS,
  DEAL_SORT_LABELS,
  formatFreshnessLabel,
  formatResultCount,
  MOCK_FRESHNESS_REFERENCE_ISO,
  sortDeals,
} from "./deal-sort";
import styles from "./DealsGrid.module.css";

export interface DealsGridProps {
  deals: readonly WeekendDeal[];
  /** Origin airport IATA code used for the section heading (e.g. "MIL" -> "Weekend deals from Milan") */
  originIata?: string;
  /** Optional traveler count override forwarded to DealCard and sort calculations */
  guests?: GuestCount;
  /** ISO-8601 cache timestamp displayed in the freshness badge */
  cachedAt: string;
  /** Optional deterministic reference timestamp for freshness math (avoids SSR/CSR drift) */
  referenceNow?: Date | string;
  /** Controlled sort option */
  sort?: DealSortOption;
  /** Initial sort option when uncontrolled */
  defaultSort?: DealSortOption;
  /** Called whenever the user picks a sort option */
  onSortChange?: (sort: DealSortOption) => void;
  /** Forwarded to each DealCard (Phase 16 opens Split-Booking Drawer) */
  onSelectDeal?: (deal: WeekendDeal) => void;
  /** Optional link builder for each DealCard */
  getDealHref?: (deal: WeekendDeal) => string;
  /** Marks sort controls busy during live updates */
  isUpdating?: boolean;
  /** Optional slot for Phase 13 filter bar below header */
  toolbarSlot?: ReactNode;
  id?: string;
}

function FreshnessClockIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.freshnessIcon}
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.6V8l2.2 1.4" />
    </svg>
  );
}

export function DealsGrid({
  deals,
  originIata,
  guests,
  cachedAt,
  referenceNow = MOCK_FRESHNESS_REFERENCE_ISO,
  sort: controlledSort,
  defaultSort = DEFAULT_SORT,
  onSortChange,
  onSelectDeal,
  getDealHref,
  isUpdating = false,
  toolbarSlot,
  id = "deals",
}: DealsGridProps) {
  const headingId = useId();
  const sortLabelId = useId();
  const [uncontrolledSort, setUncontrolledSort] =
    useState<DealSortOption>(defaultSort);

  const activeSort = controlledSort ?? uncontrolledSort;

  const sortedDeals = useMemo(
    () => sortDeals(deals, activeSort, guests),
    [deals, activeSort, guests],
  );

  const originCity = originIata
    ? (findAirportHubByIata(originIata)?.city ?? originIata.toUpperCase())
    : undefined;
  const headingText = originCity
    ? `Weekend deals from ${originCity}`
    : "Weekend deals";
  const countLabel = formatResultCount(sortedDeals.length);
  const freshnessLabel = formatFreshnessLabel(cachedAt, referenceNow);
  const activeSortLabel = DEAL_SORT_LABELS[activeSort];

  function handleSortSelect(nextSort: DealSortOption) {
    if (controlledSort === undefined) {
      setUncontrolledSort(nextSort);
    }
    onSortChange?.(nextSort);
  }

  return (
    <section id={id} aria-labelledby={headingId} className={styles.section}>
      <div className={styles.header}>
        <div className={styles.summaryGroup}>
          <h2 id={headingId} className={styles.heading}>
            {headingText}
          </h2>
          <div className={styles.metaRow}>
            <p className={styles.count}>{countLabel}</p>
            <Badge
              variant="neutral"
              showIcon={false}
              className={styles.freshnessBadge}
            >
              <span className={styles.freshnessInner}>
                <FreshnessClockIcon />
                <time dateTime={cachedAt}>{freshnessLabel}</time>
              </span>
            </Badge>
          </div>
        </div>

        <div className={styles.sortBar}>
          <span id={sortLabelId} className={styles.sortLabel}>
            Sort by
          </span>
          <div
            role="group"
            aria-labelledby={sortLabelId}
            className={styles.sortList}
          >
            {DEAL_SORT_ITEMS.map((option) => {
              const isSelected = option.value === activeSort;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  aria-busy={isUpdating || undefined}
                  disabled={isUpdating}
                  onClick={() => handleSortSelect(option.value)}
                  className={styles.sortButton}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {toolbarSlot ? (
        <div className={styles.toolbarSlot}>{toolbarSlot}</div>
      ) : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {countLabel}, sorted by {activeSortLabel}.
      </p>

      {sortedDeals.length > 0 ? (
        <div className={styles.grid}>
          {sortedDeals.map((deal, index) => (
            <DealCard
              key={deal.id}
              deal={deal}
              guests={guests}
              preload={index < 3}
              headingAs="h3"
              onSelect={onSelectDeal}
              href={getDealHref ? getDealHref(deal) : undefined}
            />
          ))}
        </div>
      ) : (
        <div className={styles.emptyPanel} role="status">
          <p className={styles.emptyTitle}>
            No weekend deals match this route yet.
          </p>
          <p className={styles.emptyHint}>
            Try Milan, London, or Rome, or switch destination to Anywhere.
          </p>
        </div>
      )}
    </section>
  );
}
