"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import {
  ANYWHERE_DESTINATION,
  parseSearchParamsWithDefaults,
  serializeDealsSearchParams,
  type DealsSearchParams,
  type DestinationQuery,
  type WeekendId,
} from "@/types/search";
import { findDestinationCity } from "./destination-search";
import type { SearchBarValues } from "./SearchBar";
import { getNextBookableWeekends } from "./weekends";

export interface UseSearchUrlStateOptions {
  referenceDate?: Date | string;
}

export interface SearchUrlStateResult {
  params: DealsSearchParams;
  values: SearchBarValues;
  wasWeekendAdjusted: boolean;
  updateValues: (
    next: Partial<SearchBarValues>,
    options?: { history?: "replace" | "push" },
  ) => void;
  commitSearch: (next: SearchBarValues) => void;
}

export function useSearchUrlState(
  options: UseSearchUrlStateOptions = {},
): SearchUrlStateResult {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { referenceDate } = options;

  const queryString = searchParams.toString();

  const params = useMemo(
    () => parseSearchParamsWithDefaults(new URLSearchParams(queryString)),
    [queryString],
  );

  const { resolvedWeekend, wasWeekendAdjusted } = useMemo(() => {
    const bookable = getNextBookableWeekends(params.window, referenceDate, 6);
    if (params.weekend) {
      const matched = bookable.find((option) => option.id === params.weekend);
      if (matched) {
        return {
          resolvedWeekend: matched.id as WeekendId,
          wasWeekendAdjusted: false,
        };
      }
      return {
        resolvedWeekend: bookable[0].id as WeekendId,
        wasWeekendAdjusted: true,
      };
    }
    return {
      resolvedWeekend: bookable[0].id as WeekendId,
      wasWeekendAdjusted: false,
    };
  }, [params.weekend, params.window, referenceDate]);

  const resolvedTo: DestinationQuery = useMemo(() => {
    const destCity = findDestinationCity(params.to);
    if (
      destCity &&
      destCity.iata.toUpperCase() === params.from.toUpperCase()
    ) {
      return ANYWHERE_DESTINATION;
    }
    return params.to;
  }, [params.from, params.to]);

  const values: SearchBarValues = useMemo(
    () => ({
      from: params.from,
      to: resolvedTo,
      weekend: resolvedWeekend,
      window: params.window,
      guests: params.guests,
    }),
    [params.from, resolvedTo, resolvedWeekend, params.window, params.guests],
  );

  const navigateWithParams = useCallback(
    (
      nextParams: DealsSearchParams,
      historyMode: "replace" | "push" = "replace",
    ) => {
      const nextQuery = serializeDealsSearchParams(nextParams).toString();
      if (nextQuery === queryString) return;
      const nextUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      if (historyMode === "push") {
        router.push(nextUrl, { scroll: false });
      } else {
        router.replace(nextUrl, { scroll: false });
      }
    },
    [pathname, queryString, router],
  );

  const updateValues = useCallback(
    (
      patch: Partial<SearchBarValues>,
      navOptions: { history?: "replace" | "push" } = {},
    ) => {
      const nextParams: DealsSearchParams = {
        ...params,
        from: patch.from ?? values.from,
        to: patch.to ?? values.to,
        weekend: patch.weekend ?? values.weekend,
        window: patch.window ?? values.window,
        guests: patch.guests ?? values.guests,
      };
      navigateWithParams(nextParams, navOptions.history ?? "replace");
    },
    [navigateWithParams, params, values],
  );

  const commitSearch = useCallback(
    (next: SearchBarValues) => {
      const nextParams: DealsSearchParams = {
        ...params,
        from: next.from,
        to: next.to,
        weekend: next.weekend,
        window: next.window,
        guests: next.guests,
      };
      navigateWithParams(nextParams, "push");
    },
    [navigateWithParams, params],
  );

  return {
    params,
    values,
    wasWeekendAdjusted,
    updateValues,
    commitSearch,
  };
}
