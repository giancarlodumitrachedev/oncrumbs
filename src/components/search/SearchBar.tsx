"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui";
import type { GuestCount, WeekendWindow } from "@/types/deal";
import {
  ANYWHERE_DESTINATION,
  DEFAULT_GUESTS,
  DEFAULT_ORIGIN_IATA,
  DEFAULT_WEEKEND_WINDOW,
  type DestinationQuery,
  type WeekendId,
  type WeekendOption,
} from "@/types/search";
import { DestinationInput } from "./DestinationInput";
import { OriginInput } from "./OriginInput";
import { TravelerToggle } from "./TravelerToggle";
import { WeekendPicker } from "./WeekendPicker";
import { getNextBookableWeekends, parseWeekendIdWindow } from "./weekends";
import styles from "./SearchBar.module.css";

export interface SearchBarValues {
  from: string;
  to: DestinationQuery;
  weekend: WeekendId;
  window: WeekendWindow;
  guests: GuestCount;
}

export interface SearchBarProps {
  values?: SearchBarValues;
  initialValues?: Partial<SearchBarValues>;
  onValuesChange?: (values: SearchBarValues) => void;
  onSearch?: (values: SearchBarValues) => void;
  onGuestsChange?: (guests: GuestCount) => void;
  referenceDate?: Date | string;
  isSearching?: boolean;
  disabled?: boolean;
  originSlot?: ReactNode;
  destinationSlot?: ReactNode;
  datesSlot?: ReactNode;
  travelersSlot?: ReactNode;
  className?: string;
}

function SearchIcon() {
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
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function SearchBar({
  values: controlledValues,
  initialValues,
  onValuesChange,
  onSearch,
  onGuestsChange,
  referenceDate,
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

  const initialWindow: WeekendWindow =
    controlledValues?.window ??
    initialValues?.window ??
    parseWeekendIdWindow(controlledValues?.weekend ?? initialValues?.weekend) ??
    DEFAULT_WEEKEND_WINDOW;

  const defaultWeekendId: WeekendId =
    controlledValues?.weekend ??
    initialValues?.weekend ??
    getNextBookableWeekends(initialWindow, referenceDate, 1)[0].id;

  const [internalFrom, setInternalFrom] = useState(
    initialValues?.from ?? DEFAULT_ORIGIN_IATA,
  );
  const [internalTo, setInternalTo] = useState<DestinationQuery>(
    initialValues?.to ?? ANYWHERE_DESTINATION,
  );
  const [internalWindow, setInternalWindow] =
    useState<WeekendWindow>(initialWindow);
  const [internalWeekendId, setInternalWeekendId] =
    useState<WeekendId>(defaultWeekendId);
  const [internalGuests, setInternalGuests] = useState<GuestCount>(
    initialValues?.guests ?? DEFAULT_GUESTS,
  );

  const from = controlledValues?.from ?? internalFrom;
  const to = controlledValues?.to ?? internalTo;
  const weekendWindow = controlledValues?.window ?? internalWindow;
  const weekendId = controlledValues?.weekend ?? internalWeekendId;
  const guests = controlledValues?.guests ?? internalGuests;

  const isDisabled = disabled || isSearching;

  function emitChange(patch: Partial<SearchBarValues>) {
    const next: SearchBarValues = {
      from: patch.from ?? from,
      to: patch.to ?? to,
      weekend: patch.weekend ?? weekendId,
      window: patch.window ?? weekendWindow,
      guests: patch.guests ?? guests,
    };
    onValuesChange?.(next);
  }

  function handleFromChange(iata: string) {
    if (!controlledValues) setInternalFrom(iata);
    emitChange({ from: iata });
  }

  function handleToChange(destination: DestinationQuery) {
    if (!controlledValues) setInternalTo(destination);
    emitChange({ to: destination });
  }

  function handleWeekendChange(option: WeekendOption) {
    if (!controlledValues) {
      setInternalWeekendId(option.id);
      setInternalWindow(option.window);
    }
    emitChange({ weekend: option.id, window: option.window });
  }

  function handleGuestsChange(nextGuests: GuestCount) {
    if (!controlledValues) setInternalGuests(nextGuests);
    onGuestsChange?.(nextGuests);
    emitChange({ guests: nextGuests });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch?.({
      from: from.trim() || DEFAULT_ORIGIN_IATA,
      to,
      weekend: weekendId,
      window: weekendWindow,
      guests,
    });
  }

  return (
    <div className={styles.shell}>
      <form
        role="search"
        aria-label="Search weekend flight and hotel deals"
        aria-busy={isSearching || undefined}
        className={[styles.bar, className ?? ""].filter(Boolean).join(" ")}
        onSubmit={handleSubmit}
      >
        <div className={styles.fieldOrigin}>
          {originSlot ?? (
            <OriginInput
              id={fromId}
              value={from}
              onChange={handleFromChange}
              disabled={isDisabled}
            />
          )}
        </div>

        <div className={styles.fieldDestination}>
          {destinationSlot ?? (
            <DestinationInput
              id={toId}
              value={to}
              onChange={handleToChange}
              disabled={isDisabled}
            />
          )}
        </div>

        <div className={styles.fieldDates}>
          {datesSlot ?? (
            <WeekendPicker
              id={datesId}
              value={weekendId}
              window={weekendWindow}
              onChange={handleWeekendChange}
              referenceDate={referenceDate}
              disabled={isDisabled}
            />
          )}
        </div>

        <div className={styles.fieldTravelers}>
          {travelersSlot ?? (
            <TravelerToggle
              value={guests}
              onChange={handleGuestsChange}
              disabled={isDisabled}
            />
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
            <SearchIcon />
            <span>Search</span>
          </Button>
        </div>
      </form>

      <p className={styles.splitNote} aria-live="polite">
        {guests === 2
          ? "Prices split 1 hotel room between 2 travelers."
          : "Prices include the full hotel room for 1 traveler."}
      </p>
    </div>
  );
}
