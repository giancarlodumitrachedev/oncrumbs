# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary — Flexible European weekend travelers:** Price-sensitive European travelers of all ages (solo travelers, couples, or pairs of friends) exploring flexible 2–3 night city breaks without a fixed destination, looking for honest combined trip costs instead of misleading airfare headlines.
- **Primary — Social-first mobile visitors:** Impulse travelers arriving mainly on mobile from `@oncrumbs` TikTok and Instagram Trap Alert posts, checking real weekend totals and comparing alternative cities right away without creating an account.

## Product Purpose

OnCrumbs (`oncrumbs.com`) is a referral-only European weekend flight + hotel total-cost metasearch engine. It exists to expose the real combined cost of a weekend trip (`Flight + Quality Hotel`) up front so travelers stop falling for €19 flights paired with €240/night hotels.

Success means travelers find bookable, fairly priced weekend totals in seconds and complete both partner bookings cleanly — with particular focus on a clear, low-friction hotel handoff, since hotel affiliate referrals (4–8% commission) are the primary revenue driver alongside flight affiliate referrals.

## Positioning

- Prices flights and quality-filtered hotels together up front (per person for `1 Solo` or `2 Sharing`) across European weekend windows, rather than teasing bare airfares or locking travelers into opaque OTA packages.
- Enforces an automatic hotel quality floor (`>= 7.5/10` rating and `<= 5 km` from city center) unless the user explicitly toggles `Extreme Budget`, ranks destinations with a deterministic Value Score, and actively flags `Trap Alerts` when cheap flights (`<= €40`) mask expensive hotels (`>= €160/night`).
- Operates strictly as an independent referral metasearch engine: flight and hotel are booked separately on independent partner sites with zero checkout lock-in, zero package markup, and zero booking liability for OnCrumbs.

## Operating Context

- **Instant Explore:** URL-synced search from top 20 European origin hubs to top 50 European destinations (`Anywhere` default or a specific city) across the next 6 bookable weekends (`Fri–Sun`, `Sat–Mon`, `Fri–Mon`) for 1 or 2 travelers, reading pre-computed results in under 150 ms with zero live external API calls on browse.
- **Split-Booking Handoff:** Opening a deal triggers on-demand parallel live verification of flight and hotel prices (displaying any price drift transparently), lets travelers pick from Top-3 hotel tiers (`Budget`, `Value`, `Upgrade`), and walks them through a 2-step independent booking checklist (Step 1: Book Flight on Partner → Step 2: Lock Hotel on Partner).
- **Social Acquisition & Attribution:** Automated `trap_alerts` supply weekly `@oncrumbs` TikTok and Instagram content; incoming UTM campaign parameters (`utm_source`, `utm_campaign`, `utm_content`) pass into affiliate `sub_id` / `marker` tracking through `/api/out/flight` and `/api/out/hotel`.
- **Returning Travelers (Planned):** Optional user accounts, saved trips, and related member tools for repeat planners, without ever gating search or partner handoffs behind a login wall.

## Capabilities and Constraints

- **EU Package Travel Directive Boundary (Non-Negotiable):** OnCrumbs is strictly a referral metasearch engine. Never build checkout forms, cart systems, payment processing, or language implying OnCrumbs sells combined travel packages. Always present and route flight and hotel bookings as two independent partner transactions.
- **3-Tier Metasearch Architecture:**
  - *Tier 0 — Background Matrix (`/api/cron/*`):* Pre-computes the next 6 weekends across top 20 EU hubs × top 50 EU destinations; refreshes flights every 2–4h (Travelpayouts Data API) and hotels every 4–6h (StayingAPI / LiteAPI).
  - *Tier 1 — Instant Explore (`GET /api/deals`):* Sub-150ms cached reads from Redis/PostgreSQL supporting `from`, `to` (`ANYWHERE` default), `weekend`, `guests` (`1` | `2`), `directOnly`, `minRating`, `maxBudget`, and `sort`.
  - *Tier 2 — Live Verification & Outbound Attribution (`POST /api/deals/[id]/verify`, `/api/out/flight`, `/api/out/hotel`):* Runs parallel `Promise.allSettled` verification only when the Split-Booking Drawer opens and attributes outbound referrals with captured UTMs.
- **Quality Floor, Scoring & Trap Detection:**
  - Auto-excludes hotels `< 7.5/10` or `> 5 km` from city center unless `Extreme Budget` is toggled.
  - Value Score formula: `TotalPerPersonEur + (stops > 0 ? 45 : 0) + (distanceKm > 3 ? (distanceKm - 3) * 8 : 0) - (rating >= 8.5 ? 10 : 0)`.
  - Trap Alert trigger: `flight.priceEur <= 40` AND median quality hotel `>= 160/night`.
- **Language & Currency:** English interface (`en_GB` baseline) with multi-currency support. *(Open decision: exact supported display currencies beyond EUR, user currency selector behavior, and FX conversion source; current domain contracts and mock dataset store EUR base prices.)*
- **Accounts & Persistence:** Zero login wall for browsing, comparing, and partner handoffs. Optional accounts, saved trips, and related member features are confirmed scope. *(Open decision: authentication provider, data model for saved trips, and whether email/price-drop alerts ship in the same milestone.)*
- **Domain Terminology:** `Rocco's Pick`, `Trap Alert`, `Extreme Budget`, hotel tiers (`Budget`, `Value`, `Upgrade`), traveler modes (`1 Solo`, `2 Sharing`), and explicit independent handoff labels (`Book Flight on Partner`, `Lock Hotel on Partner`).
- **Copy & Honesty Law:** Governed by `docs/api/COPY_RULES.md` — zero banned AI buzzwords or templated phrasing, Stop-Slop review score `>= 40/50`, zero fake urgency ("Only 1 room left!"), and zero invented user counts, reviews, or savings claims.

