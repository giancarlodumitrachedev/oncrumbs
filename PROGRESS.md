# PROGRESS.md — OnCrumbs Build Log & Chat Handoff State

- **Current Phase Completed:** 12 / 55
- **Next Phase:** Phase 13
- **Active Chat Block:** Chat 3 (Phases 11–15)
- **Repo Map Status:** Fresh `.codesight/CODESIGHT.md` active for Chat 3.

## Completed Phase Log
*(Keep each entry to max 5 crisp bullets: files touched, audit status, key decisions/gotchas.)*

### Phase 12: Weekend Deals Grid & Instant Sort Bar
- **Files touched:** Created `src/components/deals/deal-sort.ts`, `DealsGrid.tsx`, `DealsGrid.module.css`, `DealsGrid.test.tsx`, `UrlSyncedDealsSection.tsx`, `UrlSyncedDealsSection.test.tsx`; updated `src/components/deals/index.ts`, `src/app/page.tsx`, and `src/app/page.test.tsx`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (23 files / 88 tests passed), `npm run build` (0 — `/` stays statically prerendered via `<Suspense fallback={<DealsGrid ... />}>`), and `npx impeccable detect src/` (0 findings across 79 files).
- **Browser check (360px, 768px & 1440px):** Verified `/` via headless Edge CDP + visual screenshots (`scrollWidth 360 <= 360` at 360px, `753 <= 768` at 768px, `1425 <= 1440` at 1440px; first row of 3 cards visible above 900px fold at `499.5px` with identical `452.3px` heights and `889.6px` CTA tops; `44px` sort buttons with `8px` gap; `tabular-nums` on `6 weekend deals` & `Updated 18m ago`; live clicks updated `?sort=cheapest` & `?sort=rating` with `scrollY: 0`, and toggling `1 Solo` recalculated Porto `€142` -> `€246`; 0 console/network errors).
- **Decisions/gotchas:** Added deterministic `MOCK_FRESHNESS_REFERENCE_ISO` (`18m` after `MOCK_CACHED_AT`) so static SSR and client hydration render `"Updated 18m ago"` with zero hydration drift; used `flex-flow: row wrap` on `.header` at `>= 768px` (and `nowrap` on `.sortList` at `>= 960px`) so tablet viewports wrap cleanly without squeezing the heading; kept `h1 -> h2 -> h3` outline intact for 0 live `impeccable` heading/contrast warnings.
- **Next:** Commit Phase 12 and begin Phase 13 (Quality-Floor Filter Bar & Mobile Bottom-Sheet Filters).

### Phase 11: Container-Query Weekend Deal Card
- **Files touched:** Created `src/components/deals/deal-format.ts`, `DealCard.tsx`, `DealCard.module.css`, `DealCard.test.tsx`, `index.ts`, plus 12 optimized `800x500` (16:10) European city travel photos in `public/images/cities/*.jpg` matching existing `mock-deals.ts` paths.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (21 files / 79 tests passed), `npm run build` (0), and `npx impeccable detect src/` (0 findings across 73 files).
- **Browser check (360px & 1440px):** Verified `DealCard` grid, standalone `260px` compact container, and `/` via headless Edge CDP + visual screenshots (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px; Row 1 `Krakow`/`Vienna`/`Porto` aligned to identical `452.3px` height, `footer.top 548.7px`, `btn.top 562.9px`, `44px` button height, and `24.0px` outer row gap; `260px` container stacked footer to `column` with `234px` full-width CTA; photo click hit `<BUTTON>` via stretched `::after`; all photos `1.60` ratio & HTTP 200; 0 console/network errors).
- **Decisions/gotchas:** Placed `container-type: inline-size` (`container-name: deal-card`) on `.header`/`.math`/`.footer` row slots instead of `.card` so CSS `subgrid` keeps Row 1's 16:10 photo height intact; switched `.media` from `overflow: hidden` to `overflow: clip` + `grid-template-columns: minmax(0, 1fr)` on `.card` to prevent Chromium collapsing standalone non-subgrid `aspect-ratio` rows to `0px`; added deterministic locale-free EUR formatting and graceful IATA photo fallback.
- **Next:** Commit Phase 11 and begin Phase 12 (`DealsGrid` & Instant Sort Bar).

### Phase 10: URL State Sync & Sticky Mobile Search Summary Bar
- **Files touched:** Created `src/components/search/useSearchUrlState.ts`, `StickySearchSummary.tsx`, `StickySearchSummary.module.css`, `StickySearchSummary.test.tsx`, `UrlSyncedSearch.tsx`, `UrlSyncedSearch.test.tsx`; updated `SearchBar.tsx`, `weekends.ts`, `Hero.tsx`, `Hero.test.tsx`, and `src/app/page.test.tsx`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (20 files / 70 tests passed), `npm run build` (0 — `/` remains statically prerendered via `<Suspense fallback={<SearchBar />}>`), and `npx impeccable detect src/` (0 findings across 68 files).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshots (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px; deep-linked `?from=ROM&to=porto&weekend=2027-01-15_fri-mon&guests=1` hydrated all 4 controls; toggling `2 Sharing` synced URL live with `scrollY: 0`; scrolling past Hero revealed `StickySearchSummary` flush at `top: 64px` with `0px` layout shift, `44px` button height, `tabular-nums`, and `Edit` focused `From`; 0 console/runtime errors).
- **Decisions/gotchas:** Wrapped `UrlSyncedSearch` (`useSearchParams`) inside `<Suspense fallback={<SearchBar />}>` in `Hero.tsx` for zero-CLS hydration and static prerendering; used `router.replace(..., { scroll: false })` on live edits while preserving unrelated URL filters/sort/deal params, `router.push` on explicit Search submit, and `position: fixed` + `IntersectionObserver` (`rootMargin: "-64px 0px 0px 0px"`) for literal 0px CLS.
- **Next:** Commit Phase 10, run `npx codesight --wiki`, and start fresh Chat 3 at Phase 11 (Container-Query Weekend Deal Card).

### Phase 9: Destination (`Anywhere`), Weekend Picker & Traveler Toggle
- **Files touched:** Created `src/components/search/destination-search.ts`, `DestinationInput.tsx`, `DestinationInput.module.css`, `DestinationInput.test.tsx`, `weekends.ts`, `WeekendPicker.tsx`, `WeekendPicker.module.css`, `WeekendPicker.test.tsx`, `hotel-split.ts`, `TravelerToggle.tsx`, `TravelerToggle.module.css`, `TravelerToggle.test.tsx`; updated `SearchBar.tsx`, `SearchBar.module.css`, `SearchBar.test.tsx`, and `OriginInput.module.css` (`height: 100%` row stretch).
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (18 files / 64 tests passed), `npm run build` (0), and `npx impeccable detect src/` (0 findings across 62 files).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshots of closed bar and open 6-weekend popover (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px; `16px` inputs, `>= 44px` radios/tabs/options, `tabular-nums` on dates/travelers/counts; live interaction selected `Porto (OPO)`, `Fri to Mon` `2026-12-25_fri-mon`, and `1 Solo` updating the hotel-split note; 0 console/runtime errors).
- **Decisions/gotchas:** Generated bookable weekends strictly in UTC with deterministic month names to avoid SSR/CSR hydration drift; visual review caught a 6px height difference between text inputs and the segmented `TravelerToggle` on desktop, fixed cleanly by stretching all 5 field wrappers to `height: 100%` (`78px` uniform row).
- **Next:** Commit Phase 9 and begin Phase 10 (URL State Sync & Sticky Mobile Search Summary Bar).

### Phase 8: Departure Airport Autocomplete (`From`)
- **Files touched:** Created `src/components/search/origin-search.ts`, `origin-search.test.ts`, `OriginInput.tsx`, `OriginInput.module.css`, `OriginInput.test.tsx`; updated `src/components/search/SearchBar.tsx` and `SearchBar.test.tsx`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (15 files / 56 tests passed), `npm run build` (0), and `npx impeccable detect src/` (0 findings across 47 files).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshot inspection of the open 20-hub dropdown (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px; `16px` input font-size, `44px` input height, `49px` option rows, `tabular-nums` IATA chips, dropdown strictly within viewport, live fuzzy search `"barc"` + `Enter` -> `"Barcelona (BCN)"` / hidden `BCN`, 0 console/runtime errors).
- **Decisions/gotchas:** Used React 19 derived-state editing (`isEditing` + `draftQuery`) with zero `useEffect` `setState`; screenshot review caught the inner input `:focus-visible` ring crossing the `From` label, fixed cleanly via `.field:has(.input:focus-visible)` + `outline: 2px solid transparent` on `.input:focus-visible` (preserves High Contrast Mode & 0 `impeccable` findings).
- **Brand asset swap (pre-Phase 9):** Replaced placeholder SVGs with `public/brand/rocco-icon.webp` + `BrandLockup` (`Outfit` 900 + `#B8F527` crumb specks), removed manual `layout.tsx` `icons` override so Next.js serves `src/app/icon.png` & `apple-icon.png`, wired `src/app/opengraph-image.tsx` + refreshed `public/brand/og-default.png` with `favicon-512.png`, and deleted the 4 unused SVGs.
- **Next:** Commit Phase 8 and begin Phase 9 (`DestinationInput`, `WeekendPicker`, and `TravelerToggle`).

### Phase 7: Homepage Hero & Unified Search Bar Shell
- **Files touched:** Created `src/components/search/SearchBar.tsx`, `SearchBar.module.css`, `SearchBar.test.tsx`, `src/components/home/Hero.tsx`, `Hero.module.css`, `Hero.test.tsx`; updated `src/app/page.tsx` and `src/app/page.test.tsx`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (13 files / 45 tests passed), `npm run build` (0), and `npx impeccable detect src/` (0 findings across 42 files).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshot inspection (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, 0 console/runtime errors; all inputs/selects `16px` & `>= 44px` tall; Acid Lime `#B8F527` CTA with `#2D1B3D` ink; compact Hero bottom at `611px` mobile / `355px` desktop; `tabular-nums` on `50+`, `Dates`, `Travelers`, and `2026`).
- **Decisions/gotchas:** Added composable slot props (`originSlot`, `destinationSlot`, `datesSlot`, `travelersSlot`) on `SearchBar` so Phases 8–9 can plug in autocomplete/pickers without rewriting the responsive grid shell; placed EU coverage note below the bar (no eyebrow above `h1`) with a comma clause instead of an em dash.
- **Next:** Commit Phase 7 and begin Phase 8 (Departure Airport Autocomplete — `OriginInput`).

### Phase 6: TypeScript Domain Contracts & Realistic EU Mock Dataset
- **Files touched:** Added `zod@^4.6.7` in `package.json`/`package-lock.json`; created `src/types/deal.ts`, `src/types/deal.test.ts`, `src/types/search.ts`, `src/types/search.test.ts`, `src/data/mock-deals.ts`, and `src/data/mock-deals.test.ts`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (11 files / 40 tests passed), `npm run build` (0), and `npx impeccable detect src/` (0 findings across 36 files).
- **Browser & Design check (360px & 1440px):** No UI/CSS files modified; verified via headless Edge CDP (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, 0 console/runtime errors, all Direction D tokens + `tabular-nums` intact).
- **Decisions/gotchas:** Used idiomatic Zod v4 top-level `z.httpUrl()`, `z.iso.date()`, and `z.iso.datetime({ offset: true })`; implemented custom boolean query parsing (`"false"`/`"0"` -> `false`) instead of `z.coerce.boolean()`; seeded 20 EU hubs + 12 routes from MIL/LON/ROM (3 tiered hotels per city) with London & Amsterdam matching exact SPEC trap math and independent partner hosts.
- **Next:** Commit Phase 6 and begin Phase 7 (Homepage Hero & Unified Search Bar Shell).

### Phase 5: Core UI Primitives (Zero-Slop Component Kit)
- **Files touched:** Created `src/components/ui/Button.tsx`, `Button.module.css`, `Button.test.tsx`, `Badge.tsx`, `Badge.module.css`, `Badge.test.tsx`, `Skeleton.tsx`, `Skeleton.module.css`, `Skeleton.test.tsx`, `Sheet.tsx`, `Sheet.module.css`, `Sheet.test.tsx`, and `src/components/ui/index.ts`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (8 files / 18 tests passed), `npm run build` (0), `npx impeccable detect src/` (0 findings across 30 files), and live DOM `impeccable detect` (0 anti-patterns).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshots (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, 0 console errors; all buttons `>= 44x44px`; `roccos-pick` badge `#B8F527` star on `#2D1B3D` + `tabular-nums`; native `<dialog>` `Sheet` renders `360x800` `100dvh` on mobile and `480x900` right slide-over on desktop with `overscroll-behavior: contain`).
- **Decisions/gotchas:** Used React 19 `ComponentPropsWithRef`, `@layer components` CSS Modules, `100%` (not `100vw`) dialog widths to prevent scrollbar overflow, native `showModal()` + explicit Tab/Shift+Tab focus trap & trigger focus restoration, and kept `#B8F527` strictly within Direction D rules (`primary-lime` fill and dark-backed `roccos-pick` star).
- **Next:** Run `npx codesight --wiki`, commit Phase 5, and start fresh Chat 2 at Phase 6 (TypeScript Domain Contracts & Realistic EU Mock Dataset).

### Phase 4: Minimal Navigation Header & Compliant Footer
- **Files touched:** Created `src/components/layout/Navbar.tsx`, `Navbar.module.css`, `Navbar.test.tsx`, `Footer.tsx`, `Footer.module.css`, `Footer.test.tsx`, `src/app/layout.module.css`; updated `src/app/layout.tsx` (wired sticky `Navbar`, `Footer`, skip-to-content link, and flex shell).
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (4 files / 10 tests passed), `npm run build` (0), `npx impeccable detect src/` (0 findings), and live DOM `impeccable detect` (0 anti-patterns).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP + visual screenshot inspection (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, single-row header, all nav/footer links `>= 44x44px`, aligned 14px footer column headings, `tabular-nums` on `2026` & `50+`, 0 console errors).
- **Gotcha fixed:** In Next.js Turbopack, `import "./globals.css"` MUST appear before component imports in `src/app/layout.tsx` so `@layer reset, tokens, base, layout, components, utilities;` registers before `@layer layout` CSS Modules; otherwise base `h2` overrode `.groupHeading`.
- **Next:** Phase 5 (Core UI Primitives — `Button`, `Badge`, `Skeleton`, and native `<dialog>` `Sheet`).

