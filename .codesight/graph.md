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
