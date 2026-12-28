# Domain model

## Status

This is the result of the discussions with the owner on 2026-12-25 and 2026-12-26 (sm-nagj.1, sm-l9t3.1).
It defines the words for code, beads, and design documents.
It describes the wanted model, not the current code.

## Model

```mermaid
classDiagram
  Project "1" *-- "many" Group
  Project "1" *-- "many" Event : has history
  Project "1" *-- "many" Surface
  Group "0..1" o-- "many" Surface
  Project "1" *-- "many" SurfaceShape
  Surface "many" --> "1" SurfaceShape : has size from
  Surface "1" *-- "1..*" Area
  Surface "1" *-- "many" Obstruction
  Surface "1" *-- "1" Layout
  Layout "1" *-- "many" GridInstallation
  Layout "1" *-- "many" Placement
  Layout "1" *-- "many" Connection
  GridInstallation "many" --> "1" Grid
  Placement "many" --> "1" Part
  Connection "1" --> "2" Placement : joins ports of
  System "1" *-- "many" Part
  System "many" --> "many" Grid : mounts on
  Constraint "many" --> "1" Scope : applies to
  Part <|-- Container
  Part <|-- Divider
  Part <|-- Channel
  Part <|-- Holder
```

## What the user plans

| Term         | Meaning                                                                                                                            | Example                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Project      | Everything that the user plans together                                                                                            | Home                        |
| Group        | Surfaces that belong together, for example in one piece of furniture or one room. **Provisional:** a surface has zero or one group | STORKLINTA chest, kitchen   |
| Surface      | One flat place that holds parts. Its kind is drawer, counter, or desk underside                                                    | Drawer 1                    |
| SurfaceShape | The outline and the usable height. Surfaces of the same size share it                                                              | 24 × 15 3/4 × 6 in          |
| Area         | A region of a surface that has its own constraints. Each surface starts with one area                                              | Front left, for small parts |
| Obstruction  | A region where parts cannot go, or can go only up to a height                                                                      | A drawer slide, a desk bar  |

## What the catalog contains

| Term   | Meaning                                                                               | Example                            |
| ------ | ------------------------------------------------------------------------------------- | ---------------------------------- |
| System | A family of parts that work together                                                  | Gridfinity, openGrid, Schaller     |
| Grid   | A repeated mounting pattern with a pitch. A system can use the grid of another system | openGrid, 28 mm; Gridfinity, 42 mm |
| Part   | One item that the user buys, prints, or cuts                                          | Schaller 1×2 bin                   |

A part has one of these kinds. The kind sets how the app plans it.

| Kind      | What it does                                                        | How the app plans it | Example                          |
| --------- | ------------------------------------------------------------------- | -------------------- | -------------------------------- |
| Container | Occupies a rectangle and holds things                               | Fill an area         | Bin, box                         |
| Divider   | Is a wall with a thickness, and makes compartments                  | Divide an area       | Neogrid board and its connectors |
| Channel   | Has ports and joins other channels to make a path                   | Route a path         | Underware channel                |
| Holder    | Attaches one device at a position, and can need clearance for plugs | Place by hand        | Power supply mount               |

## What a plan contains

| Term             | Meaning                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| Layout           | All grids, parts, and connections on one surface                                                                 |
| GridInstallation | A grid with a position and extent on a surface. It is optional                                                   |
| Placement        | One part at one position and rotation, with an optional label from the user                                      |
| Connection       | A joint between the ports of two placements                                                                      |
| Constraint       | A hard or soft rule for a project, a group, a surface, or an area                                                |
| Gap              | A region of a surface that no part occupies, with a reason: see below                                            |
| Event            | One change to the project, with its effect on each surface                                                       |
| BOM              | The items to buy, print, or cut. The app calculates it from the layouts. A price is known, estimated, or unknown |

### Constraints on placements

"Locked" is not one state. These constraints are independent, and the UI must show which one applies:

