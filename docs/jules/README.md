# Historical records (`docs/jules`)

## Overview

Grid constraints, architecture decisions, and follow-up evaluations from the early design of the packing engine.
The directory keeps its old name so that existing links stay valid.

## Subdirectories & boundaries

- `decisions`: [./decisions/README.md](./decisions/README.md) — Architecture decision records (`001-two-layer-packing-engine.md`).
- `follow-ups`: [./follow-ups/README.md](./follow-ups/README.md) — Technical evaluation memos (`001-or-tools-migration.md`).

## Interface

- `constraints.md` — Documents Gridfinity (`42mm`) and openGrid (`28mm`) dimensions, the `84mm` common multiple, access orientation rules, and planned Layer 2 solver constraints. `packages/catalog` cites section 1.2 as provenance.

## Invariants

- These records are historical. Their architecture details differ in places from the current codebase.
- `constraints.md` describes a GLPK.js Layer 2 solver; the current codebase uses OR-Tools CP-SAT WASM.

## Side effects

- None; static Markdown documentation.

## Verification

- Run: `bun run format:check`
