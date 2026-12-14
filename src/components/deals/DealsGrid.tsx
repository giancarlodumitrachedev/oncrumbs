"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { isHighRatingActive } from "@/components/filters/deal-filters";
import { findAirportHubByIata } from "@/components/search/origin-search";
import { EmptyState, ErrorState } from "@/components/states";
import { Badge } from "@/components/ui";
import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  type GuestCount,
  type TrapAlert,
  type WeekendDeal,
} from "@/types/deal";
import {
  DEFAULT_SORT,
  type DealSortOption,
  type SearchFilters,
} from "@/types/search";
import { DealCard } from "./DealCard";
import { DealCardSkeleton } from "./DealCardSkeleton";
import { TrapAlertBanner } from "./TrapAlertBanner";
import {
  DEAL_SORT_ITEMS,
  DEAL_SORT_LABELS,
  formatFreshnessLabel,
  formatResultCount,
  MOCK_FRESHNESS_REFERENCE_ISO,
  sortDeals,
} from "./deal-sort";
import {
  DealsToolbarSortProvider,
  MobileSortSelect,
} from "./deals-toolbar-context";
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
  /** Renders exact-geometry DealCardSkeleton cards while refreshing or loading */
  isLoading?: boolean;
  /** Error state rendered via Rocco ErrorState when deals fail to load */
  error?: string | Error | null;
  /** Retry handler wired to ErrorState's Try again CTA (falls back to onRefresh) */
  onRetry?: () => void;
  /** Number of skeleton cards to show while loading (default 6) */
  skeletonCount?: number;
  /** Optional refresh callback (accessible single-tap equivalent to pull-to-refresh) */
  onRefresh?: () => void;
  /** Active custom filter count for polite screen-reader announcements */
  activeFilterCount?: number;
  /** Active filter state used for quality-floor ledger cue and tailored empty-state recovery */
  activeFilters?: SearchFilters;
  /** Optional slot for Phase 13 filter bar below header */
  toolbarSlot?: ReactNode;
  /** Optional worst weekend hotel-trap callout inserted above deal results */
  trapAlert?: TrapAlert | null;
  /** Optional reset callback shown when active filters produce zero matching deals */
  onResetFilters?: () => void;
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

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={spinning ? styles.refreshIconSpinning : styles.refreshIcon}
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

