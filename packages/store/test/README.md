# Store tests (`packages/store/test`)

## Overview

Integration, selector, serialization, installation-constraint, and monorepo architecture-governance tests for `@storagemaxxing/store`.

## Interface

- `apply-space-strategy.test.ts` — Tests `applyStrategyInState` target space updates and shared-template constraint mirroring (no module exports).
- `chest-journey.test.ts` — Plans a chest of three drawers from an empty project to a saved plan, through the public store only.
- `golden-path.test.ts` — Tests `selectPackedLayout`, `selectPackingResultsBySpace`, unresolved/missing-template states, and aggregate BOM derivation (no module exports).
- `layout-installation-constraints.test.ts` — Tests `isBinInstallationAllowed`, `noDrill`/`railPresent` pre-pack filtering, and `maxWeightLbs` overflow reporting (no module exports).
- `options-mode-strategies.test.ts` — Tests `selectOptionsModeStrategies` across `akromils`, `gridfinity`, `opengrid`, and `schaller` (no module exports).
- `package-manifest.test.ts` — Enforces D6 `AGENTS.md` `ts-exports` and `## Import Rules` parity against `packageImports.ts` and D7 cross-layer export-name uniqueness across all workspace packages (no module exports).
- `plan-fixtures.ts` — A fake browser database, deterministic IDs and clock, and direct access to the records for the `plan-*` tests.
- `plan-import.test.ts` — Tests each import option for save files and shared plans.
- `plan-persistence.test.ts` — Tests saves, loads, event records, failures, unreadable plans, two tabs, and the data of the old app, with `fake-indexeddb`.
- `plan-store.test.ts` — Tests the actions and the state of the open plan.
- `plan-views.test.ts` — Tests that the views equal the pure functions, and the result cache.
- `sketch-serialization.test.ts` — Tests `serializeSketch` and `parseSketch` round-trips and malformed/invalid input rejection (no module exports).
- `store.test.ts` — Tests `updateConstraintInState`, `removeConstraintFromState`, and `setTemplateDrillableInState` idempotency (no module exports).

## Invariants

- Each package must keep `packages/<pkg>/src/AGENTS.md` `ts-exports` and `## Import Rules` synchronized with actual source exports and `packageImports.ts`, with zero cross-package non-`*Schema` identifier collisions.
- Pure state helpers keep `constraintsBySpace[templateId]` synchronized with `space.constraints`, isolate `system` changes to target spaces, filter disallowed `drill`/`rail` bins without spurious failures, and emit `weightOverflow` only when placed weight exceeds `maxWeightLbs`.

## Side effects

- `package-manifest.test.ts` synchronously reads repository files via `node:fs` (`readdirSync`, `readFileSync`) across `packages/*/src`, `packages/*/src/AGENTS.md`, and root `eslint.config.ts`.
- The `plan-*` tests use an in-memory `fake-indexeddb` factory and no global IndexedDB. The other test files have no IndexedDB access.

## Verification

- Run: `bun test packages/store/test`
