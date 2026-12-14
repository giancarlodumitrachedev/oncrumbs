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
