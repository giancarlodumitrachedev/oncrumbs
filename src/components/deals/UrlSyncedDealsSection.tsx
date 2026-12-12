"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { MOCK_CACHED_AT, MOCK_DEALS } from "@/data/mock-deals";
import type { WeekendDeal } from "@/types/deal";
import {
  parseSearchParamsWithDefaults,
  serializeDealsSearchParams,
  type DealSortOption,
} from "@/types/search";
import { DealsGrid } from "./DealsGrid";
import {
  filterDealsByRoute,
  MOCK_FRESHNESS_REFERENCE_ISO,
} from "./deal-sort";

export interface UrlSyncedDealsSectionProps {
  deals?: readonly WeekendDeal[];
  cachedAt?: string;
  referenceNow?: Date | string;
  onSelectDeal?: (deal: WeekendDeal) => void;
}

export function UrlSyncedDealsSection({
  deals = MOCK_DEALS,
  cachedAt = MOCK_CACHED_AT,
  referenceNow = MOCK_FRESHNESS_REFERENCE_ISO,
  onSelectDeal,
}: UrlSyncedDealsSectionProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryString = searchParams.toString();

  const params = useMemo(
    () => parseSearchParamsWithDefaults(new URLSearchParams(queryString)),
    [queryString],
  );

  const filteredDeals = useMemo(
    () => filterDealsByRoute(deals, params.from, params.to),
    [deals, params.from, params.to],
  );

  const handleSortChange = useCallback(
    (nextSort: DealSortOption) => {
      if (nextSort === params.sort) return;
      const nextQuery = serializeDealsSearchParams({
        ...params,
        sort: nextSort,
      }).toString();
      if (nextQuery === queryString) return;
      const nextUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      router.replace(nextUrl, { scroll: false });
    },
    [params, pathname, queryString, router],
  );

  return (
    <DealsGrid
      deals={filteredDeals}
      originIata={params.from}
      guests={params.guests}
      cachedAt={cachedAt}
      referenceNow={referenceNow}
      sort={params.sort}
      onSortChange={handleSortChange}
      onSelectDeal={onSelectDeal}
    />
  );
}
