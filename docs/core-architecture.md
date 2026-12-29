# Core architecture

## Status

This document defines the core package architecture for `sm-nagj.2`.
It turns [domain-model.md](./domain-model.md), [user-journeys.md](./user-journeys.md), the event history decisions (`sm-nagj.4`), the catalog research (`sm-34xl.1`), and the model spike findings (`sm-nagj.6`) into one build plan.
The owner approved it on 2026-12-26 (#610). Read [the corrections after the term review](#corrections-after-the-term-review) and [the corrections after the design review](#corrections-after-the-design-review) before you use a package section.

## Approved decisions (`sm-nagj.4`)

| Topic                   | Decision                                                                                           | Reason                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Saved state             | Save the current plan snapshot and the event list together                                         | Loading reads the snapshot directly, so an old event schema never breaks a saved plan                |
| Undo model              | Linear undo and redo. A new change drops the undone tail                                           | Simple to reason about and matches user expectations for MVP                                         |
| History limit           | Cap saved history at 200 events                                                                    | Bounds storage size while keeping rich session history                                               |
| Undo payload            | Each `Event` carries a compact `{ before, after }` snapshot-delta on affected slices               | `undo`, `redo`, and `jumpToEvent` work deterministically after reload without replaying from event 0 |
| Future tree history     | Keep unique event IDs and a `parentId` field on each event                                         | Leaves the schema ready for tree history later without building branching UI now                     |
| Local persistence (MVP) | Use IndexedDB or local storage instead of browser history                                          | Avoids coupling plan undo to browser navigation                                                      |
| Share links             | Carry the current plan only (no event history)                                                     | Keeps share URLs short enough for phones and messaging apps                                          |
| Future sync             | Add a follow-up research bead for IndexedDB and user-keyed server-side sync/storage in Milestone 4 | Supports phone-to-desktop sync and saved versions after MVP                                          |

## Package architecture and layered DAG (`sm-nagj.2`)

The core uses eight packages arranged in six layers.
Each package can import only from packages in lower layers.
Packages in the same layer do not import from each other and can be built in parallel.
`packageImports.ts` lists the imports that each package can use, and `eslint.config.ts` enforces that list.

```mermaid
flowchart TD
  L1["Layer 1: packages/geometry"]
  L2["Layer 2: packages/domain"]
  L3a["Layer 3: packages/catalog"]
  L3b["Layer 3: packages/project-file"]
  L4a["Layer 4: packages/fill"]
  L4b["Layer 4: packages/bom"]
  L5["Layer 5: packages/commands"]
  L6["Layer 6: packages/store"]

  L2 --> L1
  L3a --> L2
  L3a --> L1
  L3b --> L2
  L3b --> L1
  L4a --> L3a
  L4a --> L2
  L4a --> L1
  L4b --> L3a
  L4b --> L2
  L4b --> L1
  L5 --> L4a
  L5 --> L3a
  L5 --> L2
  L5 --> L1
  L6 --> L5
  L6 --> L4b
  L6 --> L4a
  L6 --> L3b
  L6 --> L2
```

### Layer 1: `packages/geometry`

- **Purpose:** Exact 2D spatial math with zero domain knowledge.
- **Key types and operations:**
  - Branded integer `Micrometres` length type (`1 µm`, safe JavaScript `number`, no `BigInt`). Internal math never uses floating-point numbers.
  - Accepted input rounding (`sm-nagj.6` finding 1): integer micrometres are exact for `mm`, `>= 1/8 in`, `0.02 in`, and the 3:2 openGrid/Gridfinity ratio (`84,000 µm`). Sub-eighth inch inputs accept rounding bounds of `±0.5 µm` for `1/16 in` (`1,587.5 µm`) and `±0.25 µm` for `1/32 in` (`793.75 µm`). A 2 m × 1 m desk (`2 × 10¹² µm²`) stays well inside `Number.MAX_SAFE_INTEGER`.
  - Display formatters and parsers convert between `Micrometres` and millimeters or fractional inches.
  - `Outline` discriminated union. It starts with `Rect` and stays ready for polygon outlines later (L-shaped desks, notches, beveled corners).
  - Exact interval, overlap, subtraction, and 100% space partitioning functions with deterministic strip ownership.
- **Limits:** No React, no browser APIs, no storage-system or catalog concepts.

### Layer 2: `packages/domain`

- **Purpose:** Immutable data model, invariants, and pure scope/rule resolution for the terms in [domain-model.md](./domain-model.md).
- **Key types and rules:**
  - Planning hierarchy: `Project`, `Group`, `Space`, `SpaceType`, `Zone`.
  - `Scope` discriminated union (`project` | `group` | `space` | `zone`) with nearest-scope resolution: `inner zone > zone > space > group > project`.
  - `Rule`: hard or soft rule bound to a `Scope`. Covers allowed systems, "leave open", maximum heights, and keep-at-least counts. Its `content` says what must be true. A setting of a placed part is not a rule.
  - Layout entities: `Layout`, `LayoutGrid`, `Base`, `PlacedPart`, `Connection`, `CableRoute`.
  - `LayoutGrid`: `gridId`, position, rotation, and the cells that exist. Its optional `Base` has a `partId` and the largest plate. `baseChoice` has the decision of the user about the base.
  - `PlacedPart`: discriminated union to make invalid states unrepresentable:
    - `kind: "catalog"` with `partId` and optional `params: Readonly<Record<string, Micrometres | number | string>>` for parametric parts (validated against the part schema in `packages/catalog`).
    - `kind: "custom"` with explicit `width`, `depth`, and `height` in `Micrometres` for user-defined containers without a catalog part.
    - Shared fields: mount (a cell on a grid, or a position on the space for a loose part), rotation, optional user label, and optional `partColor`.
  - Two independent colors: `sizeColor` (derived for drawing only) and `partColor` (set by the user, included in the BOM).
  - Four independent settings of a placed part: `fixedPosition` (`none`, `prefer`, or `must`), `fixedSize`, `fixedSpace`, and `keepTogether`.
  - `keepTogether` MVP semantics: `mode: "adjacent"` for a group of two or more placed parts in the same zone/space (must share an edge). If satisfying adjacency conflicts with a `fixedPosition` placed part or a blocked zone, `fill` keeps the fixed part and the zone intact and reports a constraint conflict effect.
  - `Divider`: linear wall segment geometry (`start`, `end`, `thickness`, `height`) for dividing a space.
  - `Holder`: plug clearance zone stored separately from the physical body rectangle.
  - `Connection` (two-port edge) and `CableRoute` (multi-hop path with bend radius, cable bundle diameter capacity, and typed hops: `device` | `channel` | `openSpan`).
  - `Gap`: reasons (`reserved`, `clearance`, `off-grid`, `too-small`, `free`) with strict precedence order:
    `reserved > clearance > free > off-grid > too-small`.
    Horizontal strips (`top`, `bottom`) own corner intersections so vertical strips (`left`, `right`) span only the interior height and zero area is ever double-counted.
  - `Event`: unique `id`, optional `parentId`, command name and timestamp, compact `{ before, after }` snapshot-delta of affected state slices, per-space effects, and per-constraint effects.
- **Limits:** Pure types, validation, and small invariant helpers. No packing algorithms, no catalog data, no persistence, no React, no browser APIs.

### Layer 3: `packages/catalog` and `packages/project-file` (parallel)

#### `packages/catalog`

- **Purpose:** Definitions, validation, declarative hardware rules, and license-safe built-in data for storage systems, grids, and parts.
- **Key types and rules:**
  - `System`, `Grid`, and `Part` discriminated union with five kinds: `Container`, `Base`, `Divider`, `Channel`, and `Holder`.
  - Explicit `attribution` field on `System` and `Part` (`{ author, sourceUrl, license }`) so CC BY 4.0 attribution (`sm-34xl.1`) is testable.
  - Parametric part specs with typed parameter schemas, default values, and min/max bounds. Provides the validation helper for `PlacedPart.params` from `packages/domain` (returning explicit errors on out-of-bounds values and applying defaults when omitted).
  - Explicit `clearancePerSide` field on parts and grids so every system uses one tolerance convention.
  - Declarative adjacency-hardware rules on `System` and `Part` (for example, `seamConnector` with `k - 1` per seam of `k` cells, `perimeterMount`, `wallIntersection` for T/X/L connectors) so `packages/bom` stays generic and contains no hardcoded system formulas.
  - Default store/generator links that users can override per BOM item.
  - License-safe built-in catalogs (`sm-34xl.1`). Do not copy code, SCAD, STL, meshes, or assets from:
    - `AndyLevesque/QuackWorks` / Underware 2.0 (`CC BY-NC-SA 4.0`, inconsistent snap header)
    - `pleite/Monokini` (`AGPL-3.0` and `CC BY-NC-SA 4.0`)
    - Underware for openGrid by David D (`CC BY-NC-SA 4.0`)
    - `Neutral20/underware-layout-tool` (no license)
    - `andymai/gridfinity-layout-tool` (`AGPL-3.0`)
  - openGrid core dimensions (`CC BY 4.0`, attribution required) and factual dimensions, pitches, part names, and mounting options are allowed with attribution links.
  - **Open decision (`sm-34xl.1`):** Owner must choose the default channel mounting method on openGrid tiles before filling out the Underware/openGrid catalog: (A) direct one-piece clip-on, (B) Underware 2.0 (`Grid_Size=28`) with Threaded Snap Connector, or (C) Underware 2.0 (`Grid_Size=28`) with Flat/Wood Screw/Magnet.
- **Limits:** No layout planning, no BOM totals, no React, no browser APIs.

#### `packages/project-file`

- **Purpose:** Versioned serialization, share-link encoding, and safe project import/merge.
- **Key types and rules:**
  - Versioned save schema storing `{ schemaVersion, plan, events, cursor }`, where `events` is capped at 200 items.
  - Migration functions between saved format versions. Loading reads `plan` directly and never replays `events` to reconstruct state.
  - Compact share-link encoder/decoder carrying the current `plan` only (no event history).
  - Safe import/merge helpers that return explicit options (create new project or update a targeted existing project) and never erase other saved projects.
- **Limits:** Pure functions only. No IndexedDB, no `window.location`, no React.

### Layer 4: `packages/fill` and `packages/bom` (parallel)

#### `packages/fill`

- **Purpose:** Automatic container fill around fixed parts, 100% gap classification, and layout-level system comparison.
- **Key types and rules:**
  - Respects all four independent settings of a placed part (`fixedPosition`, `fixedSize`, `fixedSpace`, `keepTogether`).
  - Treats `Holder` plug clearance zones as collision and `clearance` gap regions, not as physical part area.
  - Partitions every space into parts and gaps with `0 µm²` unexplained area using the explicit precedence order (`reserved > clearance > free > off-grid > too-small`) and horizontal-owns-corner strip partitioning.
  - Recomputes `too-small` vs `free` from the active allowed-system rules whenever rules or parts change.
  - Provides pure system-comparison helper returning per-system metrics at `space`, `group`, or `project` scope: `{ systemId, usedArea, clearanceArea, reservedArea, offGridArea, tooSmallArea, freeArea, partCount, capabilities, conflicts }`.
- **Limits:** Container fill only. Dividing (`Divider` planners) and cable routing (`Channel` / `CableRoute` planners) will live in separate planner packages later. They will share spaces, zones, grids, placed parts, and the BOM. No React, no browser APIs, no solver (`theme:solver`).

#### `packages/bom`

- **Purpose:** Deterministic BOM calculation and cost comparison rollup from layouts and catalog data.
- **Key types and rules:**
  - Always calculated on demand and never saved in the project file.
  - Aggregates at `space`, `group`, or `project` scope.
  - Preserves `partColor` on BOM items and ignores drawing-only `sizeColor`.
  - Applies user link overrides over catalog default links.
  - Evaluates declarative adjacency-hardware rules from `packages/catalog` over the plates of a base, seams, perimeters, and divider intersections (no hardcoded system formulas).
  - Tracks price status explicitly: `known`, `estimated`, or `unknown`.
  - Supports structured export data (for example CSV rows for print, buy, and cut lists).
  - Provides pure cost-summary helper (`{ scope, knownTotal, estimatedTotal, unknownItemCount, unknownPieceCount }`) to pair with `packages/fill` comparison metrics.
- **Limits:** Read-only calculation. No persistence, no React, no browser APIs.

### Layer 5: `packages/commands`

- **Purpose:** Pure command boundary for all plan changes and history navigation.
- **Key types and rules:**
  - Every state change is a plain immutable function that takes `(state, command)` and returns `{ plan, event, effects }`.
  - `effects` reports the impact on every affected space and every affected rule and setting.
  - Implements `undo`, `redo`, and `jumpToEvent` using each event's `{ before, after }` snapshot-delta over the linear history (capped at 200 events; a new command drops any undone tail).
  - Does not import `packages/bom` because BOM is read-only and never saved.
  - Single entry point shared by the web UI and, later, WebMCP tools (`sm-mol-0nyf`).
- **Limits:** No React, no browser APIs, no direct storage I/O.

### Layer 6: `packages/store`

- **Purpose:** Persistence and client state adapter wrapping `packages/commands`, `packages/project-file`, `packages/fill`, and `packages/bom`.
- **Key types and rules:**
  - Reads and writes versioned snapshots + event history to IndexedDB, in a new database that is separate from the data of the old app.
  - Never erases existing projects during import or schema migration.
  - Exposes calculated BOM, gap-classification, and system-comparison views through explicit dependencies on `packages/bom` and `packages/fill`.
- **Limits:** Only this layer (and `apps/web`) touches browser persistence APIs. No React components, no packing math.

## Resolution of spike findings (`sm-nagj.6`)

| #   | Spike finding                                                                                  | Package                                                 | Type or rule that solves it                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Sub-eighth inch fractions break integer `µm` (`1/16 in = 1,587.5 µm`, `1/32 in = 793.75 µm`)   | `packages/geometry`                                     | Accepted rounding bounds on integer `Micrometres` (`±0.5 µm` at `1/16 in`, `±0.25 µm` at `1/32 in`); safe JS `number`, no `BigInt` |
| 2   | Adjacency-derived BOM items have no schema slot                                                | `packages/catalog`, `packages/bom`                      | Declarative adjacency-hardware rules in `catalog`; generic evaluation pass in `bom`                                                |
| 3   | `Connection` cannot model multi-hop cable routes, bend radius, or bundle capacity              | `packages/domain`                                       | `CableRoute` with typed hops (`device` \| `channel` \| `openSpan`), bend radius, and bundle diameter                               |
| 4   | Parametric parts lack overrides for each placed part                                           | `packages/domain`, `packages/catalog`                   | Opaque `params` on `PlacedPart` (`kind: "catalog"`) validated against typed schema/bounds/defaults in `catalog`                    |
| 5   | `GridInstallation` references pitch only                                                       | `packages/domain`, `packages/bom`                       | Keeps `gridId`, position, and extent; adds optional tile `partId` and typed print-bed split strategy                               |
| 6   | Non-rectangular outlines break `Rect` assumptions                                              | `packages/geometry`, `packages/domain`                  | `Outline` discriminated union (`Rect` now, polygon ready) for `SpaceType`, `Area`, `Obstruction`, and `Gap`                        |
| 7   | No gap precedence; corner off-grid strips double-count                                         | `packages/geometry`, `packages/domain`, `packages/fill` | Precedence `reserved > clearance > free > off-grid > too-small` with horizontal strips owning corners                              |
| 8   | `too-small` vs `free` depends on active allowed-system rules                                   | `packages/fill`                                         | Recompute gap classification whenever allowed-system rules or available parts change                                               |
| 9   | `keepTogether` semantics are underspecified                                                    | `packages/domain`, `packages/fill`                      | MVP `mode: "adjacent"` (shared edge, 2+ placed parts); fixed placed parts and obstructions win on conflict                         |
| 10  | `Divider` is a linear wall segment, not a box                                                  | `packages/domain`, `packages/catalog`                   | `Divider` kind with segment geometry (`start`, `end`, `thickness`, `height`)                                                       |
| 11  | `Holder` plug clearance extends outside part body                                              | `packages/domain`, `packages/fill`                      | Separate `plugClearance` zone checked for collision and counted as `clearance` gap area, not part area                             |
| 12  | Catalog tolerance convention is inconsistent (`gridfinity.ts` total vs `akromils.ts` per side) | `packages/catalog`                                      | Standardize on explicit `clearancePerSide` across every catalog part and grid definition                                           |

## Corrections after the term review

The owner reviewed the terms on 2026-12-28 (sm-nagj.7, sm-nagj.8).
The [domain model](domain-model.md) has the result, and it is correct if another section of this document does not agree.
The code and the other sections use the new names. `GridInstallation` in the table of findings is now `LayoutGrid` with an optional `Base`.
The implementation plan and the audit at the end of this document are records, and they keep the old names.
**Provisional:** a `Rule` has a `content`, not a second `rule`. `ConstraintEffect` and `ConstraintTarget` keep their names, because an effect can be about a rule, a setting, or a placed part, and "constraint" is the name of that family.
A `Base` is a placed part that other parts sit on. It is a field of its `LayoutGrid`, because it has the cells of that grid and no position of its own.
New code must not assume that the outline of a space is a rectangle, although only rectangles have a schema now.
A project saves a look for a part type, and a placed part can replace each item of it.
Make these changes before `apps/web` saves a plan with the new packages, because each one changes the saved data:

| Package        | Change                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain`       | One `Zone` replaces `Area` and `Obstruction`. Zones can be inside zones and do not need to cover the space. `LayoutGrid` and `Base` replace `GridInstallation`. A part or a zone on a grid saves its cell on that grid, and only a loose part saves a position on the space. Rules have limits, choices, and quantities, and "keep at least" has a total or a count for each space. A fixed position is none, "prefer", or "must" |
| `catalog`      | Each part lists the mounts that it permits, and the height offset that each mount adds, with its evidence. A custom container has its own clearance, and a grid around it does not change its size                                                                                                                                                                                                                                |
| `fill`         | Calculate the region of each rule from the zones, and keep an L-shaped region complete. Do not select a base from the number of tiles in the catalog. Apply height limits to the base and to the parts on it. Report how each quantity rule is met on each space                                                                                                                                                                  |
| `commands`     | Add, change, and remove a base. Refuse zones that conflict. Keep the IDs of zones when a base or a size changes                                                                                                                                                                                                                                                                                                                   |
| `bom`          | Calculate plates only for a base. Leave out the cells in a blocked region. A grid without a base has no warning                                                                                                                                                                                                                                                                                                                   |
| `project-file` | Change the schema for snapshots, events, and shared links together                                                                                                                                                                                                                                                                                                                                                                |
| `store`        | Give the result of each rule, and test that supports and rules survive save, load, and undo                                                                                                                                                                                                                                                                                                                                       |

The inventory needs these changes, also before `apps/web` saves a plan:

| Package        | Change                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog`      | A system can have packs. A container has a size in cells that can be larger than its body, also when it is custom                                               |
| `domain`       | A project saves its inventory items and its imported systems                                                                                                    |
| `project-file` | Read the import document: systems with parts and packs, inventory, and spaces. Include the inventory and the imported systems in a saved plan and a shared link |
| `commands`     | Import a document, change an inventory item, and correct the size of an imported part. Each one is one event. Refuse to add a part above its inventory count    |
| `fill`         | Use no more of a part than the inventory has, across all spaces. Report the left-over parts. This extends the present fill and needs no solver                  |
| `bom`          | Count complete packs, without what the user has, and list the unused parts                                                                                      |

`domain` and `project-file` cannot import `catalog`, but a project must save its imported systems.
The schemas of a system, a part, and a pack are in `domain`. `catalog` keeps the built-in data and the lookups.

### Inventory and imported systems

`sm-td24.23` added the inventory, the packs, and the imported systems. These choices are not in the domain model:

- An imported ID starts with `import:`, for example `import:drawer-bins/9x6`, and the schema requires it. A built-in ID cannot start with it. Thus an import, also from a shared link, cannot replace a built-in part.
- `projectCatalog` in `catalog` joins the built-in catalog and the imported systems of one project. Its result goes to each lookup and calculation. The packs are a field of their system.
- `listPartCounts` in `domain` returns the count, used, left, and missing number of each part, and the used number in each space.
- `applyCommand` compares the parts that a refill keeps before and after each command. It refuses a command that adds one of them when the result is above the count. Thus the user can still move or remove a part when the count is not met.
- Automatic parts do not cause a refusal. When fill placed all 25 bins and the user adds one by hand, the refill places one automatic bin fewer.
- **Provisional:** a count can be 0, which means that the project can use none of the part. To remove the item means that the item gives no limit.
- **Provisional:** to remove an imported system is refused while a rule, or a part that a refill keeps, names it. In other cases, its inventory items, looks, links, and automatic parts go away with it, and one undo brings all of them back.
- **Provisional:** an import has only containers. A footprint and a height are `listing` or `measured` separately, so a corrected width does not change the evidence of the height.
- **Provisional:** a base is one part of the inventory, not one part for each plate. When no base is left, fill makes a grid that only aligns the parts. An automatic base gives way to a base that the user sets, and to the base below a part of the user.
- A grid that lost its base to the count or to a height limit gets it back when that is possible again. The project saves only what the user decided (`baseChoice`): a type of base with its largest plate, or "align only". Without a choice, fill calculates the base again each time.
- **Provisional:** when the count is not sufficient, a grid for which the user selected a base comes first, then a "keep at least" rule for a part that can sit only on a base, and then the other grids in the order of the drawers. A base that a grid cannot use goes to a different grid.
- **Provisional:** a selected base uses the count as a part of the user does. Thus, a command that selects one more base than the inventory has is refused.
- **Provisional:** a refill does not change a grid below a part of the user. If the user puts a part on a grid while no base is available, the user adds the base later.
- **Provisional:** the BOM leaves out the plates of a base that the user has or that a pack supplies, but keeps the connectors between the plates.
- **Provisional:** the look of a type has a label and a real color. A placed part cannot remove an item of it, only replace it. The BOM counts the color that results.

### Import document

`sm-td24.26` added the import document. A paste, a file, and later one WebMCP tool use the same JSON text.
`readImportDocument` in `project-file` reads it, and the command `importDocument` applies the result as one event.
The complete example is `packages/project-file/test/drawer-organizers.import.json`: one pack of 25 and three drawers.

| Field       | Contents                                                                                                                                                                                                               |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`    | `storagemaxxing-import`                                                                                                                                                                                                |
| `version`   | `1`                                                                                                                                                                                                                    |
| `units`     | `in` or `mm`, for each length in the document. Each length is a number                                                                                                                                                 |
| `systems`   | Optional. `key`, `name`, `sizesFrom` (`listing` or `measured`), an optional `link`, `parts`, and optional `packs`                                                                                                      |
| Part        | `key`, `name`, `width`, `depth`, `height`, and an optional real `color` with a `hex` value and an optional `name`                                                                                                      |
| Pack        | `key`, `name`, and `contents`: the number of each part, by its key                                                                                                                                                     |
| `inventory` | Optional. `system`, one of `pack` or `part`, `count`, and `have`: the user has it, or may buy it                                                                                                                       |
| `spaces`    | Optional. `name`, `outline`, `height`, and optional `group`, `kind`, and `count`. The kind is `drawer` if it is absent. An outline has a `shape`, which is only `rectangle` in version 1, with a `width` and a `depth` |

- The reader refuses the complete document for one problem, and gives a list of errors. Each error has a path, for example `systems[0].parts[2].width`, and a reason.
- It refuses an unknown field, HTML in a text, a link that is not HTTPS, a length of 0 or more than 10 m, and a document above the limits in `IMPORT_LIMITS` or 256 Ki characters.
- `domain` has the type `ImportContents` for the result, because `project-file` and `commands` cannot import each other.
- **Provisional:** an import only adds. A group with the name of a group in the project is a new group. When the project has one of the systems, the command is refused with `system-exists`, and nothing of the document is added. The user can remove the system first, or import only the spaces.
- The same event fills the new spaces, so the user sees the bins immediately and one undo removes all of it. It does not refill the other spaces, except those that share a "keep at least" total with a new space. An import without spaces changes no layout.
- **Provisional:** an import with spaces and systems adds a "must use" rule for its systems to each new group, and to each new space without a group. An inventory item does not select a system, so without this rule the fill can add built-in bins when the pack has no more bins. The user can see, change, and remove the rule.
- **Provisional:** an inventory entry names only a system of the same document, and not a built-in system.
- **Provisional:** the sizes are the outer sizes, so an imported part has no clearance. All sizes of a system have the same `sizesFrom`.
- **Provisional:** the link of a system is also the store link of its parts and packs, because one page usually sells all of them. A system without a link has an attribution without a source.

### Fill with an inventory

`sm-td24.24` made the count a limit of fill:

- Fill uses no more of a part than the inventory has, in all spaces together, also for "keep at least". The parts that a refill keeps use the count first, so automatic parts go away first when the count goes down.
- When the parts of the user are above the count, they stay, and the effect `above-inventory-count` names the part and the placed parts.
- Fill holds the parts that a "keep at least" rule can use on a later zone or space, so the mix of the first drawer does not use them.
- **Provisional:** parts that have a count go from the largest size to the smallest, each until there are no more or no space fits. Parts without a count keep the mix rule. The number of 35 bins in the domain model needs this order: with the mix rule, 39 smaller bins cover the same area.
- Spaces that can use the same part of the inventory share its count. `withRefillPartners` in `commands` refills all of them when one of them, or the count, changes. **Provisional:** an import document does not do this. It fills only its own spaces. The spaces fill in project order.
- `partUsage` in `fill` adds one reason to each left-over number: `not-filled`, `no-base`, `no-space`, `too-high`, or `excluded-by-rule`. **Provisional:** if places have different reasons, the first of this list applies. A blocked strip gives `no-space`, because the part fits in an empty drawer. `no-base` is for a part that can sit only on a base, when the inventory has no more of that base. For a base, the reason is about the places where a part could go on it.
- **Provisional:** the inventory does not change the reason of an unused area. A place is free if an allowed part fits there, also when the project has no more of this part.
- Comparison uses the same counts. **Provisional:** when it compares only one drawer, the parts in the other drawers stay in use.

## Corrections after the design review

An independent review on 2026-12-28 tested this design with concrete cases (sm-td24.9).
If this section and an earlier package section do not agree, this section is correct.
The items marked **provisional** are choices of the agent that the owner has not confirmed.

### Parts and refill

- Each `PlacedPart` has an `origin`: `auto` for a part from fill, or `user` for a part that the user added, moved, rotated, or swapped.
- A refill keeps each part that has the origin `user`, a setting, a label, or a part color. It replaces only the other parts. **Provisional:** an edit of the user survives a refill without a lock.
- Fill does not change a part that it keeps, and it does not move a part to another space.
- A move by hand sets the fixed position to `prefer`. The command `setPartPinned` sets `must` and releases it. A move of a part with `must` fails with the reason `fixed-position`.
- **Provisional:** `must` also refuses a rotation and a swap, also a swap for a part of the same size. The user can remove a pinned part, and a copy of a layout copies its pins.
- **Provisional:** only a move sets `prefer`. An added, rotated, or swapped part keeps its strength, and a new part has `none`. A refill keeps it because its origin is `user`.
- **Provisional:** a release gives `prefer` to a part with the origin `user`, and `none` to a part from fill, so the next refill can replace that part.
- **Provisional:** if two parts overlap, the conflict names the part with the stronger position. A conflict of a part with `prefer` or `must` is about its setting `fixedPosition`.
- Parts that the refill keeps can overlap each other, cover a blocked zone, or go past the space. They stay, and the result reports a conflict.
- Each command that changes a space, a rule, or a part refills the affected spaces.

### IDs and time

- Pure functions do not make random IDs or read the clock. The caller gives each command an `eventId`, a `timestamp`, and an `idSeed`.
- Fill keeps the ID of an old part if the part, parameters, position, and rotation are the same. It makes other IDs from the seed. A seed gives short IDs, because long IDs make a shared link about three times longer.

### Position and footprint

- A loose part saves the minimum corner of its rotated nominal footprint, which is the body plus its clearance. A part on a grid saves its first cell and its rotation, both relative to the grid.
- Collision uses the nominal footprint of a loose part, and the full cells of a part on a grid. Used area is the body. The clearance around the body is a clearance gap, and the rest of the cells is off grid.
- A custom container has its own clearance and its own size in cells. The grid around it does not change its size.
- **Provisional:** fill puts a new grid at the corner of the bounds of the region, so an off-grid strip is at the right side and the back. A narrow arm of an L can thus be off grid.

### Grids and bases

`sm-td24.20` replaced the grid installations. "Bases and layers" in the domain model has the approved behavior. These are the choices of the agent:

- **Provisional:** one grid can have cells that do not touch each other, for example on two sides of a drawer slide. Its base is one item with more plates.
- **Provisional:** one automatic base goes below adjacent regions with the same allowed systems, when each allowed part needs a grid. In other cases, each region gets its own grid.
- **Provisional:** loose parts do not go on the cells of an automatic grid.
- **Provisional:** a new grid gets a base if the first permitted mount of its parts is on a base. Gridfinity thus gets the thin baseplate. The openGrid bins get a grid that only aligns, and the user can add a board.
- **Provisional:** a refill keeps a grid that the user changed, and a grid below a kept part. It builds the other grids again. A grid at the same place keeps its ID and the choice of its base. The choice goes away when the grid goes away, for example after a change of system.
- **Provisional:** a grid that the user moved loses the cells that a new blocked zone covers, and gets them back when the zone goes away. It does not grow past its bounds after a resize. `releaseGrid` makes it automatic again. It also cancels "align only", but it keeps a selected type of base and its largest plate.
- **Provisional:** a zone does not move when the user slides or rotates a base.
- **Provisional:** a rotation keeps the front left corner of the bounds of the grid. If the grid does not fit there, the rotation is refused, and the user slides it first.
- **Provisional:** a later refill can put other automatic parts on a base that the user rotated. The rotation itself does not change the parts or their cells.
- **Provisional:** a slide or a rotation that goes on a different grid is refused. A loose part below the moved grid stays, and the app reports the conflict.
- **Provisional:** a part that the user adds or moves on a grid goes to the nearest cell. If no grid is there, it gets a new automatic grid at its place.
- `installedHeight` in `catalog` gives the height from the space to the top of a part: the larger of the base thickness and the height offset plus the height of the part. Fill, conflicts, and comparison use it. A part that is too high on a base uses its next mount.
- The height offset of a Gridfinity bin on the thin baseplate is 0. It is calculated from the two profiles in Gridfinity Rebuilt, and not measured. **Provisional:** a mount without an offset, or a custom container on a base, counts the full thickness of the base. The openGrid boards have no offset yet.

### Rules

- Hard and soft rules are resolved separately. A hard allowed-systems rule sets which systems are possible. A soft rule only sets which of them fill tries first. It never excludes a system.
- If two choice rules of the same kind and strength have the same scope, the later one wins. All quantity rules apply together, also with the same scope.
- "Keep at least" counts in total or in each space (`per`). For a total, fill supplies the drawers in their order. A count for each space is refused on a space or a zone with `per-space-not-allowed`.
- `quantityResults` gives the parts that count for each quantity rule, by space, also when the rule is met and also for a space that has none. It is a calculated view (`quantities` in `store`), so an event does not save it.
- **Provisional:** a count for each space that is not met gives one effect for each drawer that has too few parts. An effect names only a drawer that the change affects.
- **Provisional:** a part that goes partly outside the drawer still counts for the drawer, because the conflict `outside-space` reports it.

### Reasons for a gap

Find these regions on the complete empty region, before you divide it into rectangles. A division into strips can hide a region that fits a part.

1. **Reserved:** a height limit blocks all allowed parts. Where height limits overlap, the lowest limit applies. If a low part can go there, the region is not reserved. In a "leave open" region, only a limit of 0 is reserved.
2. **Clearance:** the clearance of a part or a holder.
3. **Free:** an allowed part can go there, on its grid if it needs one.
4. **Off grid:** no allowed part can go there, and the region is outside the full cells of the grid.
5. **Too small:** all other space.

### Zones and spaces

- A zone has an ID, a name, and an outline. Zones can be inside zones, and do not need to cover the space. A new space has no zone, and `splitSpace` makes two.
- All maximum heights apply together. For a choice ("systems" or "leave open"), the nearest scope wins. **Provisional:** a soft systems rule of an inner zone does not cancel an outer "leave open".
- **Provisional:** a maximum height and "leave open" are always hard rules.
- **Provisional:** each zone is an edge for fill, also a zone with no rules, and a part does not cross it. Only a zone that has a height limit and no other rule is not an edge.
- **Provisional:** all space in a "leave open" region is free, except the blocked and clearance regions. A part of the user there stays and is reported.
- Two zones with a choice rule must be apart, or one must be inside the other. A command that breaks this is refused. **Provisional:** of two zones with the same outline, the later one is the inner zone.
- After a resize of the space, a zone edge that touches the edge of the space stays on it. A zone with only a height limit keeps its size and position. **Provisional:** a zone that goes outside the space stays and is reported, and a resize that leaves nothing of another zone is refused.
- **Provisional:** when the user splits a zone, the first part keeps the ID and the rules, and the new part has no rules of its own. An edge moves for each zone that has it, but the edge of a zone with only a height limit moves by itself.
- **Provisional:** to move or remove a zone does not change the zones inside it.
- A part counts for each zone that contains its complete nominal footprint. A part across a zone edge counts for the drawer, but not for the two zones.
- A kept part that is outside the space stays and is reported. After a resize, grids are cut or extended.
- `Space.groupId` is the only record of membership. A group does not have a list of spaces. **Provisional:** a space has zero or one group. When the user removes a group, its spaces stay and have no group. The order in the project is the order of the drawers.
- `validateProject` reports duplicate IDs, missing references, and zones that conflict. It is pure and does not repair data.

### Effects and events

- The target of a constraint effect is a scoped rule, a placed part with one setting, a zone, or a keep-together group. The effect has a reason code, the space, the placed parts, and, if it is known, the region.
- A space effect also says if the space was added, removed, or resized.
- An event slice contains only the entities that changed, by ID, and the order if the order changed. A value of `null` means that the entity did not exist.
- With one changed drawer of 28 parts in each event, 200 events use about 2.6 MB. Save to IndexedDB only. Local storage is too small.
- The history type, its cursor, and the limit of 200 events are in `packages/domain`, because `commands` and `project-file` both use them.

### BOM and comparison

- `Project.partLinks` holds the links that the user replaced.
- A base has one BOM item for each plate size. A custom container has a BOM item with its dimensions and an unknown price.
- **Provisional:** a base that is not a rectangle is divided first into boxes of the largest plate. In a box with missing cells, the largest rectangle is the next plate, until all cells have one. This is not always the lowest number of plates.
- **Provisional:** a plate has no real color in the BOM.
- A pack is one BOM item with its contents. The contents show the pieces in the packs, the pieces that the scope uses, and the pieces that the project does not use. The cost is the price of the complete packs.
- The BOM leaves out what the user has. The placed parts use the owned parts first, and then the packs and parts to buy, in inventory order.
- **Provisional:** the BOM lists only the packs that the placed parts need, and not the full inventory count. If two packs have the same part, the pack that is first in the inventory has priority. The app does not look for the lowest cost.
- **Provisional:** in the BOM of a space or a group, a pack has its count and price for the full project. Thus, do not add the costs of two drawers that share a pack.
- **Provisional:** a placed part above the inventory count has a notice and no BOM item. The same notice list tells the user that a pack is not in the catalog.
- **Provisional:** a part from a pack has no BOM item of its own, so its real color is not in the BOM. The color comes from the pack.
- Comparison also returns the approximate capacity, the used height, and the capabilities. For the comparison, the compared system replaces the allowed-systems rule. Kept parts from other systems stay and are counted separately.
- **Provisional:** fill and comparison do not use `illustrative` parts unless the caller asks for them. All current openGrid bins are illustrative.

### Later milestones

Holder clearance and channel hardware start with the desk. Divider hardware and cut lists start with milestone 3. The types stay, but `fill` and `bom` do not implement them now.

## Engineering rules

- Write strictly functional, immutable code in all packages. Do not mutate inputs or shared state.
- Do not import React or browser APIs in pure packages (Layers 1–5).
- Keep modules small, cohesive, and single-purpose. Split a package when it has more than one purpose.
- Use minimal external libraries (for example Remeda in new packages). Do not add a UI component library.
- Maintain `packages/<name>/src/AGENTS.md` with its purpose, limits, `## Import Rules`, and `ts-exports` manifest. Update `packageImports.ts` when you add or rename a package. Run `bun run test` because `packages/store/test/package-manifest.test.ts` checks all three.
- Follow strict TypeScript and ESLint rules: no `any`, no type assertions, no barrel files, and add new directories to `tsconfig.json` `include`.
- Write a failing test before production code for domain behavior.
- **Cutover strategy for existing packages:** `packages/geometry`, `packages/catalog`, and `packages/store` already exist. Stage new modules alongside legacy exports so existing callers stay green during `sm-td24` work. At cutover, delete legacy modules, `packages/assembly`, `packages/packer` (including OR-Tools WASM), and replaced store/UI code in one dedicated cutover PR.
- Keep these five existing e2e tests in `apps/web/e2e/` until the new journeys have replacement tests:
  - `workshop-drawer-planning.spec.ts`
  - `multi-space-bom.spec.ts`
  - `akromils-bin-selection.spec.ts`
  - `constraint-edit-refresh.spec.ts`
  - `multi-space-round-trip.spec.ts`
- Do not start solver work (`theme:solver`) or 3D work (`theme:3d`) until a human asks for it.
- Keep all code, assets, and catalogs free of AGPL, CC BY-NC-SA, and unlicensed sources. The app deploys to the Cloudflare free tier and can show advertisements later.
- `main` is protected. Commit on topic branches and open pull requests against `main`.

## Proposed implementation plan for `sm-td24`

Do not file these beads until the owner approves `sm-nagj.2`.
Each package gets one implementation bead and one pull request.

| Order | Bead scope                                                                                                        | Layer        | Depends on                                                                                       | Acceptance command               | Key test invariants                                                                                                                                                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `packages/geometry` (new units, `Outline`, partitioning)                                                          | 1            | none                                                                                             | `bun test packages/geometry`     | Exact `mm` / `>= 1/8 in` / `84,000 µm` ratio; `±0.5 µm` bound at `1/16 in`, `±0.25 µm` at `1/32 in`; horizontal-owns-corner partitioning sums to `100%` with `0 µm²` overlap                                                                                  |
| 2     | `packages/domain` (model, `Constraint`, `Scope`, routes, dividers, holders, gaps, events)                         | 2            | `packages/geometry`                                                                              | `bun test packages/domain`       | Nearest-scope precedence `area > surface > group > project`; `Placement` discriminated union (`catalog` vs `custom`); `GridInstallation` retains `gridId`/position/extent; gap precedence order and `Event` `{ before, after }` delta types                   |
| 3a    | `packages/catalog` (new schemas, `clearancePerSide`, declarative adjacency rules, attribution, license-safe data) | 3 (parallel) | `packages/geometry`, `packages/domain`                                                           | `bun test packages/catalog`      | Every part/grid defines `clearancePerSide` and `attribution`; `Placement.params` rejects out-of-bounds values and applies defaults; zero copied AGPL/CC BY-NC-SA/unlicensed assets                                                                            |
| 3b    | `packages/project-file` (versioned snapshot + event list, share links, safe import)                               | 3 (parallel) | `packages/geometry`, `packages/domain`                                                           | `bun test packages/project-file` | Loading reads `plan` without replaying `events`; history capped at 200 events; share-link payload omits `events`; import never erases existing projects                                                                                                       |
| 4a    | `packages/fill` (auto-fill with 4 constraints, 100% gap classification, system comparison)                        | 4 (parallel) | `packages/geometry`, `packages/domain`, `packages/catalog`                                       | `bun test packages/fill`         | `0 µm²` unexplained area; all 4 constraints respected; `keepTogether` conflict leaves `fixedPosition`/obstructions intact and reports conflict; `too-small` vs `free` updates on allowed-system change; `Holder` plug clearance is `clearance`, not body area |
| 4b    | `packages/bom` (scoped BOM, colors, link overrides, declarative adjacency hardware, price status, cost summary)   | 4 (parallel) | `packages/geometry`, `packages/domain`, `packages/catalog`                                       | `bun test packages/bom`          | Aggregated at surface/group/project scope; includes `partColor` and omits `sizeColor`; user link overrides catalog link; evaluates declarative seam/perimeter/intersection rules; tracks `known`/`estimated`/`unknown` prices                                 |
| 5     | `packages/commands` (pure command functions, effects, linear undo/redo, jump-to-event)                            | 5            | `packages/geometry`, `packages/domain`, `packages/catalog`, `packages/fill`                      | `bun test packages/commands`     | Each command returns `{ plan, event, effects }` with per-surface and per-constraint impact; `undo`/`redo`/`jumpToEvent` restore exact state from `{ before, after }` deltas; new change drops undone tail; 200-event cap holds                                |
| 6     | `packages/store` (IndexedDB adapter wrapping `commands`, `project-file`, `fill`, and `bom`)                       | 6            | `packages/domain`, `packages/project-file`, `packages/fill`, `packages/bom`, `packages/commands` | `bun test packages/store`        | Round-trip persistence of snapshot + events; reload undo/redo works without replay; safe non-destructive import; BOM/gap/comparison selectors match pure outputs; `package-manifest.test.ts` passes                                                           |

Before opening each pull request, run `mise run check` (and ensure `bunx knip` and `bun run check:ignore-parity` stay green).
Add a separate Milestone 4 research bead for IndexedDB plus user-keyed server-side sync/storage.
UI work stays open in `sm-l9t3` and connects to `packages/commands` and `packages/store` during cutover.

## Summary of `sm-nagj.5` read-only audit

No files or beads have been changed for `sm-nagj.5`.
All changes below wait for owner approval of `sm-nagj.2`.

### Documents

| Document                                               | Proposal  | Reason                                                                                                                                                                                                                                                          |
| ------------------------------------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/2026-04-13-PRD.md`                               | supersede | Uses replaced terms (`SpaceTemplate`, `SpaceInstance`, `BinSpec`, `Obstacle`, `Unit`, `Assembly`, `count`), out-of-scope features, and GLPK.js. Update citations in `docs/research/catalog-evidence.md` and `packages/catalog/src/opengrid.ts` before archiving |
| `docs/2026-04-13-ux-flows-v1.md`                       | supersede | Describes a 5-screen hierarchy, count steppers, dark-theme-only desktop-first UI, `localStorage`, and Schaller-only Phase 0. Replaced by [user-journeys.md](./user-journeys.md) and `sm-l9t3`                                                                   |
| `docs/jules/README.md`                                 | change    | Keep index for historical links; mark [domain-model.md](./domain-model.md) and [user-journeys.md](./user-journeys.md) as source of truth and note `constraints.md` §§2–3 are superseded                                                                         |
| `docs/jules/constraints.md`                            | change    | Keep §1 grid standards (42 mm, 28 mm, 84 mm); mark §2 (front-access shelf) and §3 (GLPK.js) superseded                                                                                                                                                          |
| `docs/jules/decisions/README.md`                       | keep      | Accurately marks `001-two-layer-packing-engine.md` as historical                                                                                                                                                                                                |
| `docs/jules/decisions/001-two-layer-packing-engine.md` | supersede | Prescribes GLPK.js Layer 2 and MaxRects-only Layer 1; keep file marked superseded                                                                                                                                                                               |
| `docs/jules/follow-ups/README.md`                      | keep      | Accurately marks the memo as historical                                                                                                                                                                                                                         |
| `docs/jules/follow-ups/001-or-tools-migration.md`      | keep      | Historical evaluation record for the implemented OR-Tools WASM build                                                                                                                                                                                            |

### Beads

| Bead         | Proposal  | Reason                                                                                                                           |
| ------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `sm-tdy4.2`  | supersede | Covered by `sm-nagj.2` and [domain-model.md](./domain-model.md); depends on `sm-2847`                                            |
| `sm-tdy4.3`  | change    | Matches deferred solver rule (`theme:solver`); update terms and remove blocker edge to `sm-2847`                                 |
| `sm-tdy4.4`  | change    | Core obstruction behavior still needed; update wording to `Surface`/`Obstruction`/`Part`/`Placement` and `Gap` reason `Reserved` |
| `sm-tdy4.5`  | change    | Needed for Journeys 1 and 5; replace "dead zone" / "Clear obstacles" with "reserve" (UI) and `Obstruction` (code)                |
| `sm-tdy4.10` | supersede | Targets old UI header, empty state, and option cards; replaced by `sm-nagj.2` / `sm-l9t3`                                        |
| `sm-tdy4.11` | change    | Needed for Journeys 1 and 5; update to `Placement`, `Part`, `Obstruction`, and the four independent constraints                  |
| `sm-2847`    | supersede | Reviews the old flow; replaced by `sm-l9t3` / `sm-nagj.2`                                                                        |
| `sm-xfg1`    | supersede | Deferred epic (5/5 children done) for old UI tokens; ask owner before closing                                                    |
| `sm-54wg`    | keep      | Deferred epic (11/17 children done) as backlog record for `theme:solver`; note outdated `SpaceTemplate` framing                  |