function buildFilteredEmptyHint(activeFilters?: SearchFilters): string {
  if (!activeFilters) {
    return "Reset filters to see all available weekend deals.";
  }
  if (activeFilters.maxBudget !== undefined) {
    return `Reset filters or raise your €${activeFilters.maxBudget} cap.`;
  }
  if (
    activeFilters.maxDistanceKm !== undefined &&
    (activeFilters.extremeBudget ||
      activeFilters.maxDistanceKm !== QUALITY_FLOOR_MAX_DISTANCE_KM)
  ) {
    return `Reset filters or widen your ${activeFilters.maxDistanceKm} km radius.`;
  }
  if (isHighRatingActive(activeFilters)) {
    return "Reset filters or drop back to 7.5+ hotels.";
  }
  if (activeFilters.directOnly) {
    return "Reset filters or allow 1-stop flights.";
  }
  return "Reset filters to see all available weekend deals.";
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
  isLoading = false,
  error = null,
  onRetry,
  skeletonCount = 6,
  onRefresh,
  activeFilterCount = 0,
  activeFilters,
  toolbarSlot,
  trapAlert = null,
  onResetFilters,
  id = "deals",
}: DealsGridProps) {
  const headingId = useId();
  const sortLabelId = useId();
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [uncontrolledSort, setUncontrolledSort] =
    useState<DealSortOption>(defaultSort);

  const activeSort = controlledSort ?? uncontrolledSort;
  const isBusy = isUpdating || isLoading;
  const hasError = Boolean(error);
  const errorDescription =
    typeof error === "string" && error.trim().length > 0 ? error : undefined;
  const retryHandler = onRetry ?? onRefresh;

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
  const filterSummary =
    activeFilterCount > 0
      ? `, ${activeFilterCount} ${activeFilterCount === 1 ? "filter" : "filters"} active`
      : "";
  const floorLabel = activeFilters?.extremeBudget
    ? "Quality floor off"
    : "7.5+ central hotels";

  const handleSortSelect = useCallback(
    (nextSort: DealSortOption) => {
      if (controlledSort === undefined) {
        setUncontrolledSort(nextSort);
      }
      onSortChange?.(nextSort);
    },
    [controlledSort, onSortChange],
  );

  const toolbarSortValue = useMemo(
    () => ({
      activeSort,
      onSortChange: handleSortSelect,
      disabled: isBusy,
    }),
    [activeSort, handleSortSelect, isBusy],
  );

  function handleSortKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const count = DEAL_SORT_ITEMS.length;
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextOption = DEAL_SORT_ITEMS[nextIndex];
    if (!nextOption) return;
    handleSortSelect(nextOption.value);
    radioRefs.current[nextIndex]?.focus();
  }

  return (
    <section id={id} aria-labelledby={headingId} className={styles.section}>
      <div className={styles.controlsHeader}>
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
              {onRefresh ? (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isBusy}
                  aria-busy={isLoading || undefined}
                  aria-label="Refresh weekend deals"
                  title="Refresh weekend deals"
                  className={styles.refreshButton}
                >
                  <RefreshIcon spinning={isLoading} />
                  <span className={styles.refreshLabel}>Refresh</span>
                </button>
              ) : null}
              <span className={styles.floorNote}>{floorLabel}</span>
            </div>
          </div>

          <div className={styles.sortDesktop}>
            <span id={sortLabelId} className={styles.sortLabel}>
              Sort by
            </span>
            <div
              role="radiogroup"
              aria-labelledby={sortLabelId}
              className={styles.sortSegmented}
            >
              {DEAL_SORT_ITEMS.map((option, index) => {
                const isSelected = option.value === activeSort;
                return (
                  <button
                    key={option.value}
                    ref={(el) => {
                      radioRefs.current[index] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    aria-busy={isBusy || undefined}
                    disabled={isBusy}
                    onClick={() => handleSortSelect(option.value)}
                    onKeyDown={(event) => handleSortKeyDown(event, index)}
                    className={styles.sortTab}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {toolbarSlot ? (
          <div className={styles.toolbarSlot}>
            <DealsToolbarSortProvider value={toolbarSortValue}>
              {toolbarSlot}
            </DealsToolbarSortProvider>
          </div>
        ) : (
          <div className={styles.standaloneMobileSort}>
            <MobileSortSelect
              activeSort={activeSort}
              onSortChange={handleSortSelect}
              disabled={isBusy}
            />
          </div>
        )}
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {isLoading
          ? "Loading weekend deals..."
          : hasError
            ? ""
            : `${countLabel}${filterSummary}, sorted by ${activeSortLabel}.`}
      </p>

      {!hasError && trapAlert && sortedDeals.length > 0 ? (
        <TrapAlertBanner alert={trapAlert} guests={guests} />
      ) : null}

      {isLoading ? (
        <div className={styles.grid} aria-busy="true">
          {Array.from({ length: skeletonCount }, (_, index) => (
            <DealCardSkeleton key={index} />
          ))}
        </div>
      ) : hasError ? (
        <ErrorState
          description={errorDescription}
          onRetry={retryHandler}
          onResetFilters={onResetFilters}
        />
      ) : sortedDeals.length > 0 ? (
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
        <EmptyState
          pose={onResetFilters ? "hustling" : "pointing"}
          title={
            onResetFilters
              ? "Even Rocco can't stretch crumbs this far."
              : "No weekend deals match this route yet."
          }
          description={
            onResetFilters
              ? buildFilteredEmptyHint(activeFilters)
              : "Try Milan, London, or Rome, or switch destination to Anywhere."
          }
          onAction={onResetFilters}
          actionLabel="Reset filters"
        />
      )}
    </section>
  );
}
