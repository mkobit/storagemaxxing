# Store tests (`packages/store/test`)

## Overview

Integration, selector, serialization, installation-constraint, and monorepo architecture-governance tests for `@storagemaxxing/store`.

## Interface

- `apply-space-strategy.test.ts` — Tests `applyStrategyInState` target space updates and shared-template constraint mirroring (no module exports).
- `golden-path.test.ts` — Tests `selectPackedLayout`, `selectPackingResultsBySpace`, unresolved/missing-template states, and aggregate BOM derivation (no module exports).
- `journeys/` — One short user story for each core feature, through the public store and the commands only. `journeys/steps.ts` has the shared steps in the words of the domain model. To run only these: `bun test packages/store/test/journeys`.
- `layout-installation-constraints.test.ts` — Tests `isBinInstallationAllowed`, `noDrill`/`railPresent` pre-pack filtering, and `maxWeightLbs` overflow reporting (no module exports).
- `options-mode-strategies.test.ts` — Tests `selectOptionsModeStrategies` across `akromils`, `gridfinity`, `opengrid`, and `schaller` (no module exports).
- `package-manifest.test.ts` — Enforces D6 `AGENTS.md` `ts-exports` and `## Import Rules` parity against `packageImports.ts` and D7 cross-layer export-name uniqueness across all workspace packages (no module exports).
- `plan-fixtures.ts` — A fake browser database, deterministic IDs and clock, and direct access to the records for the `plan-*` tests and the journeys.
- `plan-import.test.ts` — Tests each import option for save files and shared plans.
- `plan-persistence.test.ts` — Tests saves, loads, event records, failures, unreadable plans, two tabs, and the data of the old app, with `fake-indexeddb`.
- `plan-store.test.ts` — Tests the actions and the state of the open plan.
- `plan-views.test.ts` — Tests that the views equal the pure functions, and the result cache.
- `sketch-serialization.test.ts` — Tests `serializeSketch` and `parseSketch` round-trips and malformed/invalid input rejection (no module exports).
- `store.test.ts` — Tests `updateConstraintInState`, `removeConstraintFromState`, and `setTemplateDrillableInState` idempotency (no module exports).

## Invariants

- Each package must keep `packages/<pkg>/src/AGENTS.md` `ts-exports` and `## Import Rules` synchronized with actual source exports and `packageImports.ts`, with zero cross-package non-`*Schema` identifier collisions.
- Pure state helpers keep `constraintsBySpace[templateId]` synchronized with `space.constraints`, isolate `system` changes to target spaces, filter disallowed `drill`/`rail` bins without spurious failures, and emit `weightOverflow` only when placed weight exceeds `maxWeightLbs`.
- A journey checks what a user sees: bins, left-over parts, a refusal with its reason, and what to buy. It does not check internal data. A step makes a command or reads a result, and the assertion stays in the journey.

## Side effects

- `package-manifest.test.ts` synchronously reads repository files via `node:fs` (`readdirSync`, `readFileSync`) across `packages/*/src`, `packages/*/src/AGENTS.md`, and root `eslint.config.ts`.
- The `plan-*` tests and the journeys use an in-memory `fake-indexeddb` factory and no global IndexedDB. The other test files have no IndexedDB access.

## Verification

- Run: `bun test packages/store/test`
