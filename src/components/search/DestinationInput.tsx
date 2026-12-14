"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { MOCK_DESTINATIONS } from "@/data/mock-deals";
import type { CityDestination } from "@/types/deal";
import {
  ANYWHERE_DESTINATION,
  SEARCH_QUERY_KEYS,
  type DestinationQuery,
} from "@/types/search";
import {
  findDestinationCity,
  formatDestinationLabel,
  matchesAnywhereQuery,
  searchDestinationCities,
} from "./destination-search";
import styles from "./DestinationInput.module.css";

export interface DestinationInputHandle {
  resolveForSubmit: () => { ok: boolean; destination: DestinationQuery };
}

export interface DestinationInputProps {
  value?: DestinationQuery;
  defaultValue?: DestinationQuery;
  onChange?: (destination: DestinationQuery, city?: CityDestination) => void;
  cities?: readonly CityDestination[];
  originIata?: string;
  disabled?: boolean;
  name?: string;
  label?: string;
  placeholder?: string;
  id?: string;
  actionRef?: RefObject<DestinationInputHandle | null>;
}

type DestinationOptionItem =
  | { kind: "anywhere"; key: string }
  | { kind: "city"; key: string; city: CityDestination };

function DestinationIcon() {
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
      <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  );
}

function CheckIcon() {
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
      className={styles.checkIcon}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function DestinationInput({
  value,
  defaultValue = ANYWHERE_DESTINATION,
  onChange,
  cities = MOCK_DESTINATIONS,
  originIata,
  disabled = false,
  name = SEARCH_QUERY_KEYS.to,
  label = "Where",
  placeholder = "Anywhere in Europe",
  id,
  actionRef,
}: DestinationInputProps) {
  const generatedId = useId();
  const inputId = id ?? `${generatedId}-destination-input`;
  const listboxId = `${generatedId}-destination-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);

  const [internalValue, setInternalValue] =
    useState<DestinationQuery>(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftQuery, setDraftQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const availableCities = useMemo(() => {
    const normalizedOrigin = originIata?.trim().toUpperCase();
    if (!normalizedOrigin) return cities;
    return cities.filter((city) => city.iata.toUpperCase() !== normalizedOrigin);
  }, [cities, originIata]);

  const rawDestination = value ?? internalValue;
  const resolvedCity = useMemo(
    () => findDestinationCity(rawDestination, availableCities),
    [rawDestination, availableCities],
  );
  const canonicalValue: DestinationQuery = resolvedCity
    ? resolvedCity.slug
    : ANYWHERE_DESTINATION;

  const displayValue = isEditing
    ? draftQuery
    : formatDestinationLabel(canonicalValue, availableCities);

  const options = useMemo<DestinationOptionItem[]>(() => {
    const items: DestinationOptionItem[] = [];
    const showAnywhere = !isEditing || matchesAnywhereQuery(draftQuery);
    if (showAnywhere) {
      items.push({ kind: "anywhere", key: ANYWHERE_DESTINATION });
    }
    const matchedCities = isEditing
      ? searchDestinationCities(draftQuery, availableCities)
      : [...availableCities];
    for (const city of matchedCities) {
      items.push({ kind: "city", key: city.slug, city });
    }
    return items;
  }, [isEditing, draftQuery, availableCities]);

  const boundedActiveIndex =
    options.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), options.length - 1);

  const activeOptionId =
    isOpen && boundedActiveIndex >= 0
      ? `${listboxId}-option-${options[boundedActiveIndex].key}`
      : undefined;

  const commitSelection = useCallback(
    (option: DestinationOptionItem) => {
      const nextValue: DestinationQuery =
        option.kind === "anywhere" ? ANYWHERE_DESTINATION : option.city.slug;
      if (value === undefined) {
        setInternalValue(nextValue);
      }
      onChange?.(nextValue, option.kind === "city" ? option.city : undefined);
      setIsOpen(false);
      setIsEditing(false);
      setDraftQuery("");
    },
    [value, onChange],
  );

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        const isSubmitTarget =
          target instanceof Element &&
          Boolean(target.closest('button[type="submit"]'));
        if (isSubmitTarget && isEditing && draftQuery.trim().length > 0) {
          return;
        }
        if (isEditing && draftQuery.trim().length > 0 && options.length === 1) {
          commitSelection(options[0]);
          return;
        }
        setIsOpen(false);
        setIsEditing(false);
        setDraftQuery("");
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, isEditing, draftQuery, options, commitSelection]);

  useImperativeHandle(actionRef, () => ({
    resolveForSubmit() {
      if (!isEditing || !draftQuery.trim()) {
        setIsOpen(false);
        setIsEditing(false);
        setDraftQuery("");
        return { ok: true, destination: canonicalValue };
      }

      if (options.length > 0) {
        const chosen =
          options[boundedActiveIndex >= 0 ? boundedActiveIndex : 0] ??
          options[0];
        commitSelection(chosen);
        return {
          ok: true,
          destination:
            chosen.kind === "anywhere"
              ? ANYWHERE_DESTINATION
              : chosen.city.slug,
        };
      }

      setIsOpen(true);
      inputRef.current?.focus();
      return { ok: false, destination: canonicalValue };
    },
  }));

  useEffect(() => {
    if (!isOpen || boundedActiveIndex < 0) return;
    const activeEl = optionRefs.current[boundedActiveIndex];
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, boundedActiveIndex]);

  function openDropdown() {
    if (disabled) return;
    const selectedIdx =
      canonicalValue === ANYWHERE_DESTINATION
        ? 0
        : availableCities.findIndex((city) => city.slug === canonicalValue) + 1;
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setIsOpen(true);
  }

  function closeAndRestore() {
    setIsOpen(false);
    setIsEditing(false);
    setDraftQuery("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
          return;
        }
        if (options.length > 0) {
          setActiveIndex((current) => (current + 1) % options.length);
        }
        return;
      }
      case "ArrowUp": {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
          return;
        }
        if (options.length > 0) {
          setActiveIndex(
            (current) => (current - 1 + options.length) % options.length,
          );
        }
        return;
      }
      case "Home": {
        if (isOpen && options.length > 0) {
          event.preventDefault();
          setActiveIndex(0);
        }
        return;
      }
      case "End": {
        if (isOpen && options.length > 0) {
          event.preventDefault();
          setActiveIndex(options.length - 1);
        }
        return;
      }
      case "Enter": {
        if (isOpen && boundedActiveIndex >= 0 && options[boundedActiveIndex]) {
          event.preventDefault();
          commitSelection(options[boundedActiveIndex]);
        }
        return;
      }
      case "Escape": {
        if (isOpen || isEditing) {
          event.preventDefault();
          closeAndRestore();
        }
        return;
      }
      case "Tab": {
        if (isOpen) {
          if (isEditing && draftQuery.trim() && options.length === 1) {
            commitSelection(options[0]);
          } else {
            closeAndRestore();
          }
        }
        return;
      }
    }
  }

  function clearInputSelection() {
    const input = inputRef.current;
    if (!input) return;
    try {
      const end = input.value.length;
      input.setSelectionRange(end, end);
    } catch {
      // Ignore selection range errors on unsupported inputs
    }
  }

  function handleContainerBlur(event: FocusEvent<HTMLDivElement>) {
    const nextFocused = event.relatedTarget as Node | null;
    if (
      containerRef.current &&
      nextFocused &&
      containerRef.current.contains(nextFocused)
    ) {
      return;
    }

    clearInputSelection();

    const isSubmitTarget =
      nextFocused instanceof Element &&
      Boolean(nextFocused.closest('button[type="submit"]'));
    if (isSubmitTarget && isEditing && draftQuery.trim().length > 0) {
      return;
    }

    if (isOpen || isEditing) {
      if (isEditing && draftQuery.trim().length > 0 && options.length === 1) {
        commitSelection(options[0]);
      } else {
        closeAndRestore();
      }
    }
  }

  return (
    <div
      ref={containerRef}
      data-disabled={disabled ? "true" : undefined}
      className={styles.root}
      onBlur={handleContainerBlur}
    >
      <div className={styles.field}>
        <label htmlFor={inputId} className={styles.label}>
          <DestinationIcon />
          <span>{label}</span>
        </label>

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={placeholder}
          value={displayValue}
          onFocus={(event) => {
            openDropdown();
            event.currentTarget.select();
          }}
          onClick={(event) => {
            if (!isOpen) {
              openDropdown();
            }
            if (!isEditing) {
              event.currentTarget.select();
            }
          }}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setIsEditing(true);
            setDraftQuery(nextQuery);
            setActiveIndex(0);
            if (!isOpen) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          className={styles.input}
        />

        <input type="hidden" name={name} value={canonicalValue} />
      </div>

      {isOpen && (
        <div className={styles.dropdown}>
          {options.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="European destinations"
              className={styles.listbox}
            >
              {options.map((option, index) => {
                const isSelected =
                  option.kind === "anywhere"
                    ? canonicalValue === ANYWHERE_DESTINATION
                    : canonicalValue === option.city.slug;
                const isActive = index === boundedActiveIndex;

                const title =
                  option.kind === "anywhere" ? "Anywhere" : option.city.name;
                const subtitle =
                  option.kind === "anywhere"
                    ? "50+ European cities"
                    : option.city.country;
                const code =
                  option.kind === "anywhere" ? "ALL" : option.city.iata;

                return (
                  <li
                    key={option.key}
                    ref={(node) => {
                      optionRefs.current[index] = node;
                    }}
                    id={`${listboxId}-option-${option.key}`}
                    role="option"
                    aria-selected={isSelected}
                    data-active={isActive ? "true" : undefined}
                    className={styles.option}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => {
                      event.preventDefault();
                    }}
                    onClick={() => commitSelection(option)}
                  >
                    <span className={styles.optionMeta}>
                      <span className={styles.cityRow}>
                        <span className={styles.city}>{title}</span>
                        {isSelected && <CheckIcon />}
                      </span>
                      <span
                        className={
                          option.kind === "anywhere"
                            ? `${styles.country} tabular-nums`
                            : styles.country
                        }
                      >
                        {subtitle}
                      </span>
                    </span>

                    <span
                      className={
                        isSelected ? styles.codeBadgeSelected : styles.codeBadge
                      }
                    >
                      {code}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div id={listboxId} role="status" className={styles.empty}>
              <p className={styles.emptyText}>
                No matching city. Pick Anywhere to search all routes.
              </p>
              <button
                type="button"
                className={styles.emptyAction}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() =>
                  commitSelection({
                    kind: "anywhere",
                    key: ANYWHERE_DESTINATION,
                  })
                }
              >
                Search Anywhere in Europe
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
