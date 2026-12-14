# Future Impeccable Changes — Sort by & Filter Section

Deferred action plan from **Round 3** `/impeccable critique` + `/impeccable audit` of the Sort by & Filter section (`src/components/deals/UrlSyncedDealsSection.tsx`), ready to execute in a future pass.

## Baseline & Snapshots
- **Critique Score:** `29/40` (**Good** — 72.5%) · Trend: `19 → 23 → 29 (out of 40)`
- **Audit Score:** `15/20` (**Good**) · Trend: `11 → 12 → 15 (out of 20)`
- **Findings:** `10` total (`0` P0 · `2` P1 · `7` P2 · `1` P3)
- **Round 3 Snapshots:**
  - Critique: `.impeccable/critique/2026-12-14T13-52-40Z__src-components-deals-urlsynceddealssection-tsx.md`
  - Audit: `.impeccable/audit/2026-12-14T13-52-40Z__src-components-deals-urlsynceddealssection-tsx.md`

## Approved Product & UX Decisions
1. **Mobile `Reset` placement (`F1`):** Anchor mobile (`< 768px`) `Reset` right-aligned on the `.floorNote` utility line above `Sort` + `Filters` so toggling filter #1 causes **`0px` vertical shift** while keeping `Reset` always visible.
2. **`Extreme Budget` & non-preset URL params (`F2`, `F5`):**
   - Decouple `Extreme Budget` as an explicit floor-unlock switch (selecting `7.5+`/`8.5+` never silently disables `Extreme Budget` or collapses `Any distance`).
   - Render schema-valid non-preset URL params (`?minRating=6`, `?maxBudget=175`, `?maxDistanceKm=2`) dynamically as selected options/chips in `FilterSheet` / `FilterBar` and reflect custom floors accurately in `.floorNote`.
3. **Scope & `"Rocco's Value"` cue (`F1`–`F10`):** Fix all 10 findings plus add a subtle, non-blocking 1-line inline cue explaining `"Rocco's Value"` (total cost + direct flights + central 8.5+ hotels).

---

## Prioritized Implementation Queue

### 1. [P1] `/impeccable layout` — Zero-jump mobile `Reset` & single-row `320px` toolbar (`F1`)
- **Files:**
  - `src/components/deals/DealsGrid.tsx` / `DealsGrid.module.css`
  - `src/components/filters/FilterBar.tsx` / `FilterBar.module.css`
- **Changes:**
  - Move mobile (`< 768px`) `Reset` out of `FilterBar`'s Row 1 wrap flow onto the `.floorNote` utility line (right-aligned on the same baseline; `>= 44×44px` tap target without adding row height when toggling `0 → 1` active filters). Keep desktop `>= 768px` `Reset` inline next to `Filters`.
  - Switch mobile Row 1 (`< 768px`) to CSS Grid (`grid-template-columns: minmax(0, 1fr) auto`) so `Sort` + `Filters` stay on a single row down to `320px` (eliminating the `320px` `Filters` orphan wrap and the `360px`–`407px` `+56px` vertical jump).
- **Acceptance:**
  - Tapping any scrolled quick chip on `360px`–`407px` produces **`0px` horizontal shift** AND **`0px` vertical shift** on `.rail` and Card #1.
  - At `320px`, `Sort` and `Filters` share Row 1 with `0px` horizontal overflow in `#deals`.

### 2. [P1–P2] `/impeccable harden` — Keyboard reachability, focus restoration & shared `Button` HCM/motion (`F2`, `F4`, `F9`)
- **Files:**
  - `src/components/filters/FilterSheet.tsx`
  - `src/components/filters/FilterBar.tsx`
  - `src/components/deals/DealsGrid.tsx`
  - `src/components/ui/Button.module.css`
- **Changes:**
  - **`F2` (WCAG 2.1.1):** In all 3 `FilterSheet` `radiogroup`s (`Hotel rating`, `Total budget per person`, `Distance from center`), always guarantee one tabbable entry: `const tabbableIndex = Math.max(0, options.findIndex((o) => o.selected)); tabIndex={index === tabbableIndex ? 0 : -1}`.
  - **`F2` (Dynamic custom URL params):** When `draft` / `filters` contain valid non-preset numeric values (`?minRating=6`, `?maxBudget=175`, `?maxDistanceKm=2`), inject a selected custom option in the corresponding `FilterSheet` `radiogroup`, surface a removable active chip on `FilterBar` (including custom `minRating` below `7.5`), and update `.floorNote` in `DealsGrid.tsx` to reflect active `minRating` (e.g., `"6.0+ hotels · ≤ 5 km"` instead of falsely printing `"7.5+ central hotels"`).
  - **`F4` (WCAG 2.4.3):** Store refs on the `Filters` trigger button and first static chip (`Direct flights`), and transfer focus on `requestAnimationFrame` when self-unmounting buttons activate:
    - `FilterBar` `Reset` or empty-panel `Reset filters` → focus `Filters` trigger.
    - `Extreme Budget ×` chip → focus `Direct flights` chip.
  - **`F9` (WCAG 1.4.11 / 2.3.3):** In `src/components/ui/Button.module.css`, add `@media (forced-colors: active)` differentiating `.primaryPlum` / `.primaryLime` (`Highlight` / `HighlightText`, `forced-color-adjust: none`) from ghost/secondary (`ButtonText`) and styling `:disabled` with `color: GrayText; border-color: GrayText; opacity: 1;`. Add `@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }`.
