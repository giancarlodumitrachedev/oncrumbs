"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { GuestCount } from "@/types/deal";
import { DEFAULT_GUESTS, SEARCH_QUERY_KEYS } from "@/types/search";
import { calculatePerPersonHotelEur } from "./hotel-split";
import styles from "./TravelerToggle.module.css";

export interface TravelerToggleProps {
  value?: GuestCount;
  defaultValue?: GuestCount;
  onChange?: (guests: GuestCount) => void;
  roomTotalEur?: number;
  disabled?: boolean;
  name?: string;
  label?: string;
}

const TRAVELER_OPTIONS: readonly { value: GuestCount; label: string }[] = [
  { value: 1, label: "1 Solo" },
  { value: 2, label: "2 Sharing" },
];

function TravelersIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.icon}
    >
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" />
      <path d="M16.5 5.5a3 3 0 0 1 0 5.5" />
      <path d="M21.5 19.5a5 5 0 0 0-3.5-4.8" />
    </svg>
  );
}

export function TravelerToggle({
  value,
  defaultValue = DEFAULT_GUESTS,
  onChange,
  roomTotalEur,
  disabled = false,
  name = SEARCH_QUERY_KEYS.guests,
  label = "Travelers",
}: TravelerToggleProps) {
  const generatedId = useId();
  const labelId = `${generatedId}-travelers-label`;
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [internalGuests, setInternalGuests] =
    useState<GuestCount>(defaultValue);

  const activeGuests = value ?? internalGuests;

  function selectGuests(next: GuestCount) {
    if (disabled) return;
    if (value === undefined) {
      setInternalGuests(next);
    }
    onChange?.(next);
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (disabled) return;
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      const nextIndex = (currentIndex + 1) % TRAVELER_OPTIONS.length;
      const nextOption = TRAVELER_OPTIONS[nextIndex];
      selectGuests(nextOption.value);
      buttonRefs.current[nextIndex]?.focus();
    }
  }

  const perPersonHotel =
    roomTotalEur !== undefined
      ? calculatePerPersonHotelEur(roomTotalEur, activeGuests)
      : undefined;

  const splitPreviewText =
    perPersonHotel !== undefined
      ? `€${perPersonHotel} hotel/person`
      : activeGuests === 2
        ? "Room ÷2"
        : "Full room";

  return (
    <div
      data-disabled={disabled ? "true" : undefined}
      className={styles.field}
    >
      <div className={styles.headerRow}>
        <span id={labelId} className={styles.label}>
          <TravelersIcon />
          <span>{label}</span>
        </span>
        <span className={styles.splitPreview}>{splitPreviewText}</span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={styles.toggleGroup}
      >
        {TRAVELER_OPTIONS.map((option, index) => {
          const isChecked = activeGuests === option.value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                buttonRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={isChecked}
              tabIndex={isChecked ? 0 : -1}
              disabled={disabled}
              onClick={() => selectGuests(option.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={isChecked ? styles.optionActive : styles.option}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <input type="hidden" name={name} value={String(activeGuests)} />
    </div>
  );
}
