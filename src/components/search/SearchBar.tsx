"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui";
import {
  WEEKEND_WINDOWS,
  type GuestCount,
  type WeekendWindow,
} from "@/types/deal";
import { DEFAULT_GUESTS, DEFAULT_WEEKEND_WINDOW } from "@/types/search";
import styles from "./SearchBar.module.css";

export interface SearchBarValues {
  from: string;
  to: string;
  window: WeekendWindow;
  guests: GuestCount;
}

export interface SearchBarProps {
  initialValues?: Partial<SearchBarValues>;
  onSearch?: (values: SearchBarValues) => void;
  isSearching?: boolean;
  disabled?: boolean;
  originSlot?: ReactNode;
  destinationSlot?: ReactNode;
  datesSlot?: ReactNode;
  travelersSlot?: ReactNode;
  className?: string;
}

const DEFAULT_VALUES: SearchBarValues = {
  from: "Milan (MIL)",
  to: "Anywhere",
  window: DEFAULT_WEEKEND_WINDOW,
  guests: DEFAULT_GUESTS,
};

const WINDOW_LABELS: Record<WeekendWindow, string> = {
  "fri-sun": "Fri to Sun",
  "sat-mon": "Sat to Mon",
  "fri-mon": "Fri to Mon",
};

const GUEST_OPTIONS: readonly { value: GuestCount; label: string }[] = [
  { value: 2, label: "2 sharing" },
  { value: 1, label: "1 solo" },
];

function FieldIcon({
  name,
}: {
  name: "origin" | "destination" | "dates" | "travelers" | "search" | "chevron";
}) {
  const shared = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: name === "chevron" ? styles.chevronIcon : styles.icon,
  };

  switch (name) {
    case "origin":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3" />
          <path d="M12 19v3" />
          <path d="M2 12h3" />
          <path d="M19 12h3" />
        </svg>
      );
    case "destination":
      return (
        <svg {...shared}>
          <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
      );
    case "dates":
      return (
        <svg {...shared}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4" />
          <path d="M8 3v4" />
          <path d="M3 10h18" />
        </svg>
      );
    case "travelers":
      return (
        <svg {...shared}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" />
          <path d="M16.5 5.5a3 3 0 0 1 0 5.5" />
          <path d="M21.5 19.5a5 5 0 0 0-3.5-4.8" />
        </svg>
      );
    case "search":
      return (
        <svg {...shared}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...shared}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
  }
}

export function SearchBar({
  initialValues,
  onSearch,
  isSearching = false,
  disabled = false,
  originSlot,
  destinationSlot,
  datesSlot,
  travelersSlot,
  className,
}: SearchBarProps) {
  const idPrefix = useId();
  const fromId = `${idPrefix}-from`;
  const toId = `${idPrefix}-to`;
  const datesId = `${idPrefix}-dates`;
  const travelersId = `${idPrefix}-travelers`;

  const [from, setFrom] = useState(initialValues?.from ?? DEFAULT_VALUES.from);
  const [to, setTo] = useState(initialValues?.to ?? DEFAULT_VALUES.to);
  const [weekendWindow, setWeekendWindow] = useState<WeekendWindow>(
    initialValues?.window ?? DEFAULT_VALUES.window,
  );
  const [guests, setGuests] = useState<GuestCount>(
    initialValues?.guests ?? DEFAULT_VALUES.guests,
  );

  const isDisabled = disabled || isSearching;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch?.({
      from: from.trim() || DEFAULT_VALUES.from,
      to: to.trim() || DEFAULT_VALUES.to,
      window: weekendWindow,
      guests,
    });
  }

  return (
    <form
      role="search"
      aria-label="Search weekend flight and hotel deals"
      aria-busy={isSearching || undefined}
      className={[styles.bar, className ?? ""].filter(Boolean).join(" ")}
      onSubmit={handleSubmit}
    >
      <div className={styles.fieldOrigin}>
        {originSlot ?? (
          <div className={styles.field}>
            <label htmlFor={fromId} className={styles.fieldLabel}>
              <FieldIcon name="origin" />
              <span>From</span>
            </label>
            <input
              id={fromId}
              name="from"
              type="text"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              placeholder="City or airport"
              autoComplete="off"
              disabled={isDisabled}
              className={styles.input}
            />
          </div>
        )}
      </div>

      <div className={styles.fieldDestination}>
        {destinationSlot ?? (
          <div className={styles.field}>
            <label htmlFor={toId} className={styles.fieldLabel}>
              <FieldIcon name="destination" />
              <span>Where</span>
            </label>
            <input
              id={toId}
              name="to"
              type="text"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              placeholder="Anywhere in Europe"
              autoComplete="off"
              disabled={isDisabled}
              className={styles.input}
            />
          </div>
        )}
      </div>

      <div className={styles.fieldDates}>
        {datesSlot ?? (
          <div className={styles.field}>
            <label htmlFor={datesId} className={styles.fieldLabel}>
              <FieldIcon name="dates" />
              <span>Dates</span>
            </label>
            <div className={styles.selectWrap}>
              <select
                id={datesId}
                name="window"
                value={weekendWindow}
                onChange={(event) =>
                  setWeekendWindow(event.target.value as WeekendWindow)
                }
                disabled={isDisabled}
                className={styles.select}
              >
                {WEEKEND_WINDOWS.map((win) => (
                  <option key={win} value={win}>
                    {WINDOW_LABELS[win]}
                  </option>
                ))}
              </select>
              <FieldIcon name="chevron" />
            </div>
          </div>
        )}
      </div>

      <div className={styles.fieldTravelers}>
        {travelersSlot ?? (
          <div className={styles.field}>
            <label htmlFor={travelersId} className={styles.fieldLabel}>
              <FieldIcon name="travelers" />
              <span>Travelers</span>
            </label>
            <div className={styles.selectWrap}>
              <select
                id={travelersId}
                name="guests"
                value={guests}
                onChange={(event) =>
                  setGuests(Number(event.target.value) === 1 ? 1 : 2)
                }
                disabled={isDisabled}
                className={styles.select}
              >
                {GUEST_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldIcon name="chevron" />
            </div>
          </div>
        )}
      </div>

      <div className={styles.submitCell}>
        <Button
          type="submit"
          variant="primary-lime"
          size="lg"
          fullWidth
          loading={isSearching}
          disabled={disabled}
          className={styles.submitButton}
        >
          <FieldIcon name="search" />
          <span>Search</span>
        </Button>
      </div>
    </form>
  );
}
