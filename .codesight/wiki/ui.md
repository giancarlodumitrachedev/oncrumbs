# UI

> **Navigation aid.** Component inventory and prop signatures extracted via AST. Read the source files before adding props or modifying component logic.

**29 components** (react)

## Client Components

- **HomeError** — props: error, reset, retry — `src\app\error.tsx`
- **DealCard** — props: deal, guests, onSelect, href, preload, headingAs, loading, disabled, className — `src\components\deals\DealCard.tsx`
- **MobileSortSelect** — props: activeSort, onSortChange, disabled — `src\components\deals\deals-toolbar-context.tsx`
- **DealsGrid** — props: deals, originIata, guests, cachedAt, referenceNow, controlledSort, defaultSort, onSortChange, onSelectDeal, getDealHref — `src\components\deals\DealsGrid.tsx`
- **UrlSyncedDealsSection** — props: deals, trapAlerts, cachedAt, referenceNow, onSelectDeal — `src\components\deals\UrlSyncedDealsSection.tsx`
- **DealDrawer** — props: deal, open, onClose, guests, getReturnFocusElement, headerActions, footer, className — `src\components\drawer\DealDrawer.tsx`
- **FilterBar** — props: filters, allRouteDeals, guests, onChange, disabled — `src\components\filters\FilterBar.tsx`
- **FilterSheet** — props: open, onClose, filters, allRouteDeals, guests, onApply — `src\components\filters\FilterSheet.tsx`
- **HomeRefreshProvider** — `src\components\home\HomeRefreshProvider.tsx`
- **DestinationInput** — props: value, defaultValue, onChange, cities, originIata, disabled, name, label, placeholder, id — `src\components\search\DestinationInput.tsx`
- **OriginInput** — props: value, defaultValue, onChange, hubs, disabled, name, label, placeholder, id, actionRef — `src\components\search\OriginInput.tsx`
- **SearchBar** — props: controlledValues, initialValues, onValuesChange, onSearch, onGuestsChange, referenceDate, isSearching, disabled, originSlot, destinationSlot — `src\components\search\SearchBar.tsx`
- **StickySearchSummary** — props: visible, values, onEdit — `src\components\search\StickySearchSummary.tsx`
- **TravelerToggle** — props: value, defaultValue, onChange, roomTotalEur, disabled, name, label — `src\components\search\TravelerToggle.tsx`
- **UrlSyncedSearch** — props: referenceDate, onSearch, onSearchCommit — `src\components\search\UrlSyncedSearch.tsx`
- **WeekendPicker** — props: value, defaultValue, controlledWindow, defaultWindow, onChange, referenceDate, disabled, label, id — `src\components\search\WeekendPicker.tsx`

## Components

- **RootLayout** — `src\app\layout.tsx`
- **HomeLoading** — `src\app\loading.tsx`
- **OpenGraphImage** — `src\app\opengraph-image.tsx`
- **HomePage** — `src\app\page.tsx`
- **DealCardSkeleton** — `src\components\deals\DealCardSkeleton.tsx`
- **TrapAlertBanner** — props: alert, guests, className — `src\components\deals\TrapAlertBanner.tsx`
- **Hero** — props: searchBarProps — `src\components\home\Hero.tsx`
- **BrandLockup** — props: variant, tone, preload — `src\components\layout\BrandLockup.tsx`
- **Footer** — `src\components\layout\Footer.tsx`
- **Navbar** — `src\components\layout\Navbar.tsx`
- **EmptyState** — props: title, description, pose, poseSize, onAction, actionLabel, secondaryHref, secondaryLabel, headingAs, className — `src\components\states\EmptyState.tsx`
- **ErrorState** — props: badgeLabel, title, description, digest, pose, poseSize, onRetry, retryLabel, isRetrying, onResetFilters — `src\components\states\ErrorState.tsx`
- **RoccoPose** — props: pose, size, decorative, alt, preload, className — `src\components\ui\RoccoPose.tsx`

---
_Back to [overview.md](./overview.md)_