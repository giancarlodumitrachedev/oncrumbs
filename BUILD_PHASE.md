# BUILD_PHASE.md — OnCrumbs 55-Phase Execution Plan

> **Cadence:** 1 Git commit per phase. Start a fresh Antigravity chat every 5 phases (Phases 1, 6, 11, 16, 21, 26, 31, 36, 41, 46, 51) and refresh `npx codesight --wiki` before each new chat.

---

## CHAT 1 (Phases 1–5): Foundation, Tokens & App Shell

### Phase 1: Next.js TypeScript Scaffold & Tooling Baseline
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Initialize Next.js (App Router, `src/` directory, strict TypeScript), Vitest, ESLint, Stylelint, and `.gitignore` (preserving `public/brand/` and `docs/`). Add npm scripts: `typecheck`, `lint`, `lint:css`, `test`.
- **Commit:** `chore(init): scaffold Next.js strict TS app and lint/test tooling`

### Phase 2: Typography Pipeline & CSS Token Architecture
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Load `Outfit` (700, 800, 900) and `Inter` (400, 500, 600, 700) via `next/font/google` with CSS variables. Create `src/styles/reset.css`, `tokens.css`, `base.css`, and `@layer` entry file implementing all Direction D tokens, spacing/radius/z-index scales, `::selection`, `accent-color`, and `prefers-reduced-motion`.
- **Commit:** `feat(styles): add Outfit/Inter font pipeline and Direction D CSS token layers`

### Phase 3: Brand Assets, Favicon & Base SEO Metadata
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Wire `public/brand/` logos, favicon, apple-touch-icon, and root `layout.tsx` metadata (`OnCrumbs — Travel anywhere on crumbs.`, Open Graph defaults, `scrollbar-gutter: stable`, clean viewport settings).
- **Commit:** `feat(brand): integrate OnCrumbs logos, favicon, and root metadata`

### Phase 4: Minimal Navigation Header & Compliant Footer
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build mobile-first sticky `Navbar` (Rocco horizontal lockup + minimal nav links: `Deals`, `How it works`—max 2 items on mobile) and clean `Footer` (independent referral metasearch disclosure, legal links, `@oncrumbs` social links).
- **Commit:** `feat(layout): build minimal navbar lockup and referral-compliant footer`

### Phase 5: Core UI Primitives (Zero-Slop Component Kit)
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Build accessible, token-driven primitives in `src/components/ui/`: `Button` (`primary-lime`, `primary-plum`, `ghost`), `Badge` (`roccos-pick`, `trap`, `neutral`), `Skeleton`, and native `<dialog>` `Sheet` wrapper with focus trapping and `100dvh` mobile support.
- **Commit:** `feat(ui): create Button, Badge, Skeleton, and accessible Sheet primitives`

---

## CHAT 2 (Phases 6–10): Domain Contracts & Interactive Search Bar

### Phase 6: TypeScript Domain Contracts & Realistic EU Mock Dataset
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Define Zod schemas + TypeScript interfaces in `src/types/deal.ts` and `src/types/search.ts`. Create realistic European weekend fixture dataset (`src/data/mock-deals.ts`) with 12 routes from Milan/London/Rome including 2 realistic hotel-trap cities (e.g., London/Amsterdam) and 3 hotels per city.
- **Commit:** `feat(types): define deal schemas and realistic EU weekend mock fixtures`

### Phase 7: Homepage Hero & Unified Search Bar Shell
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build compact above-the-fold Hero (`Travel anywhere on crumbs.` + `Flights + hotels, priced together. No package traps.` + subtle EU coverage note) and unified horizontal Search Bar container (`From`, `Where`, `Dates`, `Travelers`, Acid Lime `Search` CTA).
- **Commit:** `feat(hero): build compact above-the-fold hero and search bar shell`

### Phase 8: Departure Airport Autocomplete (`From`)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Build keyboard-accessible `OriginInput` with top 20 EU airport hubs, IATA + city fuzzy search, instant selection, and `>= 16px` mobile input sizing. Default smoothly to nearest/preset hub (`Milan (MIL)`).
- **Commit:** `feat(search): implement keyboard-accessible EU origin airport autocomplete`

