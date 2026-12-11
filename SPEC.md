# SPEC.md — OnCrumbs Product & Technical Specification

## 1. Product Model
- **Core Value Prop:** Exposes the *real* total weekend cost (`Flight + Quality Hotel`) across European cities so travelers stop falling for €19 flights paired with €240/night hotels.
- **Business Model:** Pure affiliate referral metasearch (Travelpayouts for flights + StayingAPI / LiteAPI or hotel affiliate partners for stays). Primary revenue driver is **hotel referrals (4–8% commission)**—UI must make booking the hotel step effortless.
- **Legal Boundary:** Display flight and hotel as **two independent bookings** with explicit partner handoff labels. Zero booking liability, zero login wall.

## 2. Tech Stack (Lean Solo-Founder Production Stack)
- **Framework:** Next.js (App Router, TypeScript `strict: true`).
- **Styling:** Modern CSS with `@layer` architecture (`src/styles/tokens.css`, `reset.css`, `utilities.css`) + CSS Modules (or minimal Tailwind strictly locked to `tokens.css` variables—no default Tailwind colors or arbitrary shadows).
- **Database:** PostgreSQL + Drizzle ORM.
- **Cache:** Redis (Upstash Redis / `ioredis`) with Stale-While-Revalidate metadata.
- **Validation:** Zod for all env vars, query params, and upstream API responses.
- **Testing:** Vitest (unit/scoring logic) + Playwright (responsive `360px`–`1440px` E2E & visual smoke tests).

## 3. Core Data Models (`src/types/deal.ts`)
- `AirportHub`: `{ iata, city, country, lat, lng, isLaunchHub }` (Top 20 EU hubs: MIL, ROM, LON, PAR, MAD, BCN, BER, AMS, DUB, etc.)
- `CityDestination`: `{ slug, name, country, iata, imageUrl, centerLat, centerLng, avgWeekendTotalEur }`
- `FlightOffer`: `{ id, originIata, destIata, departAt, returnAt, airline, stops, durationMin, priceEur, affiliateUrl, partnerName, foundAt }`
- `HotelOffer`: `{ id, citySlug, name, stars, rating, reviewCount, distanceKm, perks: [string, string?], priceTotalEur, pricePerNightEur, affiliateUrl, partnerName, tier: 'budget' | 'value' | 'upgrade' }`
- `WeekendDeal`: `{ id, originIata, destCity, weekendWindow: 'fri-sun' | 'sat-mon' | 'fri-mon', departDate, returnDate, guests: 1 | 2, flight, hotels: HotelOffer[], selectedHotel, totalPerPersonEur, totalGroupEur, valueScore, isRoccosPick, isTrap, trapReason?, cachedAt }`

## 4. 3-Tier Metasearch Architecture
1. **Tier 0 — Background Matrix Pre-Computation (`/api/cron/*`):**
   - Pre-computes next **6 weekends** (`fri-sun`, `sat-mon`, `fri-mon`) from top 20 EU origins to top 50 EU destinations.
   - Refreshes flights every 2–4h (Travelpayouts Data API) and hotels every 4–6h (StayingAPI / LiteAPI).
   - **Default Quality Floor:** Auto-excludes hotels rated `< 7.5/10` or `> 5km` from center unless user explicitly toggles "Extreme Budget".
   - **Value Score Formula:** `Score = TotalPerPersonEur + (stops > 0 ? 45 : 0) + (distanceKm > 3 ? (distanceKm - 3) * 8 : 0) - (rating >= 8.5 ? 10 : 0)`.
   - **Trap Detection:** Automatically flags any city where `flight.priceEur <= 40` AND median quality hotel `>= 160/night`. Stored in `trap_alerts` for UI callouts and weekly TikTok content.
2. **Tier 1 — Instant Explore (`GET /api/deals`):**
   - Sub-150ms read from Redis/Postgres. Supports `from`, `to` (`ANYWHERE` default), `weekend`, `guests` (`1` or `2`), `directOnly`, `minRating`, `maxBudget`, `sort`.
   - Zero live external API calls on browse.
3. **Tier 2 — Live Verification & Attribution (`POST /api/deals/[id]/verify` & `/api/out/[type]`):**
   - Triggered ONLY when user opens the Split-Booking Drawer.
   - Runs parallel `Promise.allSettled` live check; displays transparent price-drift banner if changed.
   - Passes captured UTM campaign params (`utm_source`, `utm_campaign`, `utm_content`) into affiliate `sub_id` / `marker` via `/api/out/flight` and `/api/out/hotel`.

## 5. Conversion UX Requirements
- **Above the Fold:** Search bar (`From`, `Where: Anywhere`, `Dates`, `1/2 Travelers`, Acid Lime `Search` CTA) + top of first Weekend Deal cards visible immediately on desktop and mobile.
- **Deal Card (4 layers max):** (1) 16:10 photo + `Rocco's Pick` pill, (2) City + Dates, (3) Split math (`Flight €38 + 4★ Hotel €104`), (4) Bold `€142 total` (`tabular-nums`) + Deep Plum `View Deal` CTA.
- **Split-Booking Drawer:** Slide-over on desktop, `100dvh` bottom sheet on mobile. Shows Top-3 Hotel switcher (Budget / Value / Upgrade) and 2-Step Independent Booking Checklist (Step 1: Book Flight → Step 2: Lock Hotel).