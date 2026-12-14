import { Suspense } from "react";
import {
  DealsGrid,
  filterDealsByRoute,
  MOCK_FRESHNESS_REFERENCE_ISO,
  selectWorstTrapAlert,
  UrlSyncedDealsSection,
} from "@/components/deals";
import {
  applyDealFilters,
  DEFAULT_DEAL_FILTERS,
  FilterBar,
} from "@/components/filters";
import { Hero } from "@/components/home/Hero";
import { HomeRefreshProvider } from "@/components/home/HomeRefreshProvider";
import {
  MOCK_CACHED_AT,
  MOCK_DEALS,
  MOCK_TRAP_ALERTS,
} from "@/data/mock-deals";
import { DEFAULT_GUESTS, DEFAULT_ORIGIN_IATA } from "@/types/search";

const DEFAULT_MILAN_ROUTE_DEALS = filterDealsByRoute(
  MOCK_DEALS,
  DEFAULT_ORIGIN_IATA,
);
const DEFAULT_MILAN_DEALS = applyDealFilters(
  DEFAULT_MILAN_ROUTE_DEALS,
  DEFAULT_DEAL_FILTERS,
  DEFAULT_GUESTS,
);
const DEFAULT_MILAN_TRAP_ALERT = selectWorstTrapAlert(
  MOCK_TRAP_ALERTS,
  DEFAULT_ORIGIN_IATA,
);

export default function HomePage() {
  return (
    <main>
      <HomeRefreshProvider>
        <Hero />
        <Suspense
          fallback={
            <DealsGrid
              deals={DEFAULT_MILAN_DEALS}
              originIata={DEFAULT_ORIGIN_IATA}
              guests={DEFAULT_GUESTS}
              cachedAt={MOCK_CACHED_AT}
              referenceNow={MOCK_FRESHNESS_REFERENCE_ISO}
              trapAlert={DEFAULT_MILAN_TRAP_ALERT}
              toolbarSlot={
                <FilterBar
                  filters={DEFAULT_DEAL_FILTERS}
                  allRouteDeals={DEFAULT_MILAN_ROUTE_DEALS}
                  guests={DEFAULT_GUESTS}
                />
              }
            />
          }
        >
          <UrlSyncedDealsSection />
        </Suspense>
      </HomeRefreshProvider>
    </main>
  );
}