### Phase 9: Destination (`Anywhere`), Weekend Picker & Traveler Toggle
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Build `DestinationInput` defaulting to `Anywhere`, `WeekendPicker` showing the next 6 bookable weekends (`Fri–Sun`, `Sat–Mon`, `Fri–Mon`), and `TravelerToggle` (`1 Solo` vs. `2 Sharing`) that dynamically recalculates per-person hotel splits.
- **Commit:** `feat(search): add Anywhere destination, 6-weekend picker, and 1/2 traveler toggle`

### Phase 10: URL State Sync & Sticky Mobile Search Summary Bar
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Synchronize all search parameters with URL query string (`?from=MIL&to=ANYWHERE&weekend=...&guests=2`) so links are shareable. Add compact sticky search-summary bar on scroll for mobile/desktop without layout shift.
- **Commit:** `feat(search): sync search state to URL params and add sticky summary bar`

---

## CHAT 3 (Phases 11–15): Deal Cards, Filters, Traps & Rocco States

### Phase 11: Container-Query Weekend Deal Card
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Build `DealCard` using `@container` queries and `subgrid` alignment: 16:10 photo with `Rocco's Pick` pill, City + Weekend dates, transparent split math (`Flight €38 + 4★ Hotel €104`), bold `tabular-nums` total (`€142 total`), and Deep Plum `View Deal` button.
- **Commit:** `feat(deals): build container-responsive DealCard with subgrid price alignment`

### Phase 12: Weekend Deals Grid & Instant Sort Bar
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Render responsive `DealsGrid` below the hero with result count, freshness badge (`Updated 18m ago`), and clean sort control (`Rocco's Value`, `Cheapest Total`, `Best Hotel Rating`).
- **Commit:** `feat(deals): add DealsGrid with sort controls and cache freshness label`

### Phase 13: Quality-Floor Filter Bar & Mobile Bottom-Sheet Filters
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Add scannable filter chips (`Direct flights`, `Hotel 7.5+` default active, `Hotel 8.5+`, `Under €200`, `City center <= 3km`, `Extreme Budget` toggle). Horizontal scroll-snap chips on mobile + full native `<dialog>` filter bottom sheet.
- **Commit:** `feat(filters): add quality-floor filter chips and mobile filter sheet`

### Phase 14: "Rocco's Trap Alert" Inline Callout Component
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build a compact, scannable `TrapAlertBanner` inserted cleanly into results highlighting the weekend's worst cheap-flight/expensive-hotel trap (e.g., *"Skipped: London — €19 flight, €240/night hotel = €499 total"*) with 2D Rocco shocked icon.
- **Asset note for Rocco poses:**
Do NOT draw placeholder SVGs and do NOT reference missing files in `public/brand/rocco-poses/`.
Create a single `<RoccoPose pose="smug" | "shocked" | "hustling" | "boarding-pass" | "pointing" />` component (backed by a pose-to-path map in `src/lib/rocco-poses.ts`) that points all 5 poses to `/brand/rocco-icon.webp` inside a fixed `1:1` square container for now.
- **Commit:** `feat(deals): add Rocco TrapAlertBanner exposing cheap-flight hotel traps`

### Phase 15: Exact-Geometry Loading Skeletons & Rocco Empty/Error States
- **[DONE EARLY — DO NOT REBUILD]:** Loading skeleton (already implemented and polished; preserve existing skeleton component and only wire it if needed).
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build `DealCardSkeleton` matching exact pixel height of `DealCard` (zero CLS), plus `EmptyState` and `ErrorState` using 2D Rocco poses and sharp human copy with one-click filter reset.
- **Asset note for Rocco poses:**
Do NOT draw placeholder SVGs and do NOT reference missing files in `public/brand/rocco-poses/`.
Create a single `<RoccoPose pose="smug" | "shocked" | "hustling" | "boarding-pass" | "pointing" />` component (backed by a pose-to-path map in `src/lib/rocco-poses.ts`) that points all 5 poses to `/brand/rocco-icon.webp` inside a fixed `1:1` square container for now.
- **Commit:** `feat(states): add zero-CLS deal skeletons and Rocco empty/error states`

---

## CHAT 4 (Phases 16–20): Split-Booking Conversion Drawer

### Phase 16: Split-Booking Drawer Shell (Desktop Slide-Over + Mobile Sheet)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Build `DealDrawer` triggered by clicking any `DealCard` (also deep-linkable via `?deal=<id>`). Desktop right slide-over (`480px`), mobile `100dvh` bottom sheet with safe-area bottom inset, `overscroll-behavior: contain`, Escape-key close, and focus restoration.
- **Commit:** `feat(drawer): build responsive split-booking drawer with deep-link support`

