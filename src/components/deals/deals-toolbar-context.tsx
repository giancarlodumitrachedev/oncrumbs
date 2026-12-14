"use client";

import { createContext, useContext } from "react";
import type { DealSortOption } from "@/types/search";
import { DEAL_SORT_ITEMS } from "./deal-sort";
import styles from "./MobileSortSelect.module.css";

export interface DealsToolbarSortContextValue {
  activeSort: DealSortOption;
  onSortChange: (nextSort: DealSortOption) => void;
  disabled: boolean;
}

const DealsToolbarSortContext =
  createContext<DealsToolbarSortContextValue | null>(null);

export const DealsToolbarSortProvider = DealsToolbarSortContext.Provider;

export function useDealsToolbarSort(): DealsToolbarSortContextValue | null {
  return useContext(DealsToolbarSortContext);
}

function SelectCaretIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.trailingIcon}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export interface MobileSortSelectProps {
  activeSort: DealSortOption;
  onSortChange: (nextSort: DealSortOption) => void;
  disabled?: boolean;
}

export function MobileSortSelect({
  activeSort,
  onSortChange,
  disabled = false,
}: MobileSortSelectProps) {
  return (
    <div className={styles.selectWrap}>
      <span className={styles.prefixLabel} aria-hidden="true">
        Sort:
      </span>
      <select
        aria-label="Sort weekend deals"
        aria-busy={disabled || undefined}
        disabled={disabled}
        value={activeSort}
        onChange={(event) =>
          onSortChange(event.target.value as DealSortOption)
        }
        className={styles.select}
      >
        {DEAL_SORT_ITEMS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <SelectCaretIcon />
    </div>
  );
}
