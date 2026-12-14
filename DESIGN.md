---
name: OnCrumbs
description: Travel anywhere on crumbs. Flights + hotels, priced together. No package traps.
colors:
  deep-pigeon-plum: "#2d1b3d"
  acid-lime: "#b8f527"
  pure-white: "#ffffff"
  soft-warm-grey: "#f3f1ee"
  muted-plum-slate: "#564d5e"
  plum-hairline: "rgb(45 27 61 / 10%)"
  plum-border-strong: "rgb(45 27 61 / 20%)"
  plum-border-control: "rgb(45 27 61 / 56%)"
  plum-surface-hover: "rgb(45 27 61 / 5%)"
  plum-backdrop: "rgb(45 27 61 / 48%)"
typography:
  display:
    fontFamily: '"Outfit", system-ui, -apple-system, sans-serif'
    fontSize: "clamp(1.75rem, 4vw, 2.5rem)"
    fontWeight: 900
    lineHeight: 1.14
    letterSpacing: "-0.03em"
  headline:
    fontFamily: '"Outfit", system-ui, -apple-system, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.14
    letterSpacing: "-0.03em"
  title:
    fontFamily: '"Outfit", system-ui, -apple-system, sans-serif'
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.14
    letterSpacing: "-0.03em"
  price-total:
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
    fontFeature: '"tnum" 1'
  body:
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  body-sm:
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0em"
  badge:
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0em"
    fontFeature: '"tnum" 1'
rounded:
  sm: "6px"
  md: "12px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-primary-lime:
    backgroundColor: "{colors.acid-lime}"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-primary-plum:
    backgroundColor: "{colors.deep-pigeon-plum}"
    textColor: "{colors.pure-white}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.soft-warm-grey}"
    textColor: "{colors.deep-pigeon-plum}"
  badge-roccos-pick:
    backgroundColor: "{colors.deep-pigeon-plum}"
    textColor: "{colors.pure-white}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  badge-trap:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  badge-neutral:
    backgroundColor: "{colors.soft-warm-grey}"
    textColor: "{colors.muted-plum-slate}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  sort-segmented-tray:
    backgroundColor: "{colors.soft-warm-grey}"
    textColor: "{colors.muted-plum-slate}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "4px"
  sort-segmented-active:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "44px"
  filter-trigger:
    backgroundColor: "{colors.soft-warm-grey}"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "44px"
  filter-chip:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  filter-chip-active:
    backgroundColor: "{colors.deep-pigeon-plum}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  search-field:
    backgroundColor: "{colors.soft-warm-grey}"
    textColor: "{colors.deep-pigeon-plum}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "8px 12px 4px"
    height: "64px"
  deal-card:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    rounded: "{rounded.md}"
    padding: "16px"
  sheet-panel:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    width: "480px"
    padding: "16px 24px"
  navbar:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.deep-pigeon-plum}"
    height: "64px"
    padding: "0 24px"
  skeleton:
    backgroundColor: "{colors.soft-warm-grey}"
    rounded: "{rounded.sm}"
    height: "16px"
---

# Design System: OnCrumbs

## Overview

**Creative North Star: "The Departure Board Ledger"**

OnCrumbs pairs the clinical scannability of a European station departure board with the blunt honesty of a street-smart ledger. Eighty percent of every screen stays stripped-back search utility — pure white canvas, crisp tabular math, and uncluttered 16:10 city photography — while the remaining twenty percent carries Rocco's dry Acid Lime accent and street-pigeon wit in non-blocking moments.

Everything in the system exists to expose real combined weekend totals (Flight + Quality Hotel) without OTA theater. We reject purple or cyan gradients, glassmorphism blur on scrolling chrome, sparkle or rocket SaaS icons, heavy drop-shadow stacking, Acid Lime text or hairlines on white, and manufactured urgency spam ("Only 1 room left!"). Every surface earns its pixel through contrast, alignment, and transparent pricing.