### Phase 17: Transparent Total-Cost Breakdown & Flight Summary
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Inside `DealDrawer`, display city hero photo, exact per-person vs. 2-traveler group math (`tabular-nums`), outbound/return flight times, airline, direct/stops badge, and clear partner attribution.
- **Commit:** `feat(drawer): add transparent flight and total-cost math breakdown`

### Phase 18: Top-3 Curated Hotel Switcher (Budget / Value / Upgrade)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Add interactive 3-option hotel selector inside `DealDrawer` showing hotel name (`line-clamp: 2`), star + review score (`8.6`), distance from center (`0.8 km`), max 2 perks, and instant live recalculation of the drawer's total price.
- **Commit:** `feat(drawer): add top-3 hotel tier switcher updating total cost live`

### Phase 19: 2-Step Independent Booking Checklist & Sticky Footer
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build pinned bottom action panel: **Step 1: Book Flight (€XX on Partner)** and **Step 2: Lock Hotel (€XX on Partner)**. Clicking marks step as "Opened in new tab" in session state. Include crisp 1-line EU independent-booking note.
- **Commit:** `feat(drawer): implement 2-step independent booking checklist and sticky CTA`

### Phase 20: One-Tap Deal Share (WhatsApp/DM Ready)
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Add clean `Share Deal` button in drawer header using Web Share API (with clipboard fallback + toast) generating a DM-ready message (`Milan -> Porto (Fri-Sun): €142 total incl. 4★ hotel — oncrumbs.com/...`).
- **Commit:** `feat(share): add DM-ready deal sharing with Web Share and clipboard fallback`

---

## CHAT 5 (Phases 21–25): Database, Redis Cache & Scoring Engine

### Phase 21: PostgreSQL + Drizzle ORM Schema & Migrations
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Configure Drizzle ORM + PostgreSQL client (`src/db/schema.ts`, `src/db/index.ts`) defining tables: `airports`, `cities`, `cached_flights`, `cached_hotels`, `weekend_deals`, `trap_alerts`, `outbound_clicks`, and `price_alerts`. Generate initial SQL migration.
- **Commit:** `feat(db): configure Drizzle PostgreSQL schema and initial migration`

### Phase 22: Redis Cache Layer & Stale-While-Revalidate Utility
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/cache.ts` supporting Upstash Redis (with clean in-memory dev fallback if `REDIS_URL` is unset in local dev), deterministic cache key builders (`deals:{origin}:{weekend}:{guests}`), TTL management, and `cachedAt` envelope metadata.
- **Commit:** `feat(cache): add Redis read-through cache with local dev fallback`

### Phase 23: European Hubs & Destinations Seed Pipeline
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Write idempotent seed script (`src/db/seed.ts`) populating top 20 European departure hubs, top 50 weekend destination cities (IATA, coordinates, country, clean photo URLs, baseline average prices) plus npm `db:seed` script.
- **Commit:** `feat(db): add idempotent seed script for 20 EU hubs and 50 destinations`

### Phase 24: Total-Cost Value Score Engine & Unit Tests
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Implement pure function `src/lib/scoring.ts` calculating `totalPerPersonEur`, `totalGroupEur`, `valueScore` (with direct-flight bonus, layover/distance penalties, quality floor enforcement), and `isRoccosPick` selection. Write comprehensive Vitest unit tests.
- **Commit:** `feat(scoring): implement Value Score engine with full Vitest unit tests`

### Phase 25: Automated Trap Detection Engine & Content Feed Logic
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/traps.ts` detecting cheap-flight/brutal-hotel traps (`flight <= €40` & median quality hotel `>= €160/night`), computing trap severity ratio, and writing Vitest unit tests covering edge cases.
- **Commit:** `feat(traps): add automated flight-vs-hotel trap detector with unit tests`

---

## CHAT 6 (Phases 26–30): Travelpayouts Flight API Pipeline

### Phase 26: Zod Environment Validation & Resilient HTTP Client
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Create `src/lib/env.ts` (strict Zod validation for all API/DB/Redis/Cron env vars + `.env.example`) and `src/lib/http.ts` (fetch wrapper with AbortController timeouts, retry/backoff on 429/5xx, structured error types).
- **Commit:** `feat(core): add Zod env validation and resilient upstream HTTP client`

