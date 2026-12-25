# Web scripts

## Overview

Contains standalone Bun and `Bun.WebView` CLI scripts and helpers for `apps/web`, covering Storybook console and WCAG accessibility verification, UI audits, Cloudflare Workers PR preview comment management, and automated UI screenshot capture.

## Interface

- `[audit-ui.ts:CLI]` CLI entrypoint (`import.meta.main`); accepts optional `--help`, `--url=<url>` / `--url <url>`, and `--walkthrough`, otherwise builds `apps/web` into an isolated temp directory and serves it in-process on `127.0.0.1:0` via `web-server.ts`. Without `--walkthrough`, checks `desktop` (`1280x800`) and `mobile` (`390x844`) viewports for horizontal overflow, console/page errors, and `WCAG_TAGS` via `axe-core` (`WebViewPage.runAxe`), and writes `apps/web/.screenshots/audit/{desktop,mobile}.png` plus `report.json`. With `--walkthrough`, drives the 7-step journey (`01-empty-state` through `07-options-tab`) across both viewports in fresh `WebViewPage` instances, writes `apps/web/.screenshots/audit/walkthrough/{desktop,mobile}/*.png` plus `walkthrough-report.json`, collects non-fatal `confusionFindings[]`, and exits 1 if any step has console errors, page errors, or axe violations.
- `[audit-ui.ts:parseAuditArgs]` Exported function `(args: readonly string[]) => AuditCliArgs` parsing `--help`, `--walkthrough`, and `--url`.
- `[audit-ui.ts:evaluateConfusionFindings]` Exported function `(snapshot: LayoutMetricsSnapshot) => readonly ConfusionFinding[]` checking for zero-size controls, clipped controls, squished main pane (`< 200px`), and blank canvas on active spaces.
- `[audit-ui.ts:shouldFailWalkthrough]` Exported function `(viewports: readonly WalkthroughViewportReport[]) => boolean` returning `true` when any step has console errors, page errors, or axe violations.
- `[audit-ui.ts:buildWalkthroughReport]` Exported function `(viewports: readonly WalkthroughViewportReport[], generatedAt?: string) => WalkthroughReport` aggregating step counts and pass/fail summary.
- `[web-server.ts:parseUrlArg]` Exported function `(args: readonly string[]) => string | undefined` parsing `--url=<url>` or `--url <url>`.
- `[web-server.ts:createStaticSpaHandler]` Exported function `(distDir: string, createResponse?: ResponseFactory) => (req: Request) => Promise<Response>` serving static assets with path-traversal protection and SPA fallback to `index.html`.
- `[web-server.ts:startStaticSpaServer]` Exported function `(distDir: string) => Server` starting an in-process `Bun.serve` static SPA server on `127.0.0.1:0`.
- `[web-server.ts:buildAndServeDist]` Exported function `(options?: BuildDistOptions) => Promise<ServedDist>` building `apps/web` into an isolated temp directory with `AbortSignal.timeout` and process-group cleanup, then serving it via `Bun.serve`.
- `[check-stories.ts:CLI]` Standalone script with no exports; builds static Storybook (or reads `STORYBOOK_STATIC_DIR`), serves it in-process on `127.0.0.1:0`, and checks `THEMES` (`"light"`, `"dark"`) in parallel (`CHECK_STORIES_CONCURRENCY`, default `min(4, availableParallelism())`) against `WCAG_TAGS` (`"wcag2a"`, `"wcag2aa"`, `"wcag21a"`, `"wcag21aa"`).
- `[comment-pr-preview.ts:COMMENT_MARKER]` Exported string constant `"<!-- cloudflare-preview-deployment -->"`.
- `[comment-pr-preview.ts:DeployOutputEntry]` Exported interface `{ type?: string; targets?: readonly string[]; url?: string; worker_name?: string }`.
- `[comment-pr-preview.ts:CommentOptions]` Exported interface `{ repo: string; prNumber: number; token: string; body: string; updateOnly?: boolean; fetchFn?: typeof fetch }`.
- `[comment-pr-preview.ts:extractPreviewUrl]` Exported function `(outputContent: string, prNumber: number) => string`.
- `[comment-pr-preview.ts:formatCommentBody]` Exported function `(previewUrl: string, commitSha?: string, timestamp?: string) => string`.
- `[comment-pr-preview.ts:formatTeardownCommentBody]` Exported function `(prNumber: number, timestamp?: string) => string`.
- `[comment-pr-preview.ts:verifyUrlStatus]` Exported function `(url: string, maxAttempts?: number, delayMs?: number, fetchFn?: typeof fetch, requestTimeoutMs?: number) => Promise<void>`.
- `[comment-pr-preview.ts:postOrUpdateComment]` Exported function `(options: CommentOptions) => Promise<void>`.
- `[comment-pr-preview.ts:main]` CLI entrypoint (`import.meta.main`) accepting `--pr`, `--repo`, `--commit`, `--output-file`, `--preview-url`, `--teardown`, `--dry-run`, and `--skip-verify` flags along with `PR_NUMBER`, `GITHUB_REPOSITORY`, `GITHUB_SHA`, and `GITHUB_TOKEN` environment variables.
- `[compare.ts:CLI]` `bun run compare -- --base=<ref> [--head=<ref>] [--recipe=<name>]`; captures the recipes of this checkout against both versions and writes `.screenshots/compare/report.md` in the repo root. `--head` defaults to the working tree.
- `[compare.ts:parseCompareArgs]` Exported function `(args: readonly string[]) => CompareArgs`.
- `[compare.ts:runCompare]` Exported function `(args: CompareArgs, deps?: CompareDeps) => Promise<void>`; `CompareDeps` replaces the builds, browser, output directory, and log in tests.
- `[compare.ts:formatReport]` Exported function `(labels, items: readonly RecipeComparison[]) => string` returning the Markdown report, with the recipes that differ first.
- `[screenshot-recipes.ts:listRecipeNames]` Exported function `() => readonly string[]` returning all recipe names (`"empty-state"`, `"constraint-row"`, `"accessory-constraint"`, `"bin-sizes"`, `"options-mode"`, `"bom-panel"`, and `"mobile-layout"`).
- `[screenshot-recipes.ts:resolveRecipe]` Exported function `(name: string) => ScreenshotRecipe` returning a recipe or throwing if unknown.
- `[screenshot-recipes.ts:resolveRecipeViewport]` Exported function `(recipe?: ScreenshotRecipe) => ViewportSize` returning `recipe.viewport` or `DEFAULT_VIEWPORT` (`1280x800`).
- `[screenshot.ts:parseScreenshotArgs]` Exported function `(args: readonly string[]) => ScreenshotCliArgs` parsing `--help`, `--list-recipes`, `--all`, `--recipe <name>` / `--recipe=<name>`, `--url <url>` / `--url=<url>`, and positional `[route]` (default `"/"`).
- `[screenshot.ts:CLI]` CLI entrypoint (`import.meta.main`); prints usage for `--help` or recipe names for `--list-recipes`, otherwise builds and serves `dist` via `web-server.ts` (or uses `--url`), runs each recipe in a fresh `BrowserContext` after `document.fonts.ready` and 2x `requestAnimationFrame` settle, writes `../../..` (repo root) `.screenshots/<recipe>.png` for `--all` or `.screenshots/latest.png` + timestamped copy for single capture.

## Invariants

- `[audit-ui.ts:buildAndServeDist]` Throws if `vite build` exits non-zero or exceeds `DEFAULT_BUILD_TIMEOUT_MS` (`120_000` ms); `[audit-ui.ts:page]` requires `[data-testid="toolbar"]` within `PAGE_TIMEOUT_MS` (`15_000` ms).
- `[check-stories.ts:buildStaticStorybook]` Throws if `bunx storybook build --quiet` exits non-zero or exceeds `BUILD_TIMEOUT_MS` (`120_000` ms); `[check-stories.ts:checkStory]` times out after `STORY_TIMEOUT_MS` (`10_000` ms) and treats `"errored"` Storybook render phases as errors alongside console/page errors.
- `[check-stories.ts:storyIds]` Throws if `storyIds.length === 0`; sets `process.exitCode = 1` if `allErrors.length > 0` or `allViolations.length > 0`.
- `[comment-pr-preview.ts:main]` Exits with code 1 if `--pr` or `PR_NUMBER` is missing or parses as `NaN`.
- `[comment-pr-preview.ts:extractPreviewUrl]` Throws if no `workers.dev` or `http` URL is found in Wrangler JSON lines or regex match.
- `[comment-pr-preview.ts:verifyUrlStatus]` Throws if the preview URL does not return HTTP 200 within `maxAttempts` (default 30, 2000 ms delay, 5000 ms timeout).
- `[comment-pr-preview.ts:postOrUpdateComment]` Throws if a GitHub API list, update, or create response is not ok; skips comment creation when `updateOnly` is true and no `COMMENT_MARKER` comment exists.
- `[screenshot.ts:parseScreenshotArgs]` Throws if `--recipe=<name>` is unknown or if `--all` is combined with `--recipe=<name>`.
- `[screenshot.ts:runCli]` Requires `[data-testid="toolbar"]` within `PAGE_TIMEOUT_MS` (`15_000` ms) and enforces `OVERALL_TIMEOUT_MS` (`180_000` ms).

## Side effects

- `[compare.ts:runCompare]` Creates a temporary detached worktree in `.worktrees/` for each ref, runs `bun install --frozen-lockfile` there, and removes it at the end. Deletes and writes again `.screenshots/compare/`. Exits 1 if a recipe fails on the head; a recipe that fails only on the base is shown in the report.
- `[audit-ui.ts:audit]` Builds `apps/web` into a temp directory and serves static files via `web-server.ts` stopped in `finally` (unless `--url` is passed), launches headless Chromium across `desktop` and `mobile` viewports, creates `apps/web/.screenshots/audit/` (or `apps/web/.screenshots/audit/walkthrough/{desktop,mobile}/` with `--walkthrough`), and writes `desktop.png`, `mobile.png`, and `report.json` (or `walkthrough/<viewport>/<step>.png` and `walkthrough-report.json` with `--walkthrough`).
- `[check-stories.ts:storybook]` Spawns `bunx storybook build --quiet` into `apps/web/storybook-static` (unless `STORYBOOK_STATIC_DIR` is set), serves static files and `/__axe.js` via `Bun.serve` stopped in `finally`, launches headless Chromium across concurrent `WebViewPage` instances with `a11y.manual:!true`, writes to stdout/stderr, and sets `process.exitCode`.
- `[comment-pr-preview.ts:main]` Reads `--output-file` from disk via `node:fs` `readFileSync`; sends HTTP `GET` requests to the preview URL (`verifyUrlStatus`) and `GET`/`PATCH`/`POST` requests to `https://api.github.com/repos/...` (`postOrUpdateComment`); logs to console and may call `process.exit(1)`.
- `[screenshot.ts:screenshot]` Creates `../../..` (repo root) `.screenshots` (`mkdirSync` recursive); builds and serves `apps/web` via `web-server.ts` (unless `--url` is passed); launches headless Chromium with a fresh `WebViewPage` per recipe; writes `.screenshots/<recipe>.png` for `--all` or `.screenshots/latest.png` + `<timestamp>.png` for single capture; closes browser and stops server in `finally`.
- `[screenshot-recipes.ts:SCREENSHOT_RECIPES]` Mutates `WebViewPage` UI state by filling inputs, selecting options, and clicking buttons on the running web app.

## Verification

- Run: `bun run --filter @storagemaxxing/web test`
