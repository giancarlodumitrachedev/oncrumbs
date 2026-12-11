# PROGRESS.md — OnCrumbs Build Log & Chat Handoff State

- **Current Phase Completed:** 1 / 55
- **Next Phase:** Phase 2
- **Active Chat Block:** Chat 1 (Phases 1–5)
- **Repo Map Status:** Run `npx codesight --wiki` after Phase 1 and after every 5th phase.

## Completed Phase Log
*(Keep each entry to max 5 crisp bullets: files touched, audit status, key decisions/gotchas.)*

### Phase 1: Next.js TypeScript Scaffold & Tooling Baseline
- **Files created:** `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `stylelint.config.mjs`, `vitest.config.mts`, `vitest.setup.ts`, `.gitignore`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/page.test.tsx` (all existing `docs/`, `public/brand/`, `.gemini/`, `.impeccable/`, and root files preserved).
- **Verification (Gate 1 & Gate 5):** `npx tsc --noEmit`, `npm run typecheck`, `npm run lint`, `npm run lint:css`, `npm test` (1/1 passed), `npm run build`, and `next dev` HTTP 200 smoke test all passed with 0 errors and 0 warnings.
- **Tooling decisions:** Pinned `eslint@^9.39.5` and `typescript@^5.9.3` to satisfy `eslint-config-next@16.5.1` peer ranges; used Vite 8 native `resolve.tsconfigPaths: true` in ESM `vitest.config.mts`; set `agentRules: false` + `experimental.agentUpgrade: false` in `next.config.ts` so `next dev` never auto-generates `AGENTS.md`.
- **Gotchas:** Checklist/rule docs currently live under `docs/api/` (`AUDIT_CHECKLIST.md`, `DESIGN_RULES.md`, `COPY_RULES.md`), and local Node `v24.11.1` triggers benign `EBADENGINE` npm install warnings for `stylelint@18` / `jsdom@31` (`>=24.15.0`).
- **Next:** Phase 2 (Typography Pipeline & CSS Token Architecture); optionally run `npx codesight --wiki` after committing Phase 1.