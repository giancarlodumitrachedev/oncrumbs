"use client";

import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import { formatResultCount } from "@/components/deals/deal-sort";
import { Button, Sheet } from "@/components/ui";
import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  type GuestCount,
  type WeekendDeal,
} from "@/types/deal";
import type { SearchFilters } from "@/types/search";
import {
  applyDealFilters,
  BUDGET_PRESET_VALUES,
  countActiveCustomFilters,
  DEFAULT_DEAL_FILTERS,
  DISTANCE_PRESET_VALUES,
  formatShowDealsLabel,
  HIGH_RATING_THRESHOLD,
  isDefaultQualityFloorActive,
  isHighRatingActive,
} from "./deal-filters";
import styles from "./FilterSheet.module.css";

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  filters: SearchFilters;
  allRouteDeals: readonly WeekendDeal[];
  guests?: GuestCount;
  onApply: (next: SearchFilters) => void;
}

function normalizeDefaultDistance(
  maxDistanceKm: number | undefined,
): number | undefined {
  return maxDistanceKm === QUALITY_FLOOR_MAX_DISTANCE_KM
    ? undefined
    : maxDistanceKm;
}

function moveRadioSelection(
  event: KeyboardEvent<HTMLButtonElement>,
  index: number,
  count: number,
  refs: Array<HTMLButtonElement | null>,
  onSelectIndex: (nextIndex: number) => void,
) {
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
  onSelectIndex(nextIndex);
  refs[nextIndex]?.focus();
}

