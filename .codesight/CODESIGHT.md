# oncrumbs — AI Context Map

> **Stack:** next-app | none | react | typescript

> 0 routes | 0 models | 29 components | 3 lib files | 0 env vars | 0 middleware | 0% test coverage
> **Token savings:** this file is ~2300 tokens. Without it, AI exploration would cost ~19.300 tokens. **Saves ~17.000 tokens per conversation.**
> **Last scanned:** 2026-12-14 15:04 — re-run after significant changes

---

# Components

- **HomeError** [client] — props: error, reset, retry — `src\app\error.tsx`
- **RootLayout** — `src\app\layout.tsx`
- **HomeLoading** — `src\app\loading.tsx`
- **OpenGraphImage** — `src\app\opengraph-image.tsx`
- **HomePage** — `src\app\page.tsx`
- **DealCard** [client] — props: deal, guests, onSelect, href, preload, headingAs, loading, disabled, className — `src\components\deals\DealCard.tsx`
- **DealCardSkeleton** — `src\components\deals\DealCardSkeleton.tsx`
- **MobileSortSelect** [client] — props: activeSort, onSortChange, disabled — `src\components\deals\deals-toolbar-context.tsx`
- **DealsGrid** [client] — props: deals, originIata, guests, cachedAt, referenceNow, controlledSort, defaultSort, onSortChange, onSelectDeal, getDealHref — `src\components\deals\DealsGrid.tsx`
- **TrapAlertBanner** — props: alert, guests, className — `src\components\deals\TrapAlertBanner.tsx`
- **UrlSyncedDealsSection** [client] — props: deals, trapAlerts, cachedAt, referenceNow, onSelectDeal — `src\components\deals\UrlSyncedDealsSection.tsx`
- **DealDrawer** [client] — props: deal, open, onClose, guests, getReturnFocusElement, headerActions, footer, className — `src\components\drawer\DealDrawer.tsx`
- **FilterBar** [client] — props: filters, allRouteDeals, guests, onChange, disabled — `src\components\filters\FilterBar.tsx`
- **FilterSheet** [client] — props: open, onClose, filters, allRouteDeals, guests, onApply — `src\components\filters\FilterSheet.tsx`
- **Hero** — props: searchBarProps — `src\components\home\Hero.tsx`
- **HomeRefreshProvider** [client] — `src\components\home\HomeRefreshProvider.tsx`
- **BrandLockup** — props: variant, tone, preload — `src\components\layout\BrandLockup.tsx`
- **Footer** — `src\components\layout\Footer.tsx`
- **Navbar** — `src\components\layout\Navbar.tsx`
- **DestinationInput** [client] — props: value, defaultValue, onChange, cities, originIata, disabled, name, label, placeholder, id — `src\components\search\DestinationInput.tsx`
- **OriginInput** [client] — props: value, defaultValue, onChange, hubs, disabled, name, label, placeholder, id, actionRef — `src\components\search\OriginInput.tsx`
- **SearchBar** [client] — props: controlledValues, initialValues, onValuesChange, onSearch, onGuestsChange, referenceDate, isSearching, disabled, originSlot, destinationSlot — `src\components\search\SearchBar.tsx`
- **StickySearchSummary** [client] — props: visible, values, onEdit — `src\components\search\StickySearchSummary.tsx`
- **TravelerToggle** [client] — props: value, defaultValue, onChange, roomTotalEur, disabled, name, label — `src\components\search\TravelerToggle.tsx`
- **UrlSyncedSearch** [client] — props: referenceDate, onSearch, onSearchCommit — `src\components\search\UrlSyncedSearch.tsx`
- **WeekendPicker** [client] — props: value, defaultValue, controlledWindow, defaultWindow, onChange, referenceDate, disabled, label, id — `src\components\search\WeekendPicker.tsx`
- **EmptyState** — props: title, description, pose, poseSize, onAction, actionLabel, secondaryHref, secondaryLabel, headingAs, className — `src\components\states\EmptyState.tsx`
- **ErrorState** — props: badgeLabel, title, description, digest, pose, poseSize, onRetry, retryLabel, isRetrying, onResetFilters — `src\components\states\ErrorState.tsx`
- **RoccoPose** — props: pose, size, decorative, alt, preload, className — `src\components\ui\RoccoPose.tsx`

---

# Libraries

- `src\lib\rocco-poses.ts`
  - function getRoccoPoseAsset: (pose) => RoccoPoseAsset
  - interface RoccoPoseAsset
  - type RoccoPoseName
  - const ROCCO_POSES
  - const ROCCO_POSE_MAP: Readonly<Record<RoccoPoseName, RoccoPoseAsset>>
