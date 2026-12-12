import { Suspense } from "react";
import {
  DealsGrid,
  filterDealsByRoute,
  MOCK_FRESHNESS_REFERENCE_ISO,
  UrlSyncedDealsSection,
} from "@/components/deals";
import { Hero } from "@/components/home/Hero";
import { MOCK_CACHED_AT, MOCK_DEALS } from "@/data/mock-deals";
import { DEFAULT_GUESTS, DEFAULT_ORIGIN_IATA } from "@/types/search";

const DEFAULT_MILAN_DEALS = filterDealsByRoute(MOCK_DEALS, DEFAULT_ORIGIN_IATA);

export default function HomePage() {
  return (
    <main>
      <Hero />
      <Suspense
        fallback={
          <DealsGrid
            deals={DEFAULT_MILAN_DEALS}
            originIata={DEFAULT_ORIGIN_IATA}
            guests={DEFAULT_GUESTS}
            cachedAt={MOCK_CACHED_AT}
            referenceNow={MOCK_FRESHNESS_REFERENCE_ISO}
          />
        }
      >
        <UrlSyncedDealsSection />
      </Suspense>
    </main>
  );
}