## Brand Commitments

- **Name & Handles:** OnCrumbs (`oncrumbs.com`), `@oncrumbs` on TikTok and Instagram.
- **Core Copy:**
  - Primary slogan (borderless): `Travel anywhere on crumbs.`
  - Functional sub-line: `Flights + hotels, priced together. No package traps.`
  - Launch scope note: `Live across 50+ European cities — more routes coming.`
- **Mascot & Voice Split:** **Rocco**, a cheeky, street-smart, dry, brutally honest European pigeon.
  - *Transactional UI* (buttons, labels, prices, legal, freshness timestamps): crisp, direct, zero jokes blocking action (`Search`, `View Deal`, `Book Flight on Partner`, `Updated 14m ago`).
  - *Rocco Moments* (empty states, loading bar, Trap Alerts, 404, social content): short, punchy lines exposing bad travel math (e.g., *"€19 flight, €240/night hotel. Nice try, London."*).
- **Utility Balance & Binding Project Rules:** Search utility comes first (80% clinical clarity, 20% Rocco personality wrapper), keeping search and weekend deal cards immediately accessible above the fold. Existing locked constraints in `docs/api/DESIGN_RULES.md`, `docs/api/COPY_RULES.md`, and `docs/api/AUDIT_CHECKLIST.md` remain binding.
- **Existing Brand Assets:** `public/brand/rocco-icon.webp`, `public/brand/favicon-512.png`, `public/brand/og-default.png`, `public/favicon.ico`, `public/apple-touch-icon.png`, and `src/lib/brand.ts`.

## Evidence on Hand

- **Specs & Governance Docs:** `SPEC.md`, `docs/api/COPY_RULES.md`, `docs/api/DESIGN_RULES.md`, `docs/api/AUDIT_CHECKLIST.md`, `PROGRESS.md`.
- **Current App Surface (Phases 1–12 built):** Working Next.js App Router homepage (`/`) with sticky header, EU-compliant disclosure footer, Hero + URL-synced search bar (`OriginInput`, `DestinationInput`, `WeekendPicker`, `TravelerToggle`, `StickySearchSummary`), container-query `DealCard`, and `DealsGrid` with instant sort.
- **Mock Dataset & City Imagery:** Deterministic EU mock dataset (`src/data/mock-deals.ts`: 20 EU origin hubs, 12 routes from MIL/LON/ROM, 3 tiered hotels per city including London and Amsterdam trap alerts) and 12 local city photos (`public/images/cities/*.jpg`: `amsterdam`, `athens`, `budapest`, `gdansk`, `krakow`, `lisbon`, `london`, `porto`, `prague`, `seville`, `valencia`, `vienna`).
- **Absences — Do Not Fabricate:** Live Travelpayouts and StayingAPI/LiteAPI integrations, PostgreSQL/Redis persistence, filter bar, Split-Booking Drawer and verification endpoints, legal/info pages (`/how-it-works`, `/affiliate-disclosure`, `/privacy`, `/terms`), multi-currency FX conversion, and accounts/saved trips are not yet implemented. Never invent user counts, testimonials, savings claims, or scarcity counters.

## Product Principles

- **Show real math, not bait fares:** Lead with combined `Flight + Quality Hotel` totals and clear per-component splits instead of headline flight traps.
- **Make the hotel handoff easy without trapping the user:** Keep the two-step independent booking checklist clear and direct so travelers lock both partner bookings while keeping OnCrumbs strictly outside package-travel liability.
- **Utility first, Rocco second:** Keep transactional actions fast, plain, and unobstructed; confine Rocco's dry humor to non-blocking moments like Trap Alerts, empty states, loading, and errors.
- **Hold a real quality floor by default:** Auto-filter poor or remote hotels so headline totals reflect genuinely bookable stays, letting travelers opt down explicitly via `Extreme Budget`.
- **Zero login wall, zero manufactured urgency:** Let mobile and desktop visitors compare weekend totals immediately without forced sign-up, fake scarcity banners, or fabricated social proof.

## Accessibility & Inclusion

- **Standard:** WCAG 2.1 AA, plus stricter project baselines enforced in `docs/api/DESIGN_RULES.md` and `docs/api/AUDIT_CHECKLIST.md`.
- **Contrast & Legibility:** High-contrast foreground/background pairings (AAA on primary interactive fills, `>= 7.3:1` on secondary metadata), tabular numeric alignment on all prices, dates, times, and ratings, `>= 16px` font size on mobile `<input>` and `<select>` controls to prevent iOS Safari auto-zoom, and `max-width: 65ch` prose measure.
- **Touch, Keyboard & Motion:** Minimum `44×44px` touch targets with `>= 8px` spacing, complete keyboard navigation with clear `:focus-visible` states, semantic landmarks with skip-to-content navigation, focus-trapped native `<dialog>` sheets/drawers with safe-area bottom padding, and mandatory `@media (prefers-reduced-motion: reduce)` handling.
- **Viewport Resilience:** Zero horizontal overflow from `360px` mobile through `1440px` desktop, with overflow wrapping and clamping for long European city and hotel names.