### Phase 27: Travelpayouts Data API Client Adapter
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/api/travelpayouts.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/providers/travelpayouts.ts` querying Travelpayouts cached flight endpoints in `EUR` with `X-Access-Token` auth and strict Zod response parsing.
- **Commit:** `feat(flights): implement Travelpayouts Data API adapter with Zod parsing`

### Phase 28: Flight Normalizer & Weekend Window Matcher
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/flights/normalize.ts` mapping raw Travelpayouts fares into `FlightOffer` records, matching exact `Fri–Sun`, `Sat–Mon`, and `Fri–Mon` windows for the next 6 weekends, filtering extreme layovers, and deduplicating routes. Add Vitest tests.
- **Commit:** `feat(flights): add weekend window matcher and flight offer normalizer`

### Phase 29: Travelpayouts Affiliate Deep-Link Builder (`sub_id` Ready)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/api/travelpayouts.md`, `PROGRESS.md`
- **Build:** Create `src/lib/affiliate/flight-links.ts` constructing compliant partner flight redirect URLs with route/dates/marker and sanitized `sub_id` attribution tags. Add unit tests verifying URL encoding and parameter safety.
- **Commit:** `feat(affiliate): build Travelpayouts deep-link generator with sub_id tracking`

### Phase 30: Flight Sync Cron Endpoint (`/api/cron/sync-flights`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Create `CRON_SECRET`-protected API route batching origin-hub syncs into `cached_flights` with per-hub error isolation, execution metrics logging, and fixture-backed integration tests.
- **Commit:** `feat(cron): add secured Travelpayouts flight ingestion worker`

---

## CHAT 7 (Phases 31–35): Hotel API Pipeline & Matrix Builder

### Phase 31: Hotel API Client Adapter (StayingAPI / LiteAPI)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/api/hotels-api.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Implement `src/lib/providers/hotels.ts` querying weekend accommodation rates by city, check-in/check-out dates, and guest count with bearer/API-key auth and strict Zod validation.
- **Commit:** `feat(hotels): implement hotel provider API adapter with Zod schemas`

### Phase 32: Hotel Quality-Floor Filter & Top-3 Tier Curator
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/hotels/curate.ts` enforcing `>= 7.5` rating floor (plus Extreme Budget fallback flag), calculating distance to city center, extracting at most 2 concise perks, and selecting `budget`, `value`, and `upgrade` picks. Add Vitest tests.
- **Commit:** `feat(hotels): add quality-floor curator and top-3 hotel tier selector`

### Phase 33: Hotel Affiliate Deep-Link Builder (`sub_id` Ready)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/api/hotels-api.md`, `PROGRESS.md`
- **Build:** Implement `src/lib/affiliate/hotel-links.ts` building tracked hotel partner links pre-filled with property, check-in/out dates, adults, EUR currency, and `sub_id`. Add unit tests.
- **Commit:** `feat(affiliate): build hotel affiliate deep-link generator with sub_id`

### Phase 34: Hotel Sync Cron Endpoint (`/api/cron/sync-hotels`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Create `CRON_SECRET`-protected hotel ingestion route with concurrency throttling and quota budgeting so background jobs never exceed API rate limits.
- **Commit:** `feat(cron): add rate-limited hotel ingestion worker`

### Phase 35: Weekend Matrix Combiner Worker (`/api/cron/build-deals`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Build matrix combiner joining `cached_flights` + `cached_hotels` via `scoring.ts` and `traps.ts`, upserting `weekend_deals` + `trap_alerts` in PostgreSQL, and pre-warming Redis keys for instant Tier-1 reads.
- **Commit:** `feat(cron): add weekend matrix builder and Redis pre-warming worker`

---

## CHAT 8 (Phases 36–40): Live Search API, Tier-2 Verification & Wiring

### Phase 36: Tier-1 Instant Explore & Search API (`GET /api/deals`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Build `GET /api/deals` validating query params via Zod, reading Redis first (falling back to Postgres), applying filters/sorting, returning deals + matching Trap Alerts + `cachedAt` timestamp. Add integration tests.
- **Commit:** `feat(api): implement Tier-1 cached GET /api/deals endpoint`

### Phase 37: Wire Frontend Homepage & Search to Live `GET /api/deals`
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Connect Homepage SSR initial deals + client-side search/filter/sort transitions to `GET /api/deals` (keeping clean seed/mock fallback only when explicitly enabled in local dev). Verify zero layout shift during filter updates.
- **Commit:** `feat(web): wire homepage and search filters to live /api/deals endpoint`