- `src\types\deal.ts`
  - function getStayNights: (departDate, returnDate) => number
  - type WeekendWindow
  - type GuestCount
  - type HotelTier
  - type HotelPerks
  - type AirportHub
  - _...28 more_
- `src\types\search.ts`
  - function parseDealsSearchQuery: (input) => DealsSearchParams
  - function parseSearchParamsWithDefaults: (input) => DealsSearchParams
  - function serializeDealsSearchParams: (params) => URLSearchParams
  - function buildDealsUrl: (pathname, params) => string
  - type DealSortOption
  - type DestinationQuery
  - _...24 more_

---

# Config

## Config Files

- `next.config.ts`
- `tsconfig.json`

## Key Dependencies

- next: ^16.5.1
- react: ^19.3.1
- zod: ^4.6.7

---

# Dependency Graph

## Most Imported Files (change these carefully)

- `src\components\search\weekends.ts` — imported by **5** files
- `src\components\search\destination-search.ts` — imported by **4** files
- `src\components\deals\DealCardSkeleton.tsx` — imported by **3** files
- `src\components\search\SearchBar.tsx` — imported by **3** files
- `src\components\deals\deal-format.ts` — imported by **2** files
- `src\components\deals\DealCard.tsx` — imported by **2** files
- `src\components\deals\DealsGrid.tsx` — imported by **2** files
- `src\components\deals\trap-alert.ts` — imported by **2** files
- `src\components\filters\FilterSheet.tsx` — imported by **2** files
- `src\components\layout\BrandLockup.tsx` — imported by **2** files
- `src\components\search\OriginInput.tsx` — imported by **2** files
- `src\components\search\TravelerToggle.tsx` — imported by **2** files
- `src\components\search\WeekendPicker.tsx` — imported by **2** files
- `src\components\search\StickySearchSummary.tsx` — imported by **2** files
- `src\components\search\origin-search.ts` — imported by **2** files
- `src\components\states\EmptyState.tsx` — imported by **2** files
- `src\components\states\ErrorState.tsx` — imported by **2** files
- `src\app\error.tsx` — imported by **1** files
- `src\components\deals\deal-sort.ts` — imported by **1** files
- `src\components\deals\TrapAlertBanner.tsx` — imported by **1** files

## Import Map (who imports what)

- `src\components\search\weekends.ts` ← `src\components\search\SearchBar.tsx`, `src\components\search\StickySearchSummary.tsx`, `src\components\search\UrlSyncedSearch.tsx`, `src\components\search\useSearchUrlState.ts`, `src\components\search\WeekendPicker.test.tsx`
- `src\components\search\destination-search.ts` ← `src\components\search\SearchBar.tsx`, `src\components\search\StickySearchSummary.tsx`, `src\components\search\UrlSyncedSearch.tsx`, `src\components\search\useSearchUrlState.ts`
- `src\components\deals\DealCardSkeleton.tsx` ← `src\components\deals\DealCardSkeleton.test.tsx`, `src\components\deals\DealsGrid.tsx`, `src\components\deals\index.ts`
- `src\components\search\SearchBar.tsx` ← `src\components\search\SearchBar.test.tsx`, `src\components\search\StickySearchSummary.tsx`, `src\components\search\useSearchUrlState.ts`
- `src\components\deals\deal-format.ts` ← `src\components\deals\DealCard.tsx`, `src\components\deals\trap-alert.ts`
- `src\components\deals\DealCard.tsx` ← `src\components\deals\DealsGrid.tsx`, `src\components\deals\index.ts`
- `src\components\deals\DealsGrid.tsx` ← `src\components\deals\index.ts`, `src\components\deals\UrlSyncedDealsSection.tsx`
- `src\components\deals\trap-alert.ts` ← `src\components\deals\TrapAlertBanner.tsx`, `src\components\deals\UrlSyncedDealsSection.tsx`
- `src\components\filters\FilterSheet.tsx` ← `src\components\filters\FilterBar.tsx`, `src\components\filters\index.ts`
- `src\components\layout\BrandLockup.tsx` ← `src\components\layout\Footer.tsx`, `src\components\layout\Navbar.tsx`

---

# Test Coverage

> **0%** of routes and models are covered by tests
> 33 test files found

---

_Generated by [codesight](https://github.com/Houseofmvps/codesight) — see your codebase clearly_