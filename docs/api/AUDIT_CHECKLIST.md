# AUDIT_CHECKLIST.md — Zero-Tolerance End-of-Phase Verification Gate

**RULE:** Run this checklist at the end of EVERY build phase. If **even 1 item fails**, you MUST fix the violation and re-run the failing check before reporting the phase complete.

## Gate 1: Build, Types & Static Checks
- [ ] `npx tsc --noEmit` exits with 0 errors.
- [ ] `npm run lint` exits with 0 errors and 0 warnings on touched files.
- [ ] Unit tests (`npm test`) pass for all touched logic.
- [ ] Zero hardcoded secrets, API keys, or `.env` values in committed files.
- [ ] Zero console errors or unhandled promise rejections in dev server output.

## Gate 2: Anti-Slop Design & CSS Gate (Check on ANY UI/CSS phase)
- [ ] Run `npx impeccable detect src/` — **0 unresolved findings** on touched files.
- [ ] Palette strictly obeys `docs/DESIGN_RULES.md`: `#FFFFFF` canvas, `#2D1B3D` plum ink, `#B8F527` lime fill ONLY (never lime text/borders on white).
- [ ] Fonts strictly `Outfit` (headings/logo) + `Inter` (UI/prices); `font-variant-numeric: tabular-nums` applied to ALL prices, dates, times, and ratings.
- [ ] Zero AI-slop clichés: no purple/blue gradients, no glassmorphism, no sparkle pills, no 3-column fluff grids, no `shadow-xl` + thick border stacking.
- [ ] Spacing strictly on 4px/8px scale; inner padding `<` outer gap.
- [ ] All interactive elements have `:hover` (pointer-fine guarded), `:focus-visible`, `:active`, `:disabled`, and `>= 44x44px` touch target on mobile.
- [ ] Every card image has explicit `aspect-ratio` + `object-fit: cover` (CLS `< 0.05`).
- [ ] Long text overflow guarded (`min-width: 0`, `line-clamp` / `overflow-wrap`).

## Gate 3: Responsive Browser Verification (Check on ANY UI phase)
- [ ] Verified in Playwright MCP / browser at **360px** (mobile) AND **1440px** (desktop).
- [ ] **Zero horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`) at 360px and 1440px.
- [ ] Mobile inputs are `>= 16px` font-size.

## Gate 4: Human Copy Gate (Check on ANY phase with visible text)
- [ ] Scanned all new visible strings against `docs/COPY_RULES.md` banned-word list — **0 banned words/patterns**.
- [ ] Copy passes Stop-Slop check (`>= 40/50`) and maintains EU Package Directive safe phrasing (independent flight + hotel bookings).

## Gate 5: Token & Handoff Hygiene
- [ ] Only files scoped to this Build Phase were modified.
- [ ] `PROGRESS.md` updated with concise phase log (<= 5 bullets).
- [ ] Suggested `git commit` message provided to the user.