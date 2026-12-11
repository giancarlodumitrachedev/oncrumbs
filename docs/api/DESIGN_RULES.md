# DESIGN_RULES.md — OnCrumbs Anti-Slop Visual System & CSS Law

## 1. Brand Identity Tokens (Locked — Direction D Hybrid)
- `--surface-canvas`: `#FFFFFF` (60% — pure white canvas so travel photos pop)
- `--surface-subtle`: `#F3F1EE` (Soft Warm Grey — secondary strips, subtle panels)
- `--ink-primary`: `#2D1B3D` (Deep Pigeon Plum — headings, wordmark, dark CTAs, card "View Deal" buttons)
- `--ink-secondary`: `#564D5E` (Muted Plum-Slate — dates, metadata; 7.3:1 contrast on white)
- `--accent-lime`: `#B8F527` (Acid Lime — ONLY primary "Search" CTA fill, Rocco's neck pillow, dark-backed badge stars, `::selection`)
- `--border-hairline`: `rgba(45, 27, 61, 0.10)`
- `--shadow-card`: `0 1px 3px rgba(45, 27, 61, 0.08)`
- `--shadow-float`: `0 12px 32px rgba(45, 27, 61, 0.14)`

## 2. Hard Anti-Slop Bans (Instant Fail in Audit)
- **NO** purple/indigo/cyan gradients, mesh glow blobs, or dark-mode neon SaaS aesthetics.
- **NO** glassmorphism (`backdrop-filter: blur`) on scrolling surfaces or cards.
- **NO** sparkle pills (`✨`), rocket icons (`🚀`), or generic 3-column "Why Choose Us" icon-card SaaS grids.
- **NO** Acid Lime (`#B8F527`) text, icons, or thin borders directly on white (`#FFFFFF`). Acid Lime MUST be a solid fill with `#2D1B3D` ink on top (12.1:1 AAA) or inside a `#2D1B3D` badge.
- **NO** nested borders + heavy drop shadows (`shadow-xl` + `rounded-2xl` everywhere).
- **NO** hiding the search tool behind marketing fluff; OnCrumbs is an immediate search utility (80% clinical clarity, 20% Rocco personality wrapper).
- **NO** fake urgency spam ("Only 1 room left! 48 people viewing!").

## 3. Typography Rules
- **Headlines & Wordmark ONLY:** `Outfit` (700/800/900), tight tracking (`-0.025em` to `-0.035em`), line-height `1.1–1.18`, `text-wrap: balance`.
- **UI, Inputs, Cards & Prices ONLY:** `Inter` (400/500/600/700), line-height `1.45–1.55`.
- **Mandatory Numeric Alignment:** Every euro price, date, flight time, and rating MUST have `font-variant-numeric: tabular-nums`.
- **Mobile Input Rule:** `<input>` and `<select>` elements MUST be `>= 16px` (`1rem`) to prevent iOS Safari auto-zoom.
- **Measure:** Cap body paragraphs at `max-width: 65ch`.

## 4. Core CSS Architecture & Layout Laws
- **Cascade Layers:** `@layer reset, tokens, base, layout, components, utilities;` — zero `!important` in components.
- **Spacing Scale:** Strictly multiples of `4px` / `8px` (`4, 8, 12, 16, 24, 32, 48, 64px`). Inner card padding MUST be strictly smaller than outer grid `gap`.
- **Radius Scale (3 max):** `--radius-sm: 6px`, `--radius-md: 12px`, `--radius-pill: 9999px`.
- **Z-Index Scale:** `--z-base: 1`, `--z-sticky: 20`, `--z-dropdown: 30`, `--z-drawer: 40`, `--z-modal: 50`, `--z-toast: 60`.
- **Responsive Cards:** Use `@container` queries + CSS Grid (`repeat(auto-fill, minmax(min(300px, 100%), 1fr))`) + `subgrid` for horizontal button alignment across rows.
- **Photos:** Explicit `aspect-ratio: 16 / 10` + `object-fit: cover` + `width`/`height` attributes to keep CLS `< 0.05`.
- **Overflow Protection:** `min-width: 0` on flex/grid text children, `overflow-wrap: anywhere` / `-webkit-line-clamp: 2` for long European hotel names. Zero horizontal overflow at `360px`.
- **Interactive States:** Style `:hover` (guarded by `@media (hover: hover) and (pointer: fine)`), `:focus-visible` (`2px solid #2D1B3D` + `2px` offset), `:active`, `:disabled`, and `[aria-busy="true"]`. Touch targets `>= 44x44px` with `>= 8px` separation.
- **Motion:** Animate ONLY `transform` and `opacity` (`150ms–220ms`, `cubic-bezier(0.2, 0, 0, 1)`). Always honor `@media (prefers-reduced-motion: reduce)`.
- **Drawers & Modals:** Use native `<dialog>` or proper focus-trapped sheet with `100dvh`, `overscroll-behavior: contain`, `scrollbar-gutter: stable`, and `padding-bottom: env(safe-area-inset-bottom)`.