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
import { MOCK_AIRPORT_HUBS } from "@/data/mock-deals";
import type { AirportHub } from "@/types/deal";
import { DEFAULT_ORIGIN_IATA, SEARCH_QUERY_KEYS } from "@/types/search";
import {
  findAirportHubByIata,
  formatOriginLabel,
  getDefaultOriginHub,
  searchAirportHubs,
} from "./origin-search";
import styles from "./OriginInput.module.css";

export interface OriginInputHandle {
  resolveForSubmit: () => { ok: boolean; iata: string };
}

export interface OriginInputProps {
  value?: string;
  defaultValue?: string;
  onChange?: (iata: string, hub: AirportHub) => void;
  hubs?: readonly AirportHub[];
  disabled?: boolean;
  name?: string;
  label?: string;
  placeholder?: string;
  id?: string;
  actionRef?: RefObject<OriginInputHandle | null>;
}

function OriginIcon() {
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
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3" />
      <path d="M12 19v3" />
      <path d="M2 12h3" />
      <path d="M19 12h3" />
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

export function OriginInput({
  value,
  defaultValue = DEFAULT_ORIGIN_IATA,
  onChange,
  hubs = MOCK_AIRPORT_HUBS,
  disabled = false,
  name = SEARCH_QUERY_KEYS.from,
  label = "From",
  placeholder = "City or airport",
  id,
  actionRef,
}: OriginInputProps) {
  const generatedId = useId();
  const inputId = id ?? `${generatedId}-origin-input`;
  const listboxId = `${generatedId}-origin-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);

  const [internalIata, setInternalIata] = useState<string>(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftQuery, setDraftQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const activeIata = value ?? internalIata;
  const selectedHub = useMemo(
    () => findAirportHubByIata(activeIata, hubs) ?? getDefaultOriginHub(hubs),
    [activeIata, hubs],
  );

  const displayValue = isEditing ? draftQuery : formatOriginLabel(selectedHub);

  const matches = useMemo(
    () => (isEditing ? searchAirportHubs(draftQuery, hubs) : [...hubs]),
    [isEditing, draftQuery, hubs],
  );

  const boundedActiveIndex =
    matches.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), matches.length - 1);

  const activeOptionId =
    isOpen && boundedActiveIndex >= 0
      ? `${listboxId}-option-${matches[boundedActiveIndex].iata}`
      : undefined;

  const selectHub = useCallback(
    (hub: AirportHub) => {
      if (value === undefined) {
        setInternalIata(hub.iata);
      }
      onChange?.(hub.iata, hub);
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
        if (isEditing && draftQuery.trim().length > 0 && matches.length === 1) {
          selectHub(matches[0]);
          return;
        }
        setIsOpen(false);
        setIsEditing(false);
        setDraftQuery("");
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, isEditing, draftQuery, matches, selectHub]);

  useImperativeHandle(actionRef, () => ({
    resolveForSubmit() {
      if (!isEditing || !draftQuery.trim()) {
        setIsOpen(false);
        setIsEditing(false);
        setDraftQuery("");
        return { ok: true, iata: selectedHub.iata };
      }

      if (matches.length > 0) {
        const chosen =
          matches[boundedActiveIndex >= 0 ? boundedActiveIndex : 0] ??
          matches[0];
        selectHub(chosen);
        return { ok: true, iata: chosen.iata };
      }

      setIsOpen(true);
      inputRef.current?.focus();
      return { ok: false, iata: selectedHub.iata };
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
    const selectedIdx = hubs.findIndex((hub) => hub.iata === selectedHub.iata);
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
        if (matches.length > 0) {
          setActiveIndex((current) => (current + 1) % matches.length);
        }
        return;
      }
      case "ArrowUp": {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
          return;
        }
        if (matches.length > 0) {
          setActiveIndex(
            (current) => (current - 1 + matches.length) % matches.length,
          );
        }
        return;
      }
      case "Home": {
        if (isOpen && matches.length > 0) {
          event.preventDefault();
          setActiveIndex(0);
        }
        return;
      }
      case "End": {
        if (isOpen && matches.length > 0) {
          event.preventDefault();
          setActiveIndex(matches.length - 1);
        }
        return;
      }
      case "Enter": {
        if (isOpen && boundedActiveIndex >= 0 && matches[boundedActiveIndex]) {
          event.preventDefault();
          selectHub(matches[boundedActiveIndex]);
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
          if (isEditing && draftQuery.trim() && matches.length === 1) {
            selectHub(matches[0]);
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
      if (isEditing && draftQuery.trim().length > 0 && matches.length === 1) {
        selectHub(matches[0]);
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
          <OriginIcon />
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
            if (event.currentTarget.dataset.suppressOpen === "true") {
              delete event.currentTarget.dataset.suppressOpen;
              return;
            }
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

        <input type="hidden" name={name} value={selectedHub.iata} />
      </div>

      {isOpen && (
        <div className={styles.dropdown}>
          {matches.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="European departure hubs"
              className={styles.listbox}
            >
              {matches.map((hub, index) => {
                const isSelected = hub.iata === selectedHub.iata;
                const isActive = index === boundedActiveIndex;

                return (
                  <li
                    key={hub.iata}
                    ref={(node) => {
                      optionRefs.current[index] = node;
                    }}
                    id={`${listboxId}-option-${hub.iata}`}
                    role="option"
                    aria-selected={isSelected}
                    data-active={isActive ? "true" : undefined}
                    className={styles.option}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => {
                      event.preventDefault();
                    }}
                    onClick={() => selectHub(hub)}
                  >
                    <span className={styles.optionMeta}>
                      <span className={styles.cityRow}>
                        <span className={styles.city}>{hub.city}</span>
                        {isSelected && <CheckIcon />}
                      </span>
                      <span className={styles.country}>{hub.country}</span>
                    </span>

                    <span
                      className={
                        isSelected ? styles.iataBadgeSelected : styles.iataBadge
                      }
                    >
                      {hub.iata}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div id={listboxId} role="status" className={styles.empty}>
              No matching European hub. Try a city or 3-letter code.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
