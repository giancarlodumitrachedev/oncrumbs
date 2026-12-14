"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { WeekendWindow } from "@/types/deal";
import {
  ANYWHERE_DESTINATION,
  buildDealsUrl,
  DEFAULT_WEEKEND_WINDOW,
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
  const pendingQueryRef = useRef<string | null>(null);

  useEffect(() => {
    pendingQueryRef.current = null;
  }, [queryString]);

  const params = useMemo(
    () => parseSearchParamsWithDefaults(new URLSearchParams(queryString)),
    [queryString],
  );

  const defaultFirstWeekendId = useMemo(
    () =>
      getNextBookableWeekends(DEFAULT_WEEKEND_WINDOW, referenceDate, 1)[0]
        .id as WeekendId,
    [referenceDate],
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

  const normalizeWeekendForUrl = useCallback(
    (
      weekend: WeekendId | undefined,
      window: WeekendWindow,
    ): { weekend: WeekendId | undefined; window: WeekendWindow } => {
      if (
        window === DEFAULT_WEEKEND_WINDOW &&
        (weekend === undefined || weekend === defaultFirstWeekendId)
      ) {
        return { weekend: undefined, window: DEFAULT_WEEKEND_WINDOW };
      }
      return { weekend, window };
    },
    [defaultFirstWeekendId],
  );

  const navigateWithParams = useCallback(
    (
      nextParams: DealsSearchParams,
      historyMode: "replace" | "push" = "replace",
    ) => {
      const nextQuery = serializeDealsSearchParams(nextParams).toString();
      if (nextQuery === queryString || nextQuery === pendingQueryRef.current) {
        return;
      }
      pendingQueryRef.current = nextQuery;
      const nextUrl = buildDealsUrl(pathname, nextParams);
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
      const nextFrom = patch.from ?? values.from;
      const nextTo = patch.to ?? values.to;
      const nextWeekendInput = patch.weekend ?? values.weekend;
      const nextWindowInput = patch.window ?? values.window;
      const { weekend, window } = normalizeWeekendForUrl(
        nextWeekendInput,
        nextWindowInput,
      );

      const nextParams: DealsSearchParams = {
        ...params,
        from: nextFrom,
        to: nextTo,
        weekend,
        window,
        guests: patch.guests ?? values.guests,
      };

      const routeChanged = nextFrom !== values.from || nextTo !== values.to;
      const historyMode =
        navOptions.history ?? (routeChanged ? "push" : "replace");
      navigateWithParams(nextParams, historyMode);
    },
    [navigateWithParams, normalizeWeekendForUrl, params, values],
  );

  const commitSearch = useCallback(
    (next: SearchBarValues) => {
      const { weekend, window } = normalizeWeekendForUrl(
        next.weekend,
        next.window,
      );
      const nextParams: DealsSearchParams = {
        ...params,
        from: next.from,
        to: next.to,
        weekend,
        window,
        guests: next.guests,
      };
      navigateWithParams(nextParams, "push");
    },
    [navigateWithParams, normalizeWeekendForUrl, params],
  );

  return {
    params,
    values,
    wasWeekendAdjusted,
    updateValues,
    commitSearch,
  };
}
