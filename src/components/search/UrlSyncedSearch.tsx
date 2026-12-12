"use client";

import { useEffect, useRef, useState } from "react";
import {
  SearchBar,
  type SearchBarProps,
  type SearchBarValues,
} from "./SearchBar";
import { StickySearchSummary } from "./StickySearchSummary";
import { useSearchUrlState } from "./useSearchUrlState";

const STICKY_NAVBAR_HEIGHT_PX = 64;

export interface UrlSyncedSearchProps
  extends Omit<SearchBarProps, "values" | "onValuesChange"> {
  onSearchCommit?: (values: SearchBarValues) => void;
}

export function UrlSyncedSearch({
  referenceDate,
  onSearch,
  onSearchCommit,
  ...rest
}: UrlSyncedSearchProps) {
  const { values, updateValues, commitSearch } = useSearchUrlState({
    referenceDate,
  });

  const anchorRef = useRef<HTMLDivElement>(null);
  const [isSummaryVisible, setIsSummaryVisible] = useState(false);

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
  }

  function handleEditSearch() {
    const target = anchorRef.current;
    if (!target) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
      });
    }

    const originInput = target.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    );
    originInput?.focus();
  }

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
      </div>

      <StickySearchSummary
        visible={isSummaryVisible}
        values={values}
        onEdit={handleEditSearch}
      />
    </>
  );
}
