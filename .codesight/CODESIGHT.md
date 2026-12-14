# oncrumbs — AI Context Map

> **Stack:** next-app | none | react | typescript

> 0 routes | 0 models | 17 components | 2 lib files | 0 env vars | 0 middleware | 0% test coverage
> **Token savings:** this file is ~1700 tokens. Without it, AI exploration would cost ~15.100 tokens. **Saves ~13.400 tokens per conversation.**
> **Last scanned:** 2026-12-14 07:24 — re-run after significant changes

---

# Components

- **RootLayout** — `src\app\layout.tsx`
- **OpenGraphImage** — `src\app\opengraph-image.tsx`
- **HomePage** — `src\app\page.tsx`
- **DealCard** [client] — props: deal, guests, onSelect, href, preload, headingAs, loading, disabled, className — `src\components\deals\DealCard.tsx`
- **DealsGrid** [client] — props: deals, originIata, guests, cachedAt, referenceNow, controlledSort, defaultSort, onSortChange, onSelectDeal, getDealHref — `src\components\deals\DealsGrid.tsx`
- **UrlSyncedDealsSection** [client] — props: deals, cachedAt, referenceNow, onSelectDeal — `src\components\deals\UrlSyncedDealsSection.tsx`
- **Hero** — props: searchBarProps — `src\components\home\Hero.tsx`
- **BrandLockup** — props: variant, tone, preload — `src\components\layout\BrandLockup.tsx`
- **Footer** — `src\components\layout\Footer.tsx`
- **Navbar** — `src\components\layout\Navbar.tsx`
- **DestinationInput** [client] — props: value, defaultValue, onChange, cities, disabled, name, label, placeholder, id — `src\components\search\DestinationInput.tsx`
- **OriginInput** [client] — props: value, defaultValue, onChange, hubs, disabled, name, label, placeholder, id — `src\components\search\OriginInput.tsx`
- **SearchBar** [client] — props: controlledValues, initialValues, onValuesChange, onSearch, onGuestsChange, referenceDate, isSearching, disabled, originSlot, destinationSlot — `src\components\search\SearchBar.tsx`
- **StickySearchSummary** [client] — props: visible, values, onEdit — `src\components\search\StickySearchSummary.tsx`
- **TravelerToggle** [client] — props: value, defaultValue, onChange, roomTotalEur, disabled, name, label — `src\components\search\TravelerToggle.tsx`
- **UrlSyncedSearch** [client] — props: referenceDate, onSearch, onSearchCommit — `src\components\search\UrlSyncedSearch.tsx`
- **WeekendPicker** [client] — props: value, defaultValue, controlledWindow, defaultWindow, onChange, referenceDate, disabled, label, id — `src\components\search\WeekendPicker.tsx`

---

# Libraries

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
  - type DealSortOption
  - type DestinationQuery
  - type WeekendId
  - _...21 more_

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

- `src\components\search\weekends.ts` — imported by **4** files
- `src\components\search\SearchBar.tsx` — imported by **3** files
- `src\components\deals\DealCard.tsx` — imported by **2** files
- `src\components\deals\DealsGrid.tsx` — imported by **2** files
- `src\components\layout\BrandLockup.tsx` — imported by **2** files
- `src\components\search\DestinationInput.tsx` — imported by **2** files
- `src\components\search\OriginInput.tsx` — imported by **2** files
- `src\components\search\TravelerToggle.tsx` — imported by **2** files
- `src\components\search\WeekendPicker.tsx` — imported by **2** files
- `src\components\search\StickySearchSummary.tsx` — imported by **2** files
- `src\components\deals\deal-format.ts` — imported by **1** files
- `src\components\home\Hero.tsx` — imported by **1** files
- `src\components\search\destination-search.ts` — imported by **1** files
- `src\components\search\origin-search.ts` — imported by **1** files
- `src\components\search\hotel-split.ts` — imported by **1** files
- `src\components\search\UrlSyncedSearch.tsx` — imported by **1** files
- `src\components\search\useSearchUrlState.ts` — imported by **1** files
- `src\components\ui\Badge.tsx` — imported by **1** files
- `src\components\ui\Sheet.tsx` — imported by **1** files
- `src\components\ui\Button.tsx` — imported by **1** files

## Import Map (who imports what)

- `src\components\search\weekends.ts` ← `src\components\search\SearchBar.tsx`, `src\components\search\StickySearchSummary.tsx`, `src\components\search\useSearchUrlState.ts`, `src\components\search\WeekendPicker.test.tsx`
- `src\components\search\SearchBar.tsx` ← `src\components\search\SearchBar.test.tsx`, `src\components\search\StickySearchSummary.tsx`, `src\components\search\useSearchUrlState.ts`
- `src\components\deals\DealCard.tsx` ← `src\components\deals\DealsGrid.tsx`, `src\components\deals\index.ts`
- `src\components\deals\DealsGrid.tsx` ← `src\components\deals\index.ts`, `src\components\deals\UrlSyncedDealsSection.tsx`
- `src\components\layout\BrandLockup.tsx` ← `src\components\layout\Footer.tsx`, `src\components\layout\Navbar.tsx`
- `src\components\search\DestinationInput.tsx` ← `src\components\search\DestinationInput.test.tsx`, `src\components\search\SearchBar.tsx`
- `src\components\search\OriginInput.tsx` ← `src\components\search\OriginInput.test.tsx`, `src\components\search\SearchBar.tsx`
- `src\components\search\TravelerToggle.tsx` ← `src\components\search\SearchBar.tsx`, `src\components\search\TravelerToggle.test.tsx`
- `src\components\search\WeekendPicker.tsx` ← `src\components\search\SearchBar.tsx`, `src\components\search\WeekendPicker.test.tsx`
- `src\components\search\StickySearchSummary.tsx` ← `src\components\search\StickySearchSummary.test.tsx`, `src\components\search\UrlSyncedSearch.tsx`

---

# Test Coverage

> **0%** of routes and models are covered by tests
> 23 test files found

---

_Generated by [codesight](https://github.com/Houseofmvps/codesight) — see your codebase clearly_