**Key Characteristics:**
- Pure white canvas (~60%) with Soft Warm Grey (#f3f1ee) utility strips so city photography and euro totals lead.
- Deep Pigeon Plum (#2d1b3d) authority ink paired with disciplined Acid Lime (#b8f527) fills reserved for primary Search CTAs, selection highlights, and dark-backed Rocco accents.
- Outfit display headlines anchored over Inter UI copy, enforcing tabular-nums across every price, date, IATA code, count, and rating.
- Flat-first hierarchy built on 1px plum-tinted hairlines and restrained structural shadows (0 1px 3px resting cards, 0 12px 32px floating overlays).
- Mobile-resilient ergonomics from 360px to 1440px: 44px minimum touch targets, 16px+ form inputs, container-query deal cards, and CSS subgrid row alignment.

## Colors

A restrained, ink-first palette anchored on pure white paper and deep plum authority ink, pierced by a single high-visibility lime signal fill.

### Primary
- **Deep Pigeon Plum** (`#2d1b3d`, `--ink-primary`): Primary text ink, headings, wordmark, active tabs/sort pills, selected IATA badges, card `View Deal` CTAs, browser `accent-color`, and `:focus-visible` outlines. Pairs with Pure White (`--ink-on-dark`) on dark controls.
- **Acid Lime** (`#b8f527`, `--accent-lime`): Strictly reserved for primary `Search` CTA button fills (paired with `#2d1b3d` `--ink-on-lime` at 12.1:1 AAA), `::selection` highlight background, Rocco's neck pillow and brand crumb specks, and the star icon inside dark `#2d1b3d` `Rocco's Pick` badges.

### Neutral
- **Pure White** (`#ffffff`, `--surface-canvas`): Primary page canvas (~60% of every viewport), sticky header, `SearchBar` shell, `DealCard` body, popover panels, and `Sheet` surfaces so European city photography pops cleanly.
- **Soft Warm Grey** (`#f3f1ee`, `--surface-subtle`): Warm paper-toned secondary surfaces — inset search fields, footer band, neutral badges, empty-state panels, skeleton loaders, hover fills on ghost controls, and selected metadata copy on dark surfaces.
- **Muted Plum-Slate** (`#564d5e`, `--ink-secondary`): Secondary text and metadata (dates, flight/hotel sublines, field labels, legal disclosures, footer links) maintaining 7.3:1 contrast on Pure White.
- **Plum Hairline** (`rgb(45 27 61 / 10%)`, `--border-hairline`): Passive 1px dividers for navbar, footer, section tops, card borders, sheet headers/footers, segmented trays, and card footer separators.
- **Plum Border Strong** (`rgb(45 27 61 / 20%)`, `--border-strong`): Structural 1px borders on `SearchBar`, ghost buttons, hoverable fields/cards, and floating dropdown/popover panels.
- **Plum Border Control** (`rgb(45 27 61 / 56%)`, `--border-control`): High-contrast (`>= 3.34:1` WCAG 1.4.11 on both `#ffffff` and `#f3f1ee`) 1px interactive control boundaries for unselected filter chips, `Filters` and mobile `Sort` select controls, active segmented sort tabs, `FilterSheet` option buttons and switch tracks, and mobile refresh controls.
- **Plum Surface Hover** (`rgb(45 27 61 / 5%)`, `--surface-hover`): Subtle active press tint on navigation links.
- **Plum Backdrop** (`rgb(45 27 61 / 48%)`, `--backdrop-scrim`): Solid translucent plum scrim behind native `<dialog>` `Sheet` overlays (never blurred).

### Named Rules

**The Lime-on-Plum Law.** Acid Lime (#b8f527) is strictly a solid background fill topped with Deep Pigeon Plum (#2d1b3d) ink at 12.1:1 AAA contrast, a ::selection highlight, Rocco's crumb/pillow marks, or a star icon inside a solid #2d1b3d badge. Never render Acid Lime text, icons, or hairline borders directly on white (#ffffff) or Soft Warm Grey (#f3f1ee).

**The Sixty-Percent Canvas Rule.** Keep roughly 60% of every viewport Pure White (#ffffff) so 16:10 destination photography and Flight + Hotel totals carry the screen; use Soft Warm Grey (#f3f1ee) strictly for inset fields, empty states, skeletons, and footer grounding.

## Typography

**Display Font:** `Outfit` (`--font-display`, weights 700, 800, 900; fallback `system-ui, -apple-system, sans-serif`) — geometric, tight-tracked display voice reserved strictly for headings (`h1`–`h6`), city titles, drawer titles, and the OnCrumbs wordmark.

**Body & UI Font:** `Inter` (`--font-body`, weights 400, 500, 600, 700; fallback `system-ui, -apple-system, sans-serif`) — high-legibility neo-grotesque for inputs, buttons, badges, split math, prices, and disclosures, paired with `text-wrap: balance` on headings and `text-wrap: pretty` on `65ch`-capped paragraphs.

### Hierarchy
- **Display** (`Outfit` 900, `clamp(1.75rem, 4vw, 2.5rem)`, line-height `1.14`, tracking `-0.03em`): Hero `h1` headline ("Travel anywhere on crumbs.").
- **Headline** (`Outfit` 800, `1.5rem` / `24px`, line-height `1.14`, tracking `-0.03em`): Section headings (`DealsGrid` `h2`, navbar wordmark at `>= 480px`, IATA fallback code).
- **Title** (`Outfit` 700–800, `1.25rem` / `20px`, line-height `1.14`–`1.25`, tracking `-0.025em` to `-0.03em`): `h3` headings, `Sheet` drawer titles (`800`), footer wordmark, and `DealCard` city names (`1.125rem` compact -> `1.25rem` standard and roomy containers).
- **Price Total** (`Inter` 700, `1.5rem` standard / `1.25rem` compact, line-height `1.15`, tracking `-0.02em`, `tabular-nums`): Primary combined euro total on `DealCard` alongside a `0.875rem` `600` per-person/total unit label.
- **Body** (`Inter` 400–600, `1rem` / `16px`, line-height `1.5`, max measure `65ch`): Default prose, Hero subline (`1.125rem` at `>= 768px`), medium/large button labels (`700`), and mandatory `>= 16px` mobile `<input>`/`<select>` values preventing iOS Safari auto-zoom.
- **Body Small** (`Inter` 500–600, `0.875rem` / `14px`, line-height `1.45`): Split math lines (`Flight €38 + 4★ Hotel €104`), weekend dates, dropdown city rows, sort pill labels, footer links, and deal counts.
- **Label** (`Inter` 600, `0.75rem` / `12px`, line-height `1.25`): Search field labels (`From`, `Where`, `Dates`, `Travelers`), hotel rating/distance rows, sub-price notes, and dropdown country subtitles.
- **Badge** (`Inter` 700, `0.75rem` / `12px`, line-height `1.25`, `tabular-nums`): `Badge` pills (`Rocco's Pick`, `Trap Alert`, freshness timestamps) and uppercase IATA airport code chips (`letter-spacing: 0.04em`).

### Named Rules

**The Tabular Ledger Rule.** Apply font-variant-numeric: tabular-nums to every euro amount, date range, stay duration, IATA airport chip, hotel rating, distance, freshness timestamp, and deal count so numbers scan vertically and never jitter when toggling solo versus sharing or changing sort order.

## Layout

- **Cascade Layers:** `src/app/globals.css` declares `@layer reset, tokens, base, layout, components, utilities;` and MUST be imported before component modules in `src/app/layout.tsx` so base rules never override layout/component styles; component CSS Modules use `@layer layout` or `@layer components` with zero `!important`.
- **Container & Safe Areas:** Centered `1200px` max-width shell (`--container-max`) with `16px` horizontal gutters on mobile (`--container-gutter`) expanding to `24px` at `>= 768px`. Root HTML sets `scrollbar-gutter: stable` and `body` sets `overflow-x: clip` + `min-height: 100dvh`; footer and drawers add `padding-bottom: env(safe-area-inset-bottom)`.
- **Spacing Scale:** Strictly multiples of `4px`/`8px` (`4, 8, 12, 16, 24, 32, 48, 64px`). Inner card padding (`12px` compact, `16px` standard) stays strictly smaller than the `24px` outer `DealsGrid` gap.
- **Observed Breakpoints:**
  - `480px`: Navbar wordmark scales `18px -> 24px` and nav link padding expands.
  - `640px`: `SearchBar` switches 1-col -> 2-col grid (full-width `Search` CTA below); `StickySearchSummary` switches stacked -> horizontal row.
  - `768px`: Container gutters widen `16px -> 24px`; Footer switches 1-col -> `1.5fr / 1fr` split; `DealsGrid` header moves to `flex-flow: row wrap`; `Sheet` switches full-bleed `100dvh` mobile bottom sheet -> `480px` right slide-over (or `640px` centered bottom sheet).
  - `960px`: Dropdowns/popovers decouple to fixed minimums (`296px` autocomplete, `328px` weekend picker); sort pills switch to `flex-wrap: nowrap`.
  - `1024px`: `SearchBar` enters single-row 5-column horizontal layout (`1.05fr 1.05fr 1fr minmax(204px, 1.05fr) minmax(136px, auto)`).
- **Fluid Card Grid & Container Queries:** `DealsGrid` uses `repeat(auto-fill, minmax(min(300px, 100%), 1fr))` with `24px` gap. Each `DealCard` spans 4 `subgrid` rows (`grid-row: span 4; grid-template-rows: subgrid;`) so photos, titles, split math, and footer CTAs align horizontally across rows; inner slots (`header`, `math`, `footer`) establish `container-name: deal-card` (`inline-size`) stepping layout at `>= 304px` (horizontal price + CTA footer) and `>= 420px` (roomy city typography).

## Elevation & Depth

Flat-first with restrained structural lift. Routine separation relies on tonal paper contrast (`#ffffff` canvas against `#f3f1ee` inset panels) and crisp 1px plum-tinted hairlines rather than drop shadows. Shadows appear only when a bounded interactive surface needs grounding or an overlay floats above scrolling content, always tinted with Deep Pigeon Plum (`rgb(45 27 61 / ...)`) instead of pure black.

**Shadow Vocabulary:**
- **Resting Card** (`--shadow-card`: `0 1px 3px rgb(45 27 61 / 8%)`): Subtle structural grounding on `DealCard`, `SearchBar`, and the revealed `StickySearchSummary` strip.
- **Floating Overlay** (`--shadow-float`: `0 12px 32px rgb(45 27 61 / 14%)`): Clear spatial separation for `OriginInput`/`DestinationInput` listboxes, `WeekendPicker` popovers, and desktop `Sheet` drawers.
- **Modal Scrim** (`rgb(45 27 61 / 48%)`): Flat plum backdrop for native `<dialog>` sheets — never blurred.

**Z-Index Ladder & Motion:** Six explicit layers (`--z-base: 1`, `--z-sticky: 20`, `--z-dropdown: 30`, `--z-drawer: 40`, `--z-modal: 50`, `--z-toast: 60`). Motion animates ONLY `transform` and `opacity` at `150ms` (`--duration-fast`) or `200ms` (`--duration-base`) using `cubic-bezier(0.2, 0, 0, 1)` (`--ease-standard`) — tactile `scale(0.98)`–`0.99` press feedback, `translateY(-2px)` card hover + `scale(1.03)` photo zoom guarded by `@media (hover: hover) and (pointer: fine)`, and clean token-level collapse (`--duration-fast: 0ms; --duration-base: 0ms;` plus `animation: none` on spinners/skeletons) under `@media (prefers-reduced-motion: reduce)`.

### Named Rules

**The Hairline Before Shadow Rule.** Reach first for 1px plum-tinted hairlines (rgb(45 27 61 / 10%) passive, rgb(45 27 61 / 20%) structural, rgb(45 27 61 / 56%) interactive control boundaries) and tonal #f3f1ee fills. Reserve --shadow-card (0 1px 3px rgb(45 27 61 / 8%)) for bounded cards, active segmented sort tabs, and search bars, and --shadow-float (0 12px 32px rgb(45 27 61 / 14%)) strictly for popovers, dropdowns, pull-to-refresh pills, and desktop drawers.

## Shapes

- **Three-Step Radius Scale:** Gently crisp small corners (`6px`, `--radius-sm`) for nested search fields, dropdown rows, IATA chips, segmented sort tabs, mobile sort select, `Filters` dialog trigger, and nav links; medium architectural corners (`12px`, `--radius-md`) for `SearchBar`, segmented sort trays, `DealCard`, `Button`, popovers, empty panels, and desktop bottom-sheet top corners; full pill (`9999px`, `--radius-pill`) strictly for `Badge`, additive quick-filter chips, refresh buttons, switches, and loading spinners.
- **Concentric Geometry:** Inner `6px` search fields nest inside the `12px` `SearchBar` shell with `8px` padding; inner `6px` sort tabs nest inside the `12px` `#f3f1ee` segmented tray with `4px` padding; card media top corners subtract the 1px border (`calc(12px - 1px)`) so photos sit flush without corner bleed.
- **16:10 Media Framing:** Destination photography enforces explicit `aspect-ratio: 16 / 10`, `object-fit: cover`, and `overflow: clip` on `.media` (preventing Chromium subgrid collapse) with a `#f3f1ee` IATA fallback tile if an image fails to load.
- **Border Restraint:** Never stack thick borders with heavy shadows. Use `1px solid var(--border-hairline)` for passive framing, `1px solid var(--border-strong)` for structural containers, `1px solid var(--border-control)` (`>= 3.28:1`) for interactive control boundaries, and `1px solid var(--ink-primary)` for high-signal Trap Alert badges and active chips.

## Components

### Buttons (`src/components/ui/Button.tsx`)
Tactile, ticket-stub actions with `44px` minimum height, `12px` radius (`6px` when nested as the `SearchBar` submit cell), and `Inter` 700 labels.
- **Variants:** `primaryLime` (`#b8f527` fill, `#2d1b3d` ink — primary Search CTA only), `primaryPlum` (`#2d1b3d` fill, `#ffffff` ink — card `View Deal` and primary confirmation), `ghost` (transparent fill, `1px solid var(--border-strong)`, `#2d1b3d` ink).
- **Sizes:** `sm` (`12px` horizontal padding, `14px` text, `44px` min-height), `md` (`16px` horizontal padding, `16px` text, `44px` min-height), `lg` (`24px` horizontal padding, `16px` text, `48px` min-height; `64px` inside desktop `SearchBar`).
- **States:** Pointer-fine hover (`opacity: 0.9` on solid fills; `#f3f1ee` fill on ghost), `:focus-visible` (`2px solid #2d1b3d` + `2px` offset), `:active` (`scale(0.98)`), `:disabled` (`opacity: 0.48`, `not-allowed`), and `[aria-busy="true"]` (`opacity: 0.78` + `16px` inline spinner).

### Badges, Sort Controls & Filter Toolbar (`src/components/ui/Badge.tsx`, `src/components/deals/DealsGrid.tsx`, `src/components/filters/*`)
Role-differentiated departure-board controls so mutually exclusive sorting, modal sheet triggers, and additive filter chips never visually collide.
- **Badges (`4px 12px` padding, `12px` bold, `9999px` radius, `tabular-nums`):** `roccosPick` (`#2d1b3d` fill, `#ffffff` text, `#b8f527` star icon), `trap` (`#ffffff` fill, `1px solid #2d1b3d` border, `#2d1b3d` text/icon), and `neutral` (`#f3f1ee` fill, hairline border, `#564d5e` text — used for freshness timestamps beside the `44×44px` `Refresh` action).
- **Sort Controls (`DealsGrid`, `MobileSortSelect`):** On mobile (`< 768px`), renders as a compact `44px` native `<select>` (`16px+` font, `#ffffff` fill, `1px solid var(--border-control)`, `6px` radius, visible `"Sort:"` prefix) aligned on Row 1 beside `#f3f1ee` `Filters`. At `>= 768px`, renders as a roving-tabindex `radiogroup` inside a `#f3f1ee` segmented tray (`12px` radius, `4px` padding) with `44px`-tall `6px`-radius tabs; active `[aria-checked="true"]` elevates to `#ffffff` with `1px solid var(--border-control)` and `--shadow-card` (and `Highlight`/`HighlightText` in `forced-colors: active`).
- **Quick-Filter Toolbar (`FilterBar`) & Sheet (`FilterSheet`):** `Filters` dialog button (`6px` radius, `#f3f1ee` resting / `#2d1b3d` active with `em`-scaled `tabular-nums` count pill) sits flush with the page gutter alongside pinned `Reset` (outside the scroll rail whenever customized) and **4 additive quick chips** (`Direct flights`, `Hotel 8.5+`, `Under €200`, `City center ≤ 3 km` — `9999px` pill, `44px` min-height, `1px solid var(--border-control)`). Active sheet-only presets mutate their budget/distance chip in place (`Under €150 ×`, `Within 1.5 km ×`) and `Extreme Budget ×` prepends at index `0` when explicitly enabled inside `FilterSheet` (whose 3 single-select groups use roving-tabindex `radiogroup`s, live match announcements, and a disabled 0-match CTA). A quiet `.metaRow` ledger note displays `7.5+ central hotels` (or `Quality floor off` under `Extreme Budget`).

### Unified Search Bar & Controls (`src/components/search/*`)
A single bounded command strip (`#ffffff` shell, `1px solid var(--border-strong)`, `12px` radius, `8px` padding/gap, `--shadow-card`) housing four uniform `64px`-tall `#f3f1ee` inset controls (`6px` radius) plus the Acid Lime `Search` CTA.
- **Origin & Destination Inputs (`OriginInput`, `DestinationInput`):** `12px` 600 `#564d5e` label with 14px icon above a `>= 16px` 600 `#2d1b3d` input (`44px` min-height). Focus outline wraps the whole `.field` via `:has(.input:focus-visible)` while `.input:focus-visible` keeps `2px solid transparent` for High Contrast Mode. Floating listbox (`#ffffff`, `1px solid var(--border-strong)`, `12px` radius, `--shadow-float`, `280px` max-height) renders `44px+` rows with `tabular-nums` IATA/code chips (`#f3f1ee` resting, `#2d1b3d` selected).
- **Weekend Picker (`WeekendPicker`):** Matching `#f3f1ee` trigger opening a floating `328px` desktop popover with a 3-tab window strip (`Fri–Sun`, `Sat–Mon`, `Fri–Mon` inside `#f3f1ee` tray, active `#2d1b3d`) above a 2-column grid of 6 bookable weekend tiles (`48px` min-height, hairline border, `#2d1b3d` selected).
- **Traveler Toggle (`TravelerToggle`):** Inset `#f3f1ee` field pairing the `Travelers` label + live hotel-split preview with two `44px` segmented buttons (`1 Solo` / `2 Sharing`, `8px` gap; `#ffffff` resting with hairline border, `#2d1b3d` active).

### Navigation, Brand Lockup & Sticky Summary (`src/components/layout/*`, `src/components/search/StickySearchSummary.tsx`)
Low-chrome framing that stays out of the way of search results.
- **Navbar:** Sticky `64px`-min-height `#ffffff` bar (`--z-sticky: 20`, bottom hairline), housing `BrandLockup` (Rocco icon + `Outfit` 900 `OnCrumbs` wordmark + `#b8f527` SVG crumb specks) and right-aligned `44px`-target `Inter` 600 links (`#f3f1ee` hover, `5%` plum press).
- **Sticky Search Summary:** Fixed directly below Navbar (`top: 64px`) with `0px` CLS via `transform: translateY(-100%)` -> `translateY(0)` + `opacity`, showing route, dates, travelers, and a `#2d1b3d` `Edit` chip inside a `#f3f1ee` button strip (`44px` height).
- **Footer:** `#f3f1ee` band with top hairline, `BrandLockup`, EU Package Travel Directive disclosure (`14px` `#564d5e`), two `44px`-target link columns (`Info`, `Follow @oncrumbs`), and `tabular-nums` copyright strip.

### Weekend Deal Card & Deals Grid — Signature Component (`src/components/deals/*`)
A four-layer total-cost card engineered for rapid cross-city comparison (`#ffffff` fill, `1px solid var(--border-hairline)`, `12px` radius, `--shadow-card`, 4-row `subgrid`).
- **Layer 1 (Media):** `16:10` city photo (`overflow: clip`, `object-fit: cover`) with top-left `12px`-inset `Rocco's Pick` or `Trap Alert` badge slot and subtle `scale(1.03)` hover zoom.
- **Layer 2 (Identity):** `Outfit` 800 city title + `#564d5e` country + `tabular-nums` weekend date range (`16px` top / `12px`–`16px` inline padding).
- **Layer 3 (Real Math):** `Inter` 600 `tabular-nums` split line (`Flight €38 + 4★ Hotel €104`) plus 2-line-clamped hotel name and rating/distance stats (`12px` `#564d5e`).
- **Layer 4 (Total & Action):** Top-hairline-separated footer pairing bold `tabular-nums` total (`€142 / person` + group subline) with a `primaryPlum` `View Deal` CTA whose `::after` stretched overlay makes the entire card clickable. Stacks vertically below `304px` container width and switches to horizontal split at `>= 304px`. Hover lifts `-2px` with `--border-strong`; `:active` compresses `scale(0.99)`.

### Sheet Drawer & Skeletons (`src/components/ui/Sheet.tsx`, `src/components/ui/Skeleton.tsx`)
Native focus-trapped overlays and calm loading placeholders.
- **Sheet (`<dialog>`):** Uses `100%` (never `100vw`) width, `100dvh` height, `overscroll-behavior: contain`, `rgb(45 27 61 / 48%)` backdrop, and `env(safe-area-inset-bottom)` padding. Slides up `16px` full-screen on mobile and transitions at `>= 768px` to a `480px` right slide-over (`border-left`, `--shadow-float`, `24px` slide-in) or `640px` centered bottom sheet (`12px` top radius, `85dvh` max-height). Header (`Outfit` 800 `20px` title + `44px` close ghost button) and sticky footer separate via 1px hairlines.
- **Skeleton:** Solid `#f3f1ee` block (`radiusSm`, `radiusMd`, or `radiusPill`) pulsing `opacity` `1 -> 0.52` over `1.4s` (`animation: none` under reduced motion).

## Do's and Don'ts

### Do:
- **Do** use Deep Pigeon Plum (`#2d1b3d`) on Pure White (`#ffffff`) for primary ink and `View Deal` buttons, and reserve Acid Lime (`#b8f527`) strictly as a solid fill with `#2d1b3d` ink on top or a dark-backed `Rocco's Pick` star.
- **Do** apply `Outfit` (700/800/900) only to headings and the OnCrumbs wordmark, and `Inter` (400/500/600/700) with `font-variant-numeric: tabular-nums` to all UI copy, prices, dates, IATA codes, and ratings.
- **Do** keep all spacing on the 4px/8px token scale (`4, 8, 12, 16, 24, 32, 48, 64px`) with inner card padding (`12px`–`16px`) strictly smaller than the `24px` outer grid gap.
- **Do** give every interactive control at least `44×44px` touch area with `8px` minimum separation, `>= 16px` input font-size on mobile, and a `2px solid #2d1b3d` `:focus-visible` outline with `2px` offset.
- **Do** guard pointer hover effects with `@media (hover: hover) and (pointer: fine)`, animate only `transform` and `opacity` (`150ms`–`200ms` `cubic-bezier(0.2, 0, 0, 1)`), and respect `@media (prefers-reduced-motion: reduce)`.
- **Do** register `@layer reset, tokens, base, layout, components, utilities;` by importing `globals.css` before components in root layout, and keep `16:10` card photos framed with explicit `aspect-ratio`, `object-fit: cover`, and `overflow: clip`.

### Don't:
- **Don't** place Acid Lime (`#b8f527`) text, icons, or thin borders directly on white (`#ffffff`) or Soft Warm Grey (`#f3f1ee`).
- **Don't** use purple, indigo, or cyan gradients, glow blobs, glassmorphism (`backdrop-filter: blur`), dark-mode neon styling, or heavy `shadow-xl` + thick border stacking.
- **Don't** ship sparkle pills, rocket icons, 3-column generic feature-icon marketing grids, or fake urgency copy ("Only 1 room left!").
- **Don't** introduce corner radii outside the 3-step scale (`6px`, `12px`, `9999px`) or arbitrary spacing and shadow values outside `src/styles/tokens.css`.
- **Don't** hide the `SearchBar` behind marketing banners or allow horizontal overflow (`scrollWidth > innerWidth`) at `360px` mobile viewports.
- **Don't** use `!important` in component stylesheets or rely on `100vw` widths inside native `<dialog>` sheets where scrollbars cause horizontal clipping.
