# Historical records (`docs/jules`)

## Overview

Grid constraints, architecture decisions, and follow-up evaluations from the early design of the packing engine.
The directory keeps its old name so that existing links stay valid.

## Subdirectories & boundaries

- `decisions`: [./decisions/README.md](./decisions/README.md) — Architecture decision records (`001-two-layer-packing-engine.md`).
- `follow-ups`: [./follow-ups/README.md](./follow-ups/README.md) — Technical evaluation memos (`001-or-tools-migration.md`).

## Interface

- `constraints.md` — Documents Gridfinity (`42mm`) and openGrid (`28mm`) dimensions and the `84mm` common multiple (§1, still valid; `packages/catalog` cites §1.2 as provenance), plus access orientation rules (§2, superseded) and planned GLPK.js Layer 2 solver constraints (§3, superseded).

## Invariants

- [domain-model.md](../domain-model.md), [user-journeys.md](../user-journeys.md), and `docs/core-architecture.md` are the current source of truth.
- These records are historical. Their architecture details differ in places from the current design and codebase.
- `constraints.md` §1 grid standards remain valid. `constraints.md` §§2–3 are superseded by the flat-surface focus and deferred solver work (`theme:solver`).
- `constraints.md` §3 describes a GLPK.js Layer 2 solver; the current codebase uses OR-Tools CP-SAT WASM.

## Side effects

- None; static Markdown documentation.

## Verification

- Run: `bun run format:check`