### Phase 38: Tier-2 Live Price Verification Endpoint (`POST /api/deals/[id]/verify`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Build `POST /api/deals/[id]/verify` running parallel `Promise.allSettled` live checks for flight + selected hotel, computing exact `priceDeltaEur`, updating short-lived Redis verification cache (5 min TTL), and returning fresh deep links.
- **Commit:** `feat(api): add Tier-2 parallel live price verification endpoint`

### Phase 39: Price-Drift Banner & Live Verification State in Drawer
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Trigger Tier-2 verification automatically when `DealDrawer` opens. Show subtle verifying pulse, then display honest status (*"Verified live just now"* or *"Live price shifted +€7 — now €149 total"*) with zero vertical layout jump.
- **Commit:** `feat(drawer): connect Tier-2 live verification and price-drift banner`

### Phase 40: Circuit Breaker & Graceful Upstream Degradation
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Add timeout/failure circuit breaker so if a live flight or hotel API fails during verification, the drawer still surfaces the cached partner links with a transparent note (*"Live check timed out — confirm final price on partner"*). Add unit tests.
- **Commit:** `feat(resilience): add circuit breaker and graceful fallback on live API timeout`

---

## CHAT 9 (Phases 41–45): Attribution, Legal, SEO & Retention

### Phase 41: UTM Capture Middleware for TikTok/Reels Attribution
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Add lightweight Next.js middleware capturing `utm_source`, `utm_medium`, `utm_campaign`, and `utm_content` into a 7-day first-party cookie (`oc_attr`) so TikTok/IG video traffic is attributed even if users browse multiple weekends before clicking out.
- **Commit:** `feat(attribution): add first-party UTM capture middleware for social campaigns`

### Phase 42: Outbound Click Tracker & Redirector (`/api/out/[type]`)
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Build `/api/out/flight` and `/api/out/hotel` endpoints that validate the target deal, inject `oc_attr` campaign data into partner `sub_id`, log an anonymized click record to `outbound_clicks`, and issue a fast 302 redirect (`rel="noopener sponsored"`).
- **Commit:** `feat(affiliate): implement outbound click logging and sub_id redirector`

### Phase 43: Human-Written Info & EU Legal Pages
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Build `/how-it-works`, `/affiliate-disclosure`, `/privacy`, and `/terms` with clean typography (`max-width: 65ch`), explicit EU Package Travel Directive metasearch clarity, GDPR-minimal cookie notice, and zero AI-slop phrasing.
- **Commit:** `feat(legal): add How It Works, affiliate disclosure, privacy, and terms pages`

### Phase 44: Dynamic Route Landing Pages & Branded Open Graph Cards
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Build programmatic route pages (`/weekend/[origin]/[destination]`) and dynamic `opengraph-image.tsx` (using `next/og`) generating crisp Plum & Lime share preview cards with Rocco + live total price for WhatsApp, iMessage, and TikTok link-in-bio.
- **Commit:** `feat(seo): add dynamic weekend route pages and branded OG share cards`

### Phase 45: Non-Intrusive Post-Engagement Price Drop Alert
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `docs/COPY_RULES.md`, `PROGRESS.md`
- **Build:** Add optional single-field email alert inside the footer and post-click drawer state (*"Tell me when Milan → Lisbon drops under €150"*) backed by `POST /api/alerts` with Zod validation, rate limiting, and double-opt-in ready DB storage. Zero login walls.
- **Commit:** `feat(alerts): add optional post-engagement weekend price alert signup`

---

## CHAT 10 (Phases 46–50): Hardening, Anti-Slop Sweep & QA

### Phase 46: Full Design System & `impeccable detect` Audit Sweep
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `docs/AUDIT_CHECKLIST.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Run `npx impeccable detect src/` and Stylelint across the entire codebase. Eliminate every single warning, unused CSS selector, contrast weakness, or spacing mismatch. Verify `tabular-nums` and `:focus-visible` everywhere.
- **Commit:** `refactor(css): pass full impeccable detect and design-token audit sweep`

### Phase 47: Full Site Copy Humanization Sweep
- **Read:** `GEMINI.md`, `docs/COPY_RULES.md`, `docs/AUDIT_CHECKLIST.md`, `PROGRESS.md`
- **Build:** Audit every visible string across all pages, drawers, metadata, tooltips, and error states against `COPY_RULES.md` (`stop-slop` + `humanizer`). Strip any residual generic SaaS phrasing and score every section `>= 40/50`.
- **Commit:** `refactor(copy): complete sitewide human-copy and anti-slop rewrite`

### Phase 48: Playwright Responsive & E2E Conversion Suite
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/AUDIT_CHECKLIST.md`, `PROGRESS.md`
- **Build:** Write Playwright E2E suite verifying search → filter → open drawer → switch hotel tier → verify outbound redirect URLs + `sub_id`, plus automated zero-horizontal-overflow and keyboard-navigation checks at `360px`, `390px`, `768px`, `1024px`, and `1440px`.
- **Commit:** `test(e2e): add Playwright conversion flow and 360px-1440px responsive suite`

### Phase 49: Core Web Vitals & Asset Performance Tuning
- **Read:** `GEMINI.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`
- **Build:** Optimize city/brand images (`next/image` AVIF/WebP + `sizes`), add `fetchpriority="high"` on LCP image, apply `content-visibility: auto` on long grids, verify CSS bundle `< 30KB` gzipped, and hit Lighthouse targets (CLS `< 0.05`, Performance `>= 90`, Accessibility `>= 95`).
- **Commit:** `perf(web): optimize images, LCP priority, and Core Web Vitals`

### Phase 50: Security Headers, API Rate Limiting & Secret Audit
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Add Redis sliding-window rate limiting on `/api/deals`, `/api/deals/[id]/verify`, and `/api/alerts`; configure strict security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`); verify zero server secrets leak into client bundles.
- **Commit:** `chore(security): add Redis rate limiting, security headers, and bundle secret audit`

---

## CHAT 11 (Phases 51–55): Creator Ops, Deployment & Production Launch

### Phase 51: Founder "Rocco Content Feed" Dashboard (`/admin/rocco-feed`)
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/DESIGN_RULES.md`, `PROGRESS.md`, `.codesight/CODESIGHT.md`
- **Build:** Build a secret-protected founder dashboard displaying this week's cheapest total weekends, biggest hotel Trap Alerts (ready-made TikTok/carousel hooks), and outbound click breakdown by `utm_campaign` (Flight clicks vs. Hotel clicks).
- **Commit:** `feat(admin): build founder Rocco Content Feed and TikTok click analytics view`

### Phase 52: Observability, Error Tracking & Cron Health Checks
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Add `/api/health` endpoint (verifying DB, Redis, and latest cron freshness), structured JSON server logging, and clean error reporting hooks so stale caches or broken upstream APIs alert immediately.
- **Commit:** `feat(ops): add /api/health freshness monitor and structured error logging`

### Phase 53: Production Deployment Config & Domain Redirects
- **Read:** `GEMINI.md`, `SPEC.md`, `PROGRESS.md`
- **Build:** Configure deployment manifests (`vercel.json` or Docker/VPS config + scheduled cron definitions for flight/hotel/matrix jobs), permanent 301 redirect rules (`oncrumbs.eu` → `oncrumbs.com`), `robots.txt`, and dynamic `sitemap.xml`.
- **Commit:** `chore(deploy): add production cron schedule, sitemap, and .eu-to-.com redirect`

### Phase 54: Live Staging End-to-End Affiliate Verification
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/AUDIT_CHECKLIST.md`, `PROGRESS.md`
- **Build:** Run live staging checklist: trigger all 3 cron workers against real APIs, confirm real Travelpayouts and Hotel `sub_id` clicks appear in partner dashboards, and verify mobile UX on real iOS Safari and Android Chrome viewports. Fix any live data quirks found.
- **Commit:** `fix(staging): resolve live upstream API edge cases and verify affiliate tracking`

### Phase 55: Production Cutover & Final Launch Sign-Off
- **Read:** `GEMINI.md`, `SPEC.md`, `docs/AUDIT_CHECKLIST.md`, `PROGRESS.md`
- **Build:** Run final full regression (`tsc`, `lint`, `impeccable detect`, Vitest, Playwright E2E, Lighthouse), verify production `/api/health`, update `README.md` with solo-founder runbook, and seal `PROGRESS.md` at `55 / 55`.
- **Commit:** `chore(release): final launch verification and OnCrumbs v1.0 sign-off`