- **Acceptance:**
  - On `/?minRating=6&maxBudget=175&maxDistanceKm=2`, all 3 `FilterSheet` `radiogroup`s have `anyTabbable: true`, show selected options, display accurate `.floorNote`, and reflect all 3 filters on `FilterBar`.
  - Pressing `Enter` on `Reset`, `Extreme Budget ×`, or empty-panel `Reset filters` never drops `document.activeElement` to `document.body`.
  - In `forced-colors: active`, `FilterSheet` footer clearly separates primary Apply, ghost Reset, and disabled `"No matching deals"`.

### 3. [P2] `/impeccable adapt` — Tokenized flex `MobileSortSelect` & `200%` text-scale resilience (`F8`)
- **Files:**
  - `src/components/deals/deals-toolbar-context.tsx`
  - `src/components/deals/MobileSortSelect.module.css`
  - `src/components/filters/FilterBar.module.css`
- **Changes:**
  - Refactor `.selectWrap` into a bordered flex shell (`display: flex; align-items: center; border: 1px solid var(--border-control); border-radius: var(--radius-sm); background-color: var(--surface-canvas);`) with `:has(.select:focus-visible)` focus outline (matching `OriginInput`/`DestinationInput`), placing `"Sort:"` and the caret in real flex flow instead of absolute positioning with raw `22px` and magic `2.65em` padding.
  - Tighten horizontal padding inside the flex shell and mobile active `Filters` padding slightly so `"Best Hotel Rating"` keeps `>= 12px` clearance at `360px` active (`Filters 2`) and minimizes truncation at `200%` text scaling.
- **Acceptance:**
  - Zero raw off-scale pixel padding (`22px`) or magic `em` left-offsets in `MobileSortSelect.module.css`.
  - `"Best Hotel Rating"` has `>= 12px` text slack at `360px` with `Filters 2` active; `"Sort:"` never overlaps option text at `100%` or `200%`.

### 4. [P2] `/impeccable clarify` — Decouple `Extreme Budget`, 0-match guidance & consistent copy (`F5`, `F6`, `F7`)
- **Files:**
  - `src/components/filters/deal-filters.ts`
  - `src/components/filters/FilterSheet.tsx` / `FilterSheet.module.css`
  - `src/components/filters/FilterBar.tsx`
  - `src/components/deals/DealsGrid.tsx` / `DealsGrid.module.css`
  - `src/components/deals/deal-sort.ts`
- **Changes:**
  - **`F5` (Decoupled `Extreme Budget`):** When `extremeBudget` is `true`, choosing `7.5+` or `8.5+` (in `FilterSheet` via click or arrow keys, or via `FilterBar`'s `Hotel 8.5+` chip) updates `minRating` **without** flipping `extremeBudget` to `false` or collapsing `Any rating` / `Any distance`. Only toggling the `Extreme Budget` switch, dismissing `Extreme Budget ×`, or clicking `Reset` turns `extremeBudget` off (normalizing default `5 km` cleanly).
  - **`F6` (0-match diagnostics & recovery):**
    - In `FilterSheet`, render a concise visible 1-line status hint directly above `.actions` when `matchingCount === 0` (reusing `buildFilteredEmptyHint(draft)`).
    - In `DealsGrid` `.emptyPanel`, add a secondary ghost `"Edit filters"` button beside `"Reset filters"` when `activeFilterCount > 1` (opens `FilterSheet` so travelers can relax just the bottleneck filter).
  - **`F7` (Terminology & contextual cues):**
    - Unify distance phrasing across `FilterBar` and `FilterSheet` (e.g., `"Within 3 km"` / `"Within 1.5 km ×"` / `"Within 5 km ×"` consistently).
    - Sharpen `.floorNote` to `"7.5+ hotels · ≤ 5 km"` (and `"Quality floor off · any rating/distance"` when `extremeBudget` is active; reflect custom `minRating` when present).
    - Add a subtle, non-blocking 1-line inline cue near Sort explaining `"Rocco's Value"` (e.g., `"Ranks total cost, direct flights, and central 8.5+ hotels"` — verify against `docs/COPY_RULES.md` + `humanizer` >= 40/50).
- **Acceptance:**
  - Pressing `ArrowRight` from `Any rating` while `Extreme Budget` is ON keeps `Extreme Budget` ON and lets `ArrowLeft` return cleanly; `Hotel 8.5+` + `Any distance` works cleanly.
  - `FilterSheet` 0-match displays visible guidance above disabled `"No matching deals"`; multi-filter empty panel exposes `"Edit filters"`.
  - All new copy has 0 banned words from `docs/COPY_RULES.md` and passes `humanizer` >= 40/50.

### 5. [P2–P3] `/impeccable polish` — Mobile rail overflow cues, clickable switch labels, `200%` sheet footer & doc sync (`F3`, `F10`, Minor Observations)
- **Files:**
  - `src/components/filters/FilterBar.tsx` / `FilterBar.module.css`
  - `src/components/filters/FilterSheet.tsx` / `FilterSheet.module.css`
  - `DESIGN.md`
- **Changes:**
  - **`F3` (Mobile rail overflow cue):** Track horizontal scroll edges (`canScrollLeft`, `canScrollRight` via `ResizeObserver` + passive `scroll` listener, no buttons/chevrons) and apply subtle edge-only `mask-image` fade on overflowing sides (disabled under `@media (forced-colors: active)` and never clipping `:focus-visible` outlines). When applying filters from `FilterSheet` (not direct in-rail taps), scroll `.rail` or promote active custom chips so active sheet filters stay immediately discoverable.
  - **`F10` (Switch labels & `200%` sheet height):**
    - Bind `<label htmlFor={switchId}>` to `Direct flights only` and `Extreme Budget` switch titles so clicking the title toggles the switch cleanly on desktop (`540px` Fitts's Law win).
    - Tune `FilterSheet` `.actions` / `.applyButton` (`flex-basis: 200px` or stacked layout at narrow/zoomed widths) and compact mobile header/footer spacing at `200%` text scaling so the scrollable body retains comfortable viewport height; optionally tighten mobile `.stack` gap (`24px → 16px`) so `360×800` at `100%` fits with `0px` scroll overflow.
  - **Minor Observations (optional quick wins in the same pass):**
    - Disable Sort controls (or preserve state cleanly without redundant announcements) when `sortedDeals.length === 0` if desired.
    - Fix stale `DESIGN.md:252` reference (`"960px: sort pills switch to flex-wrap: nowrap"`) to document the `768px` segmented tray + mobile `<select>`.
    - *(Tracked separately, outside `#deals` scope)*: `Navbar` `"How it works"` / `"Deals"` causes `9px` horizontal overflow at `320px` (`329px`) and `590px` width at `200%` text scaling.

---

## Verification Checklist (Run After Completing Changes)
1. **Static & unit gates (Windows PowerShell — use `;`, never `&&`):**
   - `npx tsc --noEmit ; npx eslint src/ ; npm run lint:css ; npm test ; npm run build`
   - `.agent\skills\impeccable\scripts\impeccable.cmd detect --json "src/components/deals"` and `"src/components/filters"` (expect `0` findings)
2. **Copy gate:** Run `humanizer` skill on every new/changed user-visible string (0 banned words from `docs/COPY_RULES.md`, Stop-Slop >= 40/50).
3. **Browser CDP verification (`http://localhost:3000/`):**
   - `320px`, `360px`, `390px`, `412px`, `768px`, `940px`, `1024px`, `1440px` (`scrollWidth <= innerWidth` in `#deals`, `>= 44×44px` touch targets).
   - Mobile `360px` scrolled rail tap (`0px` X shift AND `0px` Y shift).
   - Non-preset URL `/?minRating=6&maxBudget=175&maxDistanceKm=2` (all 3 `radiogroup`s tabbable + accurate `.floorNote`).
   - Keyboard focus restoration on `Reset`, `Extreme Budget ×`, empty-panel `Reset filters`.
   - `200%` text scaling (`360×800`), `forced-colors: active` (toolbar + open `FilterSheet` footer), `prefers-reduced-motion: reduce`.
4. **Re-score:** Run `/impeccable critique` and `/impeccable audit` on the Sort by & Filter section to verify score progression (`29/40 → 35+/40`, `15/20 → 18+/20`).
