# UI

> **Navigation aid.** Component inventory and prop signatures extracted via AST. Read the source files before adding props or modifying component logic.

**17 components** (react)

## Client Components

- **DealCard** — props: deal, guests, onSelect, href, preload, headingAs, loading, disabled, className — `src\components\deals\DealCard.tsx`
- **DealsGrid** — props: deals, originIata, guests, cachedAt, referenceNow, controlledSort, defaultSort, onSortChange, onSelectDeal, getDealHref — `src\components\deals\DealsGrid.tsx`
- **UrlSyncedDealsSection** — props: deals, cachedAt, referenceNow, onSelectDeal — `src\components\deals\UrlSyncedDealsSection.tsx`
- **DestinationInput** — props: value, defaultValue, onChange, cities, disabled, name, label, placeholder, id — `src\components\search\DestinationInput.tsx`
- **OriginInput** — props: value, defaultValue, onChange, hubs, disabled, name, label, placeholder, id — `src\components\search\OriginInput.tsx`
- **SearchBar** — props: controlledValues, initialValues, onValuesChange, onSearch, onGuestsChange, referenceDate, isSearching, disabled, originSlot, destinationSlot — `src\components\search\SearchBar.tsx`
- **StickySearchSummary** — props: visible, values, onEdit — `src\components\search\StickySearchSummary.tsx`
- **TravelerToggle** — props: value, defaultValue, onChange, roomTotalEur, disabled, name, label — `src\components\search\TravelerToggle.tsx`
- **UrlSyncedSearch** — props: referenceDate, onSearch, onSearchCommit — `src\components\search\UrlSyncedSearch.tsx`
- **WeekendPicker** — props: value, defaultValue, controlledWindow, defaultWindow, onChange, referenceDate, disabled, label, id — `src\components\search\WeekendPicker.tsx`

## Components

- **RootLayout** — `src\app\layout.tsx`
- **OpenGraphImage** — `src\app\opengraph-image.tsx`
- **HomePage** — `src\app\page.tsx`
- **Hero** — props: searchBarProps — `src\components\home\Hero.tsx`
- **BrandLockup** — props: variant, tone, preload — `src\components\layout\BrandLockup.tsx`
- **Footer** — `src\components\layout\Footer.tsx`
- **Navbar** — `src\components\layout\Navbar.tsx`

---
_Back to [overview.md](./overview.md)_