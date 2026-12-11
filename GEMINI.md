# GEMINI.md — OnCrumbs Engineering Constitution

You are building **OnCrumbs** (`oncrumbs.com`), a referral-only European weekend flight + hotel total-cost metasearch engine with a cheeky pigeon mascot named **Rocco**.

## Non-Negotiable Operational Rules
1. **Terminal Separator (Windows PowerShell):** ALWAYS use `;` to chain commands. NEVER use `&&`.
2. **Token Efficiency First:**
   - Read ONLY the files listed for the current phase plus `.codesight/CODESIGHT.md` (if present) and `PROGRESS.md`.
   - Do NOT recursively scan `node_modules`, `.next`, `dist`, or unrelated folders.
   - If `rtk` is available, prefix verbose shell commands with `rtk` (e.g., `rtk git status`, `rtk npm test`).
   - Output concise, diff-focused explanations—no filler intros, no restating files you just read.
3. **One Phase at a Time:** Complete ONLY the requested Build Phase in `BUILD_PHASE.md`. Do not jump ahead or refactor unrelated phases.
4. **Zero-Tolerance End-of-Phase Audit:**
   - Before declaring a phase finished, read `docs/AUDIT_CHECKLIST.md` and cross-check every single applicable rule against the files you created or modified.
   - Run automated checks (`npx tsc --noEmit ; npm run lint ; npx impeccable detect src/` when UI files changed).
   - **If even ONE guideline is violated, fix it immediately and re-verify before reporting completion.**
5. **Fresh-Chat Handoff Discipline:**
   - At the end of every phase, update `PROGRESS.md` (max 5 bullet lines for the phase: files changed, verification results, gotchas, next phase).
   - Leave the repository clean, building, and ready for the user's manual `git commit`.
6. **Up-to-Date Docs Only:** When using Next.js App Router, Drizzle, Redis, or Playwright APIs, verify signatures via Context7 (`ctx7`) or `docs/api/` instead of guessing deprecated patterns.
7. **EU Package Travel Directive Boundary:** OnCrumbs is strictly a **referral metasearch engine**. Never build checkout forms, cart systems, payment processing, or language implying OnCrumbs sells combined travel packages. Always hand off to independent flight and hotel partners.