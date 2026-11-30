# Web App | Agent Guide

This file extends the root `AGENTS.md` with `apps/web`-specific conventions.

## 👁 Visual inspection

Before and after any UI change, capture the current state so you can see what you're building against.

**Prerequisites (one-time setup):**

```bash
bun run --filter @storagemaxxing/web playwright:install
```

**Capture a screenshot:**

```bash
bun run screenshot                            # builds and serves an isolated dist/ and captures /
bun run screenshot -- --all                   # captures all recipes in scripts/screenshot-recipes.ts
bun run screenshot -- --recipe=options-mode   # drives app state to a named UI, then captures
bun run screenshot -- --url=http://localhost:5173/ # attaches to an already-running dev server
bun run audit:walkthrough                     # runs the 7-step desktop + mobile UX walkthrough
```

Output: `.screenshots/latest.png` (single capture) or `.screenshots/<recipe>.png` (`--all`) at workspace root; walkthrough captures and `walkthrough-report.json` are written to `apps/web/.screenshots/audit/walkthrough/`.
Read these files to verify visual state — they show what the UI renders.

**Recipes:** a recipe drives the app to a specific UI state (e.g. a component reachable only after creating a space and adding a bin) before capturing, so a single-component visual check doesn't require hand-writing a one-off Playwright script.
Recipes live in `scripts/screenshot-recipes.ts`; run with an unknown `--recipe=` name to print the current list.
Add a new recipe there — not a fresh throwaway script — when a future check needs to reach a state not already covered.

**Rules:**

- By default, `bun run screenshot` and `bun run audit:walkthrough` build into an isolated temp directory and serve it in-process via `Bun.serve`, avoiding stale Vite dev-server caches. Only pass `--url=http://localhost:5173` if you just started a fresh `bun run dev`.
- Always take a screenshot or walkthrough before starting UI work (baseline) and after (verify).
- `.screenshots/` is gitignored — these are ephemeral dev-time files.
- Timestamped copies are saved for single-page/recipe captures (`--all` writes `.screenshots/<recipe>.png` only).
- Always run `bun x modern-web-guidance` locally instead of `npx -y modern-web-guidance@latest`, and ignore `as any` snippets in upstream guides (`eslint.config.ts` forbids `any` and type assertions).
- Use `bun run screenshot` / `bun run test:e2e` (this project's own `@playwright/test` + bun setup) for in-browser verification. Reach for a generic testing skill's own scripting pattern only if this project's tooling can't do the job — a generic skill's Python-based Playwright path isn't installed here and won't run.
- `LayoutCanvas` renders a fixed `800×600` `<canvas>` using `computeViewportFit` (or tall scroll containers), so a plain `page.screenshot()` without `fullPage: true` — or any default-viewport screenshot from a generic tool — can silently crop content. `bun run screenshot` already passes `fullPage: true` and isn't affected; for element-level checks, `page.locator("canvas").screenshot()` captures the canvas bounds directly.

## Scripts

- `bun run dev` — start Vite dev server on port 5173
- `bun run build` — production build to `dist/`
- `bun run test` — bun test unit tests (happy-dom)
- `bun run test:e2e` — Playwright end-to-end tests (builds and previews both app variants automatically)
- `bun run screenshot [route] [--recipe=<name>] [--all] [--url=<url>]` — capture UI screenshot(s) to `.screenshots/`
- `bun run audit:walkthrough` — run 7-step desktop + mobile UX walkthrough audit
- `bun run check:ui` — run typecheck, lint, unit tests, `check-stories`, `test:e2e`, and `audit:walkthrough`
- `bun run typecheck` — TypeScript type check

## Architecture

- Entry: `src/index.tsx`
- App shell: `src/ui/App.tsx`
- Store: `@storagemaxxing/store` (Zustand + IndexedDB persistence)
- Styling: Tailwind CSS v4
- The app shows `Loading...` until the Zustand store finishes hydrating from IndexedDB — this is expected.
