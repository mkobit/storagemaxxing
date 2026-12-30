# Web end-to-end tests (`apps/web/e2e`)

## Overview

`Bun.WebView` end-to-end test suite verifying user journeys, 2D/wireframe canvas rendering, persistence, theme/typography tokens, and installation-constraint fixtures.

## Interface

- `[akromils-bin-selection.spec.ts]` Verifies Akro-Mils packing invalidation/recovery and `create-space-system` catalog filtering.
- `[bom-panel.spec.ts]` Verifies `bom-panel` renders non-`none` `backdrop-filter` in light and dark themes.
- `[catalog-bin-colors.spec.ts]` Verifies added Gridfinity bins render distinct palette colors (`#4e79a7`, `#f28e2b`) within canvas viewport bounds.
- `[constraint-edit-refresh.spec.ts]` Verifies editing `Min:` counts and swapping bins immediately refreshes canvas output and validity badges.
- `[constraint-editor-panel.spec.ts]` Verifies `constraint-editor-panel` `backdrop-filter`, non-zero Schaller label widths, and grid accessory additions.
- `[golden-path.spec.ts]` Verifies `GoldenPathSetup` presets, mode switching (`partial` to `valid`), IndexedDB persistence across reload, and JSON sketch export/import.
- `[installation-constraints.spec.ts]` Verifies `drillable-toggle` defaults and two `@drill-fixture` scenarios blocking/removing `test-drill-bin` under `noDrill`.
- `[journey-*.spec.ts]` Verify the parts of [the user journeys](../../../docs/user-journeys.md) that the app can do (1, 2, 3, 5, 6), by role, accessible name, and visible text only. Journey 4 has no test, because the app has no zones.
- `[journey-planner-drag.spec.ts]` Verifies the new planner at `?planner` with a mouse and with touch: an overlap stays and the user corrects it, a bin goes out of a drawer and into another one, and the result is there after a reload.
- `[journey-steps.ts]` Shared steps for the journey tests.
- `[multi-space-bom.spec.ts]` Verifies aggregated multi-space BOM quantities across two Gridfinity drawers.
- `[multi-space-round-trip.spec.ts]` Verifies multi-space IndexedDB reload persistence and JSON export/import round-trip.
- `[options-mode.spec.ts]` Verifies Options Mode empty state, four neutral system cards without winner badges, and `select-and-customize` strategy application.
- `[smoke.spec.ts]` Verifies root route `/` renders `toolbar` and `mode-select`.
- `[space-manager.spec.ts]` Verifies canvas grid stroke aspect ratios (`#666666`) and switching between active spaces.
- `[theme.spec.ts]` Verifies `theme-toggle` persistence across reload and fallback on corrupted `localStorage`.
- `[typography.spec.ts]` Verifies `Outfit` heading and `Inter` control font families.
- `[visual.spec.ts]` Verifies visual regression baselines across default light/dark workspace, packed Gridfinity drawer, Options Mode cards, and BOM panel.
- `[wireframe-toggle.spec.ts]` Verifies `wireframe-toggle` `aria-pressed` transitions preserve canvas visibility and `"valid"` status.
- `[workshop-drawer-planning.spec.ts]` Verifies creating a `14x10x2` Gridfinity drawer and adding multiple bins to a `"valid"` layout.
- Subdirectories:
  - [E2E fixtures](./fixtures/README.md) — Synthetic `test-drill-bin` catalog module alias activated by `E2E_DRILL_FIXTURE=true`.

## Invariants

- `apps/web/bunfig.e2e.toml` configures `bun test` with `preload = []` and `timeout = 30000`.
- `apps/web/e2e/webview-test.ts` lazily builds and serves static production bundles in-process on `127.0.0.1:0` via `web-server.ts` (`getDefaultBaseUrl()` and `getDrillFixtureBaseUrl()` with `E2E_DRILL_FIXTURE: "true"`), and closes all `Bun.WebView` instances and servers on process exit.
- Specs are typechecked by `apps/web/tsconfig.json`, ESLint-ignored in `eslint.config.ts`, and excluded from root `bun test` (`bunfig.toml` sets `root = "packages"`).

## Side effects

- Builds static production bundles into isolated temp directories via `web-server.ts`, serves them in-process via `Bun.serve` on `127.0.0.1:0`, launches headless Chromium via `Bun.WebView`, and mutates DOM, canvas pixels, IndexedDB (`storagemaxxing-db`), and `localStorage` (`storagemaxxing-theme`).
- Triggers browser downloads (`storagemaxxing-sketch.json`) and uploads, and writes PNG baselines under `apps/web/e2e/visual.spec.ts-snapshots/` when `UPDATE_SNAPSHOTS=1` is set.

## Verification

- Run: `bun run --filter @storagemaxxing/web test:e2e`
- Run: `bun run sbx:test:e2e`
- Update visual baselines (Linux): `UPDATE_SNAPSHOTS=1 bun run --filter @storagemaxxing/web test:e2e -- visual.spec.ts`
