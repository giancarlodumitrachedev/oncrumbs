import {
  WEEKEND_WINDOW_NIGHTS,
  type WeekendWindow,
} from "@/types/deal";
import type { WeekendId, WeekendOption } from "@/types/search";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const WEEKEND_WINDOW_META: Record<
  WeekendWindow,
  { label: string; shortLabel: string; nights: 2 | 3 }
> = {
  "fri-sun": { label: "Fri to Sun", shortLabel: "Fri to Sun", nights: 2 },
  "sat-mon": { label: "Sat to Mon", shortLabel: "Sat to Mon", nights: 2 },
  "fri-mon": { label: "Fri to Mon", shortLabel: "Fri to Mon", nights: 3 },
};

function toIsoUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function parseReferenceUtcDate(referenceDate?: Date | string): Date {
  if (typeof referenceDate === "string") {
    const [year, month, day] = referenceDate.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const source = referenceDate ?? new Date();
  return new Date(
    Date.UTC(
      source.getUTCFullYear(),
      source.getUTCMonth(),
      source.getUTCDate(),
    ),
  );
}

export function formatWeekendDateRange(
  departDate: string,
  returnDate: string,
): string {
  const [, depMonthNum, depDayNum] = departDate.split("-").map(Number);
  const [, retMonthNum, retDayNum] = returnDate.split("-").map(Number);
  const depMonth = MONTHS_SHORT[depMonthNum - 1];
  const retMonth = MONTHS_SHORT[retMonthNum - 1];

  if (depMonthNum === retMonthNum) {
    return `${depDayNum} to ${retDayNum} ${depMonth}`;
  }
  return `${depDayNum} ${depMonth} to ${retDayNum} ${retMonth}`;
}

/**
 * Generates the next `count` (default 6) bookable weekend options in UTC for a
 * given weekend window (`fri-sun`, `sat-mon`, or `fri-mon`).
 */
export function getNextBookableWeekends(
  window: WeekendWindow,
  referenceDate?: Date | string,
  count = 6,
): WeekendOption[] {
  const refUtc = parseReferenceUtcDate(referenceDate);
  // Require at least 2 days lead time so the next weekend is realistically bookable.
  const earliestDepart = addUtcDays(refUtc, 2);
  const dayOfWeek = earliestDepart.getUTCDay(); // 0=Sun .. 5=Fri, 6=Sat
  const daysUntilFriday = (5 - dayOfWeek + 7) % 7;
  const firstFriday = addUtcDays(earliestDepart, daysUntilFriday);

  const startOffsetFromFriday = window === "sat-mon" ? 1 : 0;
  const nights = WEEKEND_WINDOW_NIGHTS[window];

  const options: WeekendOption[] = [];
  for (let i = 0; i < count; i++) {
    const friday = addUtcDays(firstFriday, i * 7);
    const depart = addUtcDays(friday, startOffsetFromFriday);
    const ret = addUtcDays(depart, nights);
    const departDate = toIsoUtcDate(depart);
    const returnDate = toIsoUtcDate(ret);

    options.push({
      id: `${departDate}_${window}` as WeekendId,
      window,
      departDate,
      returnDate,
      nights,
      label: formatWeekendDateRange(departDate, returnDate),
    });
  }

  return options;
}

export function parseWeekendIdWindow(
  weekendId: string | undefined,
): WeekendWindow | undefined {
  if (!weekendId) return undefined;
  const parts = weekendId.split("_");
  const candidate = parts[1];
  if (
    candidate === "fri-sun" ||
    candidate === "sat-mon" ||
    candidate === "fri-mon"
  ) {
    return candidate;
  }
  return undefined;
}

export function formatWeekendIdLabel(weekendId: WeekendId): string {
  const [departDate, rawWindow] = weekendId.split("_");
  const window =
    rawWindow === "sat-mon" || rawWindow === "fri-mon" ? rawWindow : "fri-sun";
  const nights = WEEKEND_WINDOW_NIGHTS[window];
  const departUtc = parseReferenceUtcDate(departDate);
  const returnDate = toIsoUtcDate(addUtcDays(departUtc, nights));
  return formatWeekendDateRange(departDate, returnDate);
}
