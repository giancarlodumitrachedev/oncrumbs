"use client";

import { type FocusEvent, useRef, useState } from "react";
import {
  MobileSortSelect,
  useDealsToolbarSort,
} from "@/components/deals/deals-toolbar-context";
import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  type GuestCount,
  type WeekendDeal,
} from "@/types/deal";
import type { SearchFilters } from "@/types/search";
import {
  countActiveCustomFilters,
  DEFAULT_DEAL_FILTERS,
  isHighRatingActive,
  QUICK_BUDGET_EUR,
  QUICK_DISTANCE_KM,
  toggleBudgetFilter,
  toggleDirectOnlyFilter,
  toggleDistanceFilter,
  toggleExtremeBudgetFilter,
  toggleHighRating85Filter,
} from "./deal-filters";
import { FilterSheet } from "./FilterSheet";
import styles from "./FilterBar.module.css";

export interface FilterBarProps {
  filters: SearchFilters;
  /** Route-matched deals before filters, used by FilterSheet to preview live match counts */
  allRouteDeals: readonly WeekendDeal[];
  guests?: GuestCount;
  onChange?: (next: SearchFilters) => void;
  disabled?: boolean;
}

function SlidersIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.icon}
    >
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
      <circle cx="9" cy="6" r="2" fill="currentColor" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <circle cx="11" cy="18" r="2" fill="currentColor" />
    </svg>
  );
}

function CloseSmallIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.icon}
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

interface QuickChip {
  id: string;
  label: string;
  pressed: boolean;
  removable?: boolean;
  onToggle: () => void;
}

export function FilterBar({
  filters,
  allRouteDeals,
  guests,
  onChange,
  disabled = false,
}: FilterBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const toolbarSort = useDealsToolbarSort();

  const activeCustomCount = countActiveCustomFilters(filters);
  const hotel85Active = isHighRatingActive(filters);
  const hasCustomBudget = filters.maxBudget !== undefined;
  const hasCustomDistance =
    filters.maxDistanceKm !== undefined &&
    (filters.extremeBudget ||
      filters.maxDistanceKm !== QUALITY_FLOOR_MAX_DISTANCE_KM);

  function emitFilters(next: SearchFilters) {
    onChange?.(next);
  }

  function handleChipFocus(event: FocusEvent<HTMLButtonElement>) {
    const rail = railRef.current;
    if (!rail || rail.scrollWidth <= rail.clientWidth) return;
    const pad = 16;
    const railRect = rail.getBoundingClientRect();
    const chipRect = event.currentTarget.getBoundingClientRect();
    if (chipRect.right > railRect.right - pad) {
      rail.scrollLeft += Math.ceil(chipRect.right - (railRect.right - pad));
    } else if (chipRect.left < railRect.left + pad) {
      rail.scrollLeft -= Math.ceil(railRect.left + pad - chipRect.left);
    }
  }

  const budgetChip: QuickChip = hasCustomBudget
    ? {
        id: "budget",
        label: `Under €${filters.maxBudget}`,
        pressed: true,
        removable: filters.maxBudget !== QUICK_BUDGET_EUR,
        onToggle: () => emitFilters({ ...filters, maxBudget: undefined }),
      }
    : {
        id: "budget",
        label: `Under €${QUICK_BUDGET_EUR}`,
        pressed: false,
        onToggle: () =>
          emitFilters(toggleBudgetFilter(filters, QUICK_BUDGET_EUR)),
      };

  const distanceChip: QuickChip = hasCustomDistance
    ? {
        id: "distance",
        label:
          filters.maxDistanceKm === QUICK_DISTANCE_KM
            ? `City center ≤ ${QUICK_DISTANCE_KM} km`
            : `Within ${filters.maxDistanceKm} km`,
        pressed: true,
        removable: filters.maxDistanceKm !== QUICK_DISTANCE_KM,
        onToggle: () => emitFilters({ ...filters, maxDistanceKm: undefined }),
      }
    : {
        id: "distance",
        label: `City center ≤ ${QUICK_DISTANCE_KM} km`,
        pressed: false,
        onToggle: () =>
          emitFilters(toggleDistanceFilter(filters, QUICK_DISTANCE_KM)),
      };

  const chips: QuickChip[] = [
    ...(filters.extremeBudget
      ? [
          {
            id: "extreme-budget",
            label: "Extreme Budget",
            pressed: true,
            removable: true,
            onToggle: () => emitFilters(toggleExtremeBudgetFilter(filters)),
          },
        ]
      : []),
    {
      id: "direct",
      label: "Direct flights",
      pressed: filters.directOnly,
      onToggle: () => emitFilters(toggleDirectOnlyFilter(filters)),
    },
    {
      id: "hotel-85",
      label: "Hotel 8.5+",
      pressed: hotel85Active,
      onToggle: () => emitFilters(toggleHighRating85Filter(filters)),
    },
    budgetChip,
    distanceChip,
  ];

  return (
    <div className={styles.bar} role="region" aria-label="Deal filters">
      {toolbarSort ? (
        <div className={styles.mobileSortSlot}>
          <MobileSortSelect
            activeSort={toolbarSort.activeSort}
            onSortChange={toolbarSort.onSortChange}
            disabled={disabled || toolbarSort.disabled}
          />
        </div>
      ) : null}

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        onClick={() => setSheetOpen(true)}
        className={
          activeCustomCount > 0
            ? styles.sheetTriggerActive
            : styles.sheetTrigger
        }
      >
        <SlidersIcon />
        <span>Filters</span>
        {activeCustomCount > 0 && (
          <>
            <span className={styles.countPill} aria-hidden="true">
              {activeCustomCount}
            </span>
            <span className="sr-only">, {activeCustomCount} active</span>
          </>
        )}
      </button>

      {activeCustomCount > 0 && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => emitFilters(DEFAULT_DEAL_FILTERS)}
          className={styles.resetLink}
        >
          Reset
        </button>
      )}

      <div
        ref={railRef}
        role="group"
        aria-label="Quick filter chips"
        className={styles.rail}
      >
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            disabled={disabled}
            aria-pressed={chip.pressed}
            onClick={chip.onToggle}
            onFocus={handleChipFocus}
            className={styles.chip}
          >
            <span>{chip.label}</span>
            {chip.removable && <CloseSmallIcon />}
          </button>
        ))}
      </div>

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        allRouteDeals={allRouteDeals}
        guests={guests}
        onApply={emitFilters}
      />
    </div>
  );
}
