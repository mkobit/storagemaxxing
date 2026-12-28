# Documentation (`docs`)

## Overview

Product requirements drafts, UX briefs, user journeys, adjacent-project notes, architecture decision records, and evidence-backed research reports.

## Subdirectories & boundaries

- `jules`: [./jules/README.md](./jules/README.md) — Grid constraints, architecture decisions, and technical follow-ups.
- `research`: [./research/README.md](./research/README.md) — Non-binding, evidence-backed research reports paired with executable probe tests in `packages/*/src/`.

## Interface

- `2026-04-13-PRD.md` — Draft v0.5 Product Requirements Document covering personas, data model, vendor catalogs, space modeler, two-layer packing, Options Mode, and roadmap.
- `2026-04-13-ux-flows-v1.md` — First-draft UI brief outlining the five-screen hierarchy, live-reactive interactions, validity states, BOM export formats, and dark-theme density rules.
- `adjacent-projects.md` — Running list of adjacent shop and storage layout projects (`Shopspec`, `Sawdust`).
- `user-journeys.md` — The wanted product: role, visible words, five journeys, and milestones.
- `domain-model.md` — The terms for code, beads, and design documents, and how they relate.
- `core-architecture.md` — The packages of the planning core, their layers, and their limits.
- `feature-map.md` — The boundary and importance of each feature set, and the objects and actions in the UI.
- `ui-inventory.md` — Each part of the UI of the current app, its purpose, and its problems.

## Invariants

- `2026-04-13-PRD.md` and `2026-04-13-ux-flows-v1.md` are historical April 2026 drafts that predate the IndexedDB store (`storagemaxxing-db`), light/dark theme toggle, unified `BinSpec` union on `kind`, and OR-Tools CP-SAT WASM solver.
- `user-journeys.md` describes the wanted product. The specs in `apps/web/e2e/` cover the current app and do not map 1:1 to its journeys.

## Side effects

- None; static Markdown documentation.

## Verification

- Run: `bun run format:check`
