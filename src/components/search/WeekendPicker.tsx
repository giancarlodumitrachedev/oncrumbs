"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { WEEKEND_WINDOWS, type WeekendWindow } from "@/types/deal";
import {
  DEFAULT_WEEKEND_WINDOW,
  SEARCH_QUERY_KEYS,
  type WeekendId,
  type WeekendOption,
} from "@/types/search";
import {
  getNextBookableWeekends,
  parseWeekendIdWindow,
  WEEKEND_WINDOW_META,
} from "./weekends";
import styles from "./WeekendPicker.module.css";

export interface WeekendPickerProps {
  value?: WeekendId;
  defaultValue?: WeekendId;
  window?: WeekendWindow;
  defaultWindow?: WeekendWindow;
  onChange?: (option: WeekendOption) => void;
  referenceDate?: Date | string;
  disabled?: boolean;
  label?: string;
  id?: string;
}

function CalendarIcon() {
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
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M3 10h18" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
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
      className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function WeekendPicker({
  value,
  defaultValue,
  window: controlledWindow,
  defaultWindow = DEFAULT_WEEKEND_WINDOW,
  onChange,
  referenceDate,
  disabled = false,
  label = "Dates",
  id,
}: WeekendPickerProps) {
  const generatedId = useId();
  const triggerId = id ?? `${generatedId}-weekend-trigger`;
  const popoverId = `${generatedId}-weekend-popover`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const windowTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const shouldFocusDialogRef = useRef(false);

  const initialWindow =
    controlledWindow ??
    parseWeekendIdWindow(value ?? defaultValue) ??
    defaultWindow;

  const [internalWindow, setInternalWindow] =
    useState<WeekendWindow>(initialWindow);
  const [internalWeekendId, setInternalWeekendId] = useState<
    WeekendId | undefined
  >(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [activeOptionIndex, setActiveOptionIndex] = useState<number | null>(
    null,
  );

  const activeWindow: WeekendWindow =
    controlledWindow ??
    (value ? parseWeekendIdWindow(value) : undefined) ??
    internalWindow;

  const options = useMemo(
    () => getNextBookableWeekends(activeWindow, referenceDate, 6),
    [activeWindow, referenceDate],
  );

  const rawWeekendId = value ?? internalWeekendId;
  const selectedIndex = useMemo(() => {
    if (!rawWeekendId) return 0;
    const found = options.findIndex((option) => option.id === rawWeekendId);
    return found >= 0 ? found : 0;
  }, [options, rawWeekendId]);

  const selectedOption = options[selectedIndex] ?? options[0];
  const effectiveOptionIndex =
    activeOptionIndex !== null && activeOptionIndex < options.length
      ? activeOptionIndex
      : selectedIndex;

  useEffect(() => {
    if (!isOpen) return;

    if (shouldFocusDialogRef.current) {
      shouldFocusDialogRef.current = false;
      const activeWinIdx = WEEKEND_WINDOWS.indexOf(activeWindow);
      windowTabRefs.current[activeWinIdx >= 0 ? activeWinIdx : 0]?.focus();
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setActiveOptionIndex(null);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, activeWindow]);

  function openPopover() {
    if (disabled) return;
    shouldFocusDialogRef.current = true;
    setActiveOptionIndex(null);
    setIsOpen(true);
  }

  function closePopover(restoreTriggerFocus = false) {
    setIsOpen(false);
    setActiveOptionIndex(null);
    if (restoreTriggerFocus) {
      triggerRef.current?.focus();
    }
  }

  function handleWindowChange(nextWindow: WeekendWindow) {
    if (disabled) return;
    if (controlledWindow === undefined) {
      setInternalWindow(nextWindow);
    }
    const nextWeekends = getNextBookableWeekends(nextWindow, referenceDate, 6);
    const matched = nextWeekends[selectedIndex] ?? nextWeekends[0];
    if (value === undefined) {
      setInternalWeekendId(matched.id);
    }
    setActiveOptionIndex(null);
    onChange?.(matched);
  }

  function handleSelectWeekend(option: WeekendOption) {
    if (disabled) return;
    if (value === undefined) {
      setInternalWeekendId(option.id);
    }
    if (controlledWindow === undefined) {
      setInternalWindow(option.window);
    }
    onChange?.(option);
    closePopover(true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      closePopover(true);
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
      event.preventDefault();
      openPopover();
    }
  }

  function handleContainerBlur(event: FocusEvent<HTMLDivElement>) {
    if (!isOpen) return;
    const nextFocused = event.relatedTarget as Node | null;
    if (
      containerRef.current &&
      nextFocused &&
      containerRef.current.contains(nextFocused)
    ) {
      return;
    }
    closePopover(false);
  }

  function handleWindowTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (disabled) return;
    const total = WEEKEND_WINDOWS.length;
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (currentIndex + 1) % total;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (currentIndex - 1 + total) % total;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = total - 1;
        break;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      handleWindowChange(WEEKEND_WINDOWS[nextIndex]);
      windowTabRefs.current[nextIndex]?.focus();
    }
  }

  function handleOptionKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (disabled || options.length === 0) return;
    const total = options.length;
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = (currentIndex + 1) % total;
        break;
      case "ArrowLeft":
        nextIndex = (currentIndex - 1 + total) % total;
        break;
      case "ArrowDown":
        nextIndex = (currentIndex + 2) % total;
        break;
      case "ArrowUp":
        nextIndex = (currentIndex - 2 + total) % total;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = total - 1;
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        handleSelectWeekend(options[currentIndex]);
        return;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      setActiveOptionIndex(nextIndex);
      optionRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div
      ref={containerRef}
      data-disabled={disabled ? "true" : undefined}
      className={styles.root}
      onKeyDown={handleKeyDown}
      onBlur={handleContainerBlur}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={popoverId}
        onClick={() => (isOpen ? closePopover(false) : openPopover())}
        onKeyDown={handleTriggerKeyDown}
        className={styles.trigger}
      >
        <span className={styles.label}>
          <CalendarIcon />
          <span>{label}</span>
        </span>
        <span className={styles.valueRow}>
          <span className={styles.valueText}>{selectedOption.label}</span>
          <ChevronIcon open={isOpen} />
        </span>
      </button>

      <input
        type="hidden"
        name={SEARCH_QUERY_KEYS.weekend}
        value={selectedOption.id}
      />
      <input
        type="hidden"
        name={SEARCH_QUERY_KEYS.window}
        value={selectedOption.window}
      />

      {isOpen && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Choose weekend dates"
          className={styles.popover}
        >
          <div
            role="radiogroup"
            aria-label="Weekend window"
            className={styles.windowGroup}
          >
            {WEEKEND_WINDOWS.map((win, index) => {
              const isChecked = win === activeWindow;
              return (
                <button
                  key={win}
                  ref={(node) => {
                    windowTabRefs.current[index] = node;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isChecked}
                  tabIndex={isChecked ? 0 : -1}
                  onClick={() => handleWindowChange(win)}
                  onKeyDown={(event) => handleWindowTabKeyDown(event, index)}
                  className={
                    isChecked ? styles.windowTabActive : styles.windowTab
                  }
                >
                  {WEEKEND_WINDOW_META[win].label}
                </button>
              );
            })}
          </div>

          <div
            role="listbox"
            aria-label="Next 6 bookable weekends"
            className={styles.weekendGrid}
          >
            {options.map((option, index) => {
              const isSelected = option.id === selectedOption.id;
              return (
                <button
                  key={option.id}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={index === effectiveOptionIndex ? 0 : -1}
                  onClick={() => handleSelectWeekend(option)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={
                    isSelected
                      ? styles.weekendOptionSelected
                      : styles.weekendOption
                  }
                >
                  <span className={styles.weekendLabel}>{option.label}</span>
                  <span
                    className={
                      isSelected
                        ? styles.weekendMetaSelected
                        : styles.weekendMeta
                    }
                  >
                    {option.nights} nights
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