export function FilterSheet({
  open,
  onClose,
  filters,
  allRouteDeals,
  guests,
  onApply,
}: FilterSheetProps) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [draft, setDraft] = useState<SearchFilters>(filters);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setDraft(filters);
    }
  }

  const flightsHeadingId = useId();
  const directLabelId = useId();
  const directDescId = useId();
  const ratingHeadingId = useId();
  const budgetHeadingId = useId();
  const distanceHeadingId = useId();
  const extremeLabelId = useId();
  const extremeDescId = useId();

  const ratingRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const budgetRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const distanceRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const matchingCount = useMemo(
    () => (open ? applyDealFilters(allRouteDeals, draft, guests).length : 0),
    [open, allRouteDeals, draft, guests],
  );

  const customCount = countActiveCustomFilters(draft);

  function handleApply() {
    if (matchingCount === 0) return;
    onApply(draft);
    onClose();
  }

  function handleReset() {
    setDraft(DEFAULT_DEAL_FILTERS);
  }

  const ratingOptions = draft.extremeBudget
    ? ([
        {
          id: "7.5",
          label: "7.5+ Default",
          selected: isDefaultQualityFloorActive(draft),
          select: () =>
            setDraft((prev) => ({
              ...prev,
              extremeBudget: false,
              minRating: QUALITY_FLOOR_MIN_RATING,
              maxDistanceKm: normalizeDefaultDistance(prev.maxDistanceKm),
            })),
        },
        {
          id: "8.5",
          label: "8.5+ Top rated",
          selected: isHighRatingActive(draft),
          select: () =>
            setDraft((prev) => ({
              ...prev,
              extremeBudget: false,
              minRating: HIGH_RATING_THRESHOLD,
              maxDistanceKm: normalizeDefaultDistance(prev.maxDistanceKm),
            })),
        },
        {
          id: "any",
          label: "Any rating",
          selected: draft.extremeBudget,
          select: () =>
            setDraft((prev) => ({
              ...prev,
              extremeBudget: true,
              minRating: 0,
            })),
        },
      ] as const)
    : ([
        {
          id: "7.5",
          label: "7.5+ Default",
          selected: isDefaultQualityFloorActive(draft),
          select: () =>
            setDraft((prev) => ({
              ...prev,
              extremeBudget: false,
              minRating: QUALITY_FLOOR_MIN_RATING,
              maxDistanceKm: normalizeDefaultDistance(prev.maxDistanceKm),
            })),
        },
        {
          id: "8.5",
          label: "8.5+ Top rated",
          selected: isHighRatingActive(draft),
          select: () =>
            setDraft((prev) => ({
              ...prev,
              extremeBudget: false,
              minRating: HIGH_RATING_THRESHOLD,
              maxDistanceKm: normalizeDefaultDistance(prev.maxDistanceKm),
            })),
        },
      ] as const);

  const budgetOptions = [
    {
      id: "any",
      label: "Any budget",
      selected: draft.maxBudget === undefined,
      select: () => setDraft((prev) => ({ ...prev, maxBudget: undefined })),
    },
    ...BUDGET_PRESET_VALUES.map((amount) => ({
      id: String(amount),
      label: `Under €${amount}`,
      selected: draft.maxBudget === amount,
      select: () => setDraft((prev) => ({ ...prev, maxBudget: amount })),
    })),
  ];

  const distanceOptions = [
    ...DISTANCE_PRESET_VALUES.map((km) => {
      const isDefault5 =
        km === QUALITY_FLOOR_MAX_DISTANCE_KM &&
        !draft.extremeBudget &&
        draft.maxDistanceKm === undefined;
      return {
        id: String(km),
        label: `Within ${km} km`,
        selected: draft.maxDistanceKm === km || isDefault5,
        select: () =>
          setDraft((prev) => ({
            ...prev,
            maxDistanceKm:
              km === QUALITY_FLOOR_MAX_DISTANCE_KM && !prev.extremeBudget
                ? undefined
                : km,
          })),
      };
    }),
    ...(draft.extremeBudget
      ? [
          {
            id: "any",
            label: "Any distance",
            selected: draft.maxDistanceKm === undefined,
            select: () =>
              setDraft((prev) => ({ ...prev, maxDistanceKm: undefined })),
          },
        ]
      : []),
  ];

  const footer = (
    <div className={styles.actions}>
      <Button
        variant="ghost"
        size="md"
        disabled={customCount === 0}
        onClick={handleReset}
        className={styles.resetButton}
      >
        Reset
      </Button>
      <Button
        variant="primary-plum"
        size="md"
        disabled={matchingCount === 0}
        onClick={handleApply}
        className={styles.applyButton}
      >
        <span className="tabular-nums">
          {formatShowDealsLabel(matchingCount)}
        </span>
      </Button>
    </div>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="bottom"
      title="Filter weekend deals"
      description="Default hides hotels under 7.5/10 or over 5 km from center."
      closeLabel="Close filters"
      footer={footer}
    >
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {open ? `${formatResultCount(matchingCount)} match current filters.` : ""}
      </p>

      <div className={styles.stack}>
        <section className={styles.group} aria-labelledby={flightsHeadingId}>
          <h3 id={flightsHeadingId} className={styles.groupHeading}>
            Flights
          </h3>
          <div className={styles.switchRow}>
            <div className={styles.switchCopy}>
              <span id={directLabelId} className={styles.switchTitle}>
                Direct flights only
              </span>
              <span id={directDescId} className={styles.switchHint}>
                Skip layovers and show nonstop routes.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.directOnly}
              aria-labelledby={directLabelId}
              aria-describedby={directDescId}
              onClick={() =>
                setDraft((prev) => ({ ...prev, directOnly: !prev.directOnly }))
              }
              className={styles.switchButton}
            >
              <span
                className={
                  draft.directOnly ? styles.switchTrackOn : styles.switchTrack
                }
                aria-hidden="true"
              >
                <span className={styles.switchThumb} />
              </span>
            </button>
          </div>
        </section>

        <section className={styles.group} aria-labelledby={ratingHeadingId}>
          <h3 id={ratingHeadingId} className={styles.groupHeading}>
            Hotel rating
          </h3>
          <div
            role="radiogroup"
            aria-labelledby={ratingHeadingId}
            className={
              ratingOptions.length === 3
                ? styles.optionGridThree
                : styles.optionGrid
            }
          >
            {ratingOptions.map((option, index) => (
              <button
                key={option.id}
                ref={(el) => {
                  ratingRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={option.selected}
                tabIndex={option.selected ? 0 : -1}
                onClick={option.select}
                onKeyDown={(event) =>
                  moveRadioSelection(
                    event,
                    index,
                    ratingOptions.length,
                    ratingRefs.current,
                    (nextIdx) => ratingOptions[nextIdx]?.select(),
                  )
                }
                className={styles.optionButton}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className={styles.group} aria-labelledby={budgetHeadingId}>
          <h3 id={budgetHeadingId} className={styles.groupHeading}>
            Total budget per person
          </h3>
          <div
            role="radiogroup"
            aria-labelledby={budgetHeadingId}
            className={styles.optionGrid}
          >
            {budgetOptions.map((option, index) => (
              <button
                key={option.id}
                ref={(el) => {
                  budgetRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={option.selected}
                tabIndex={option.selected ? 0 : -1}
                onClick={option.select}
                onKeyDown={(event) =>
                  moveRadioSelection(
                    event,
                    index,
                    budgetOptions.length,
                    budgetRefs.current,
                    (nextIdx) => budgetOptions[nextIdx]?.select(),
                  )
                }
                className={styles.optionButton}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className={styles.group} aria-labelledby={distanceHeadingId}>
          <h3 id={distanceHeadingId} className={styles.groupHeading}>
            Distance from center
          </h3>
          <div
            role="radiogroup"
            aria-labelledby={distanceHeadingId}
            className={
              draft.extremeBudget ? styles.optionGrid : styles.optionGridThree
            }
          >
            {distanceOptions.map((option, index) => (
              <button
                key={option.id}
                ref={(el) => {
                  distanceRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={option.selected}
                tabIndex={option.selected ? 0 : -1}
                onClick={option.select}
                onKeyDown={(event) =>
                  moveRadioSelection(
                    event,
                    index,
                    distanceOptions.length,
                    distanceRefs.current,
                    (nextIdx) => distanceOptions[nextIdx]?.select(),
                  )
                }
                className={styles.optionButton}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className={styles.extremeCard} aria-labelledby={extremeLabelId}>
          <div className={styles.switchRow}>
            <div className={styles.switchCopy}>
              <span id={extremeLabelId} className={styles.switchTitle}>
                Extreme Budget
              </span>
              <span id={extremeDescId} className={styles.switchHint}>
                Lift the 7.5/10 rating and 5 km distance floor to show any
                rating and outer-ring stays.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.extremeBudget}
              aria-labelledby={extremeLabelId}
              aria-describedby={extremeDescId}
              onClick={() =>
                setDraft((prev) =>
                  prev.extremeBudget
                    ? {
                        ...prev,
                        extremeBudget: false,
                        minRating: QUALITY_FLOOR_MIN_RATING,
                        maxDistanceKm: normalizeDefaultDistance(
                          prev.maxDistanceKm,
                        ),
                      }
                    : {
                        ...prev,
                        extremeBudget: true,
                        minRating: 0,
                      },
                )
              }
              className={styles.switchButton}
            >
              <span
                className={
                  draft.extremeBudget ? styles.switchTrackOn : styles.switchTrack
                }
                aria-hidden="true"
              >
                <span className={styles.switchThumb} />
              </span>
            </button>
          </div>
        </section>
      </div>
    </Sheet>
  );
}