### Phase 3: Brand Assets, Favicon & Base SEO Metadata
- **Files touched:** Created `public/brand/rocco-mark.svg`, `icon.svg`, `logo-horizontal.svg`, `logo-dark.svg`, `og-default.png`, `public/favicon.ico`, `public/apple-touch-icon.png`, and `src/lib/brand.ts`; updated `src/app/layout.tsx` (root `metadata`, `viewport`, icons, Open Graph, Twitter) and `src/app/layout.test.tsx`.
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (2 files / 5 tests passed), `npm run build` (0), `npx impeccable detect src/` (0 findings), and live DOM `impeccable detect` (0 anti-patterns).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, `scrollbar-gutter: stable`), all 7 brand/icon/OG asset routes returned HTTP 200, `<head>` metadata/OG/viewport tags verified, and **0 console/network errors**.
- **Decisions/gotchas:** `public/brand/` started empty so crisp flat 2D Direction D vector/raster brand assets (strictly `#FFFFFF`, `#F3F1EE`, `#2D1B3D`, `#564D5E`, `#B8F527` only on dark-backed Rocco neck pillow & OG pill) were created at deterministic paths in `src/lib/brand.ts` for easy future artwork replacement.
- **Next:** Phase 4 (Minimal Navigation Header & Compliant Footer).

### Phase 2: Typography Pipeline & CSS Token Architecture
- **Files touched:** Created `src/styles/reset.css`, `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/utilities.css`, `src/app/layout.test.tsx`; updated `src/app/layout.tsx` (`Outfit` 700/800/900 + `Inter` 400/500/600/700 via `next/font/google`) and `src/app/globals.css` (`@layer reset, tokens, base, layout, components, utilities;` entry).
- **Verification (Gates 1–5):** `npx tsc --noEmit` (0), `npm run lint` (0), `npm run lint:css` (0), `npm test` (2 files / 3 tests passed), `npm run build` (0), `npx impeccable detect src/` (0 findings), and live DOM `impeccable detect` via Edge (0 anti-patterns).
- **Browser check (360px & 1440px):** Verified via headless Edge CDP (`scrollWidth 360 <= 360` at 360px, `1425 <= 1440` at 1440px, `Outfit`/`Inter` loaded, all Direction D tokens resolved, 0 JS errors; only expected `/favicon.ico` 404 deferred to Phase 3).
- **Decisions/gotchas:** Used `#fff` + modern `rgb(45 27 61 / ...%)` syntax to satisfy `stylelint-config-standard@41`; set `accent-color: var(--ink-primary)` for AAA contrast and `::selection` to `--accent-lime`/`--ink-primary`; added base `main` container gutters (`16px` mobile / `24px` desktop) after live `impeccable` caught `body-text-viewport-edge`; note Puppeteer's cached Chrome DLL is missing locally so `PUPPETEER_EXECUTABLE_PATH` pointed to system Edge.
- **Next:** Phase 3 (Brand Assets, Favicon & Base SEO Metadata).

### Phase 1: Next.js TypeScript Scaffold & Tooling Baseline
- **Files created:** `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `stylelint.config.mjs`, `vitest.config.mts`, `vitest.setup.ts`, `.gitignore`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/page.test.tsx` (all existing `docs/`, `public/brand/`, `.gemini/`, `.impeccable/`, and root files preserved).
- **Verification (Gate 1 & Gate 5):** `npx tsc --noEmit`, `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm test` (1/1 passed), `npm run build`, and `next dev` HTTP 200 smoke test all passed with 0 errors and 0 warnings.
- **Tooling decisions:** Pinned `eslint@^9.39.5` and `typescript@^5.9.3` to satisfy `eslint-config-next@16.5.1` peer ranges; used Vite 8 native `resolve.tsconfigPaths: true` in ESM `vitest.config.mts`; set `agentRules: false` + `experimental.agentUpgrade: false` in `next.config.ts` so `next dev` never auto-generates `AGENTS.md`.
- **Gotchas:** Checklist/rule docs currently live under `docs/api/` (`AUDIT_CHECKLIST.md`, `DESIGN_RULES.md`, `COPY_RULES.md`), and local Node `v24.11.1` triggers benign `EBADENGINE` npm install warnings for `stylelint@18` / `jsdom@31` (`>=24.15.0`).
- **Next:** Phase 2 (Typography Pipeline & CSS Token Architecture); optionally run `npx codesight --wiki` after committing Phase 1.