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