| Constraint     | Meaning                                                      |
| -------------- | ------------------------------------------------------------ |
| Fixed position | The part stays at this place                                 |
| Fixed size     | Automatic fill cannot replace the part with a different size |
| Fixed surface  | The part stays in this drawer, but can move in it            |
| Keep together  | The selected parts stay next to each other                   |

The user can also add a container with their own dimensions, without a catalog part.

### Reasons for a gap

| Reason    | Meaning                                                                       |
| --------- | ----------------------------------------------------------------------------- |
| Clearance | Space that a part or the drawer needs, for example a tolerance                |
| Reserved  | An obstruction from the user                                                  |
| Off grid  | No allowed part fits, because the space is outside the full cells of the grid |
| Too small | No part of the allowed systems fits here                                      |
| Free      | A part can go here                                                            |

Parts and gaps together cover 100% of each surface.
Each empty region has one reason, so there is no space without an explanation.
Reserved, free, and wasted space must look different.
Wasted space is off grid or too small.

### Colors

A part has two independent colors:

- The size color is for the drawing only. All parts of the same size have the same size color.
- The part color is the real color of the object. The user sets it, and the BOM includes it.

The app does not group parts by their contents.

### Units

The user can switch between inches and millimeters at any time.
The switch changes only the display. The app stores each length in one exact internal unit.

## Rules

- A change returns the new plan and its effect on each surface and each constraint.
- The user can add, resize, or remove a surface at any time.
- The number of systems is not limited. It includes systems that the user buys ready-made, for example dividers.
- For each rule, the nearest scope wins: area, then surface, then group, then project.
- The user can see the BOM and the comparison for a surface, a group, or the project.
- Each change adds an event to the history. The user can undo, or go to the state after any event.

### Event history and persistence

Approved decisions for `sm-nagj.4`:

- Save the current plan snapshot and the event list together. Loading reads the snapshot directly, so an old event schema never breaks a saved plan.
- Undo and redo are linear. A new change drops the undone tail.
- Cap saved history at 200 events.
- Keep unique event IDs and a `parentId` field on each event so the schema is ready for future tree history without building branching UI now.
- Each event carries a compact `{ before, after }` snapshot-delta on affected slices so undo, redo, and jump-to-event work after reload without replaying from event 0.
- Use IndexedDB for MVP persistence instead of browser history. Local storage is too small for 200 events.
- Share links carry the current plan only, without event history.
- Future Milestone 4 work will research IndexedDB and user-keyed server-side storage for sync and saved versions.
- The allowed systems are a constraint. A surface does not have a system property.
- A placement position is relative to the surface, not to the area or the grid.
- The app saves placements. It does not calculate them again when it opens a plan.
- The BOM is always calculated and never saved. The user can export it.
- A BOM link comes from the catalog, or from the user, who can replace it.
- Filling, dividing, and routing are separate planners. They share surfaces, obstructions, grids, placements, and the BOM.

## Code structure

Expect to rewrite most of the current code. The new code must follow these rules:

- Types, packages, and UI components use the terms in this document.
- Business logic, UI components, and workers are small modules with one purpose. Split a package when it has more than one purpose.
- Each package has a README.md or AGENTS.md that states its purpose and its limits.
- Business logic is functional and immutable, and does not import React or browser APIs.
- Commands that change a plan are plain functions. The UI and, later, WebMCP tools (sm-mol-0nyf) call the same commands.
- The project owns all of its CSS and does not use a component library.
- Lint and type rules stay strict.
- The app runs on the Cloudflare free tier. It can have advertisements later, so do not include content with a non-commercial license.

## Words to replace

| Current word or type                    | Replacement                               |
| --------------------------------------- | ----------------------------------------- |
| Space, `SpaceInstance`                  | Surface                                   |
| `SpaceTemplate`                         | SurfaceShape                              |
| Obstacle, dead zone                     | Obstruction                               |
| Bin, `BinSpec`, `PlacedBin`             | Part and Placement. A bin is a container. |
| Shopping list, parts list               | BOM                                       |
| `count`, `constraintsBySpace`, `system` | Removed                                   |
