"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { DealDrawer } from "@/components/drawer";
import {
  applyDealFilters,
  countActiveCustomFilters,
  DEFAULT_DEAL_FILTERS,
  FilterBar,
} from "@/components/filters";
import { useDealsRefresh } from "@/components/home/HomeRefreshProvider";
import { findDestinationCity } from "@/components/search/destination-search";
import {
  MOCK_CACHED_AT,
  MOCK_DEALS,
  MOCK_TRAP_ALERTS,
} from "@/data/mock-deals";
import {
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  type TrapAlert,
  type WeekendDeal,
} from "@/types/deal";
import {
  ANYWHERE_DESTINATION,
  buildDealsUrl,
  parseSearchParamsWithDefaults,
  serializeDealsSearchParams,
  type DealSortOption,
  type SearchFilters,
} from "@/types/search";
import { DealsGrid } from "./DealsGrid";
import {
  filterDealsByRoute,
  MOCK_FRESHNESS_REFERENCE_ISO,
} from "./deal-sort";
import { selectWorstTrapAlert } from "./trap-alert";

export interface UrlSyncedDealsSectionProps {
  deals?: readonly WeekendDeal[];
  trapAlerts?: readonly TrapAlert[];
  cachedAt?: string;
  referenceNow?: Date | string;
  onSelectDeal?: (deal: WeekendDeal) => void;
}

export function UrlSyncedDealsSection({
  deals = MOCK_DEALS,
  trapAlerts = MOCK_TRAP_ALERTS,
  cachedAt = MOCK_CACHED_AT,
  referenceNow = MOCK_FRESHNESS_REFERENCE_ISO,
  onSelectDeal,
}: UrlSyncedDealsSectionProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const refresh = useDealsRefresh();
  const queryString = searchParams.toString();

  const params = useMemo(
    () => parseSearchParamsWithDefaults(new URLSearchParams(queryString)),
    [queryString],
  );

  const activeFilters: SearchFilters = useMemo(
    () => ({
      directOnly: params.directOnly,
      minRating: params.minRating,
      maxBudget: params.maxBudget,
      maxDistanceKm: params.maxDistanceKm,
      extremeBudget: params.extremeBudget,
    }),
    [
      params.directOnly,
      params.minRating,
      params.maxBudget,
      params.maxDistanceKm,
      params.extremeBudget,
    ],
  );

  const effectiveTo = useMemo(() => {
    const destCity = findDestinationCity(params.to);
    return destCity && destCity.iata.toUpperCase() === params.from.toUpperCase()
      ? ANYWHERE_DESTINATION
      : params.to;
  }, [params.from, params.to]);

  const routeDeals = useMemo(
    () => filterDealsByRoute(deals, params.from, effectiveTo),
    [deals, params.from, effectiveTo],
  );

  const worstTrapAlert = useMemo(
    () => selectWorstTrapAlert(trapAlerts, params.from, effectiveTo),
    [trapAlerts, params.from, effectiveTo],
  );

  const filteredDeals = useMemo(
    () => applyDealFilters(routeDeals, activeFilters, params.guests),
    [routeDeals, activeFilters, params.guests],
  );

  const activeCustomFilterCount = countActiveCustomFilters(activeFilters);

  const activeDealId = params.deal;
  const isDrawerOpen = Boolean(activeDealId);
  const activeDeal = useMemo(
    () =>
      activeDealId
        ? (deals.find((candidate) => candidate.id === activeDealId) ?? null)
        : null,
    [activeDealId, deals],
  );

  const handleSelectDeal = useCallback(
    (deal: WeekendDeal) => {
      onSelectDeal?.(deal);
      if (deal.id === params.deal) return;
      const nextParams = {
        ...params,
        deal: deal.id,
      };
      const nextUrl = buildDealsUrl(pathname, nextParams);
      if (params.deal) {
        router.replace(nextUrl, { scroll: false });
      } else {
        router.push(nextUrl, { scroll: false });
      }
    },
    [onSelectDeal, params, pathname, router],
  );

  const handleCloseDrawer = useCallback(() => {
    if (!params.deal) return;
    const nextParams = {
      ...params,
      deal: undefined,
    };
    const nextQuery = serializeDealsSearchParams(nextParams).toString();
    if (nextQuery === queryString) return;
    router.replace(buildDealsUrl(pathname, nextParams), { scroll: false });
  }, [params, pathname, queryString, router]);

  const handleSortChange = useCallback(
    (nextSort: DealSortOption) => {
      if (nextSort === params.sort) return;
      const nextParams = {
        ...params,
        sort: nextSort,
      };
      const nextQuery = serializeDealsSearchParams(nextParams).toString();
      if (nextQuery === queryString) return;
      router.replace(buildDealsUrl(pathname, nextParams), { scroll: false });
    },
    [params, pathname, queryString, router],
  );

  const handleFiltersChange = useCallback(
    (nextFilters: SearchFilters) => {
      const normalizedMaxDistanceKm =
        !nextFilters.extremeBudget &&
        nextFilters.maxDistanceKm === QUALITY_FLOOR_MAX_DISTANCE_KM
          ? undefined
          : nextFilters.maxDistanceKm;
      const nextParams = {
        ...params,
        directOnly: nextFilters.directOnly,
        minRating: nextFilters.minRating,
        maxBudget: nextFilters.maxBudget,
        maxDistanceKm: normalizedMaxDistanceKm,
        extremeBudget: nextFilters.extremeBudget,
      };
      const nextQuery = serializeDealsSearchParams(nextParams).toString();
      if (nextQuery === queryString) return;
      router.replace(buildDealsUrl(pathname, nextParams), { scroll: false });
    },
    [params, pathname, queryString, router],
  );

  const handleResetFilters = useCallback(() => {
    handleFiltersChange(DEFAULT_DEAL_FILTERS);
  }, [handleFiltersChange]);

  const effectiveCachedAt = refresh?.refreshedAt ?? cachedAt;
  const effectiveReferenceNow = refresh?.refreshedAt ?? referenceNow;
  const isRefreshing = refresh?.isRefreshing ?? false;

  return (
    <>
      <DealsGrid
        deals={filteredDeals}
        originIata={params.from}
        guests={params.guests}
        cachedAt={effectiveCachedAt}
        referenceNow={effectiveReferenceNow}
        sort={params.sort}
        onSortChange={handleSortChange}
        onSelectDeal={handleSelectDeal}
        isLoading={isRefreshing}
        onRefresh={refresh?.triggerRefresh}
        activeFilterCount={activeCustomFilterCount}
        activeFilters={activeFilters}
        trapAlert={worstTrapAlert}
        onResetFilters={
          activeCustomFilterCount > 0 ? handleResetFilters : undefined
        }
        toolbarSlot={
          <FilterBar
            filters={activeFilters}
            allRouteDeals={routeDeals}
            guests={params.guests}
            onChange={handleFiltersChange}
            disabled={isRefreshing}
          />
        }
      />
      <DealDrawer
        deal={activeDeal}
        open={isDrawerOpen}
        guests={params.guests}
        referenceNow={effectiveReferenceNow}
        onClose={handleCloseDrawer}
      />
    </>
  );
}
