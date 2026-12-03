# Web app (`@storagemaxxing/web`)

## Overview

Configures the `@storagemaxxing/web` React and Vite frontend package, including workspace source aliases, TypeScript, Bun test preload, `Bun.WebView` end-to-end test configuration, Cloudflare Wrangler deployment, and the HTML entry point.

## Interface

- `[package.json:name]` `@storagemaxxing/web` (`private: true`, `type: "module"`).
- `[package.json:scripts]` `audit:ui` (`bun scripts/audit-ui.ts`), `build` (`vite build`), `build-storybook` (`storybook build`), `check-stories` (`bun scripts/check-stories.ts`), `deploy` (`wrangler deploy`), `dev` (`vite`), `preview` (`vite preview`), `preview:comment` (`bun scripts/comment-pr-preview.ts`), `preview:deploy` (`wrangler deploy`), `preview:sweep` (`bun scripts/sweep-pr-previews.ts`), `preview:teardown` (`bun scripts/teardown-pr-preview.ts`), `screenshot` (`bun scripts/screenshot.ts`), `storybook` (`storybook dev -p 6006`), `test` (`bun test src scripts`), `test:e2e` (`bun --config=bunfig.e2e.toml test --timeout 30000 e2e`), `test:watch` (`bun test --watch src`), `typecheck` (`tsc --noEmit`).
- `[index.html:root]` Mounts `#root` and loads module `/src/index.tsx`.
- `[vite.config.ts:resolve.alias]` Maps `@storagemaxxing/catalog/lookup` (to `e2e/fixtures/catalogWithDrillFixture.ts` when `E2E_DRILL_FIXTURE === "true"`, else `../../packages/catalog/src/lookup.ts`) and `@storagemaxxing/{geometry,catalog,packer,store,assembly}` to `../../packages/*/src`.
- `[vite.config.ts:server]` Listens on `localhost` at `Number(process.env.PORT ?? 5173)` and builds to `outDir: "dist"`.
- `[bunfig.e2e.toml:test]` Configures `bun test` for `./e2e` with `preload = []` and `timeout = 30000` (`e2e/webview-test.ts` builds and serves default and `E2E_DRILL_FIXTURE=true` bundles via `scripts/web-server.ts`).
- `[wrangler.jsonc:name]` `storagemaxxing-web` with `assets.directory` `"./dist"` and `compatibility_date` `"2026-08-11"`.
- `[wrangler.toml:name]` `storagemaxxing` with `pages_build_output_dir` `"dist"` and `compatibility_date` `"2024-05-15"`.
- Subdirectories:
  - [Storybook config](./.storybook/README.md) — Storybook React/Vite config, accessibility addon, and deterministic light/dark theme decorator.
  - [End-to-end tests](./e2e/README.md) — `Bun.WebView` specs covering user journeys, canvas rendering, persistence, and installation-constraint fixtures.
  - [Web scripts](./scripts/README.md) — Standalone Bun and `Bun.WebView` CLI scripts for Storybook checks, UI audits, PR preview comments, and screenshots.
  - [Web source](./src/README.md) — Application entrypoint, React UI, and CP-SAT solver Web Worker.

## Invariants

- `[vite.config.ts:server.strictPort]` `strictPort: true` fails if the target port is unavailable.
- `[vite.config.ts:resolve.dedupe]` Deduplicates `react` and `react-dom`.
- `[vite.config.ts:build.emptyOutDir]` `emptyOutDir: true` empties `dist` on build.
- `[tsconfig.json:compilerOptions.strict]` `strict: true`, `checkJs: true`, `isolatedModules: true`, `noEmit: true`.
- `[bunfig.e2e.toml:test]` Disables the happy-dom preload (`preload = []`) so e2e tests drive real `Bun.WebView` browser instances.
- `[bunfig.toml:test.preload]` Preloads `["./src/test-setup.ts"]` for `bun test` and excludes `scripts/webview-page.ts` from unit test coverage thresholds.

## Side effects

- `[index.html:script]` Inline IIFE reads `window.localStorage.getItem("storagemaxxing-theme")` and `window.matchMedia("(prefers-color-scheme: dark)")` and mutates `document.documentElement.classList.add("dark")` before first paint (ignoring thrown errors).
- `[e2e/webview-test.ts:getDefaultBaseUrl]` Lazily builds and serves static production bundles in-process on `127.0.0.1:0` (and `getDrillFixtureBaseUrl` builds with `E2E_DRILL_FIXTURE: "true"`).

## Verification

- Run: `bun run --filter @storagemaxxing/web test`

## Local browser UX review

Run the theme persistence check from the repository root.

```sh
bun run test:ux
bun run test:ux observe
bun run test:ux review
```

Automatic mode runs the check with headless Bun.WebView.
Observe mode runs the same check, prints progress, and saves screenshots.
For the full desktop and mobile journey, use `bun run audit:walkthrough`.

Review mode opens a visible Chrome or Chromium window and pauses after changing the workspace theme.
Enter `approve` in the terminal to check that the theme persists after a reload.
Enter `reject` to end the run with a failure while keeping the checkpoint screenshot and browser trace.
The checkpoint waits up to five minutes for a decision.

Use an installed Chrome browser and a graphical desktop for review mode.
Set `BUN_CHROME_PATH` to the browser executable to choose a different Chrome or Chromium build in any mode.
Each run serves a new local build on loopback and starts with separate browser data.
Results are saved under `apps/web/.screenshots/ux/`.
