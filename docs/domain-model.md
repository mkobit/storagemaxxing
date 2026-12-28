# Domain model

## Status

This is the result of the discussions with the owner from 2026-12-25 to 2026-12-28 (sm-nagj.1, sm-l9t3.1, sm-nagj.7, sm-nagj.8).
It defines the words for code, beads, design documents, and the screen. No other document has a second word list.
It describes the wanted model. The code still uses some old names: see [words to replace](#words-to-replace).
A choice marked **provisional** is not confirmed by the owner.

## The idea

Storagemaxxing is a small CAD tool for storage. As a sketch in Fusion does, it has space and constraints. The parts fill the space:

| Primitive            | Question                | Examples                                                                                       |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| Space                | Where can something go? | Drawer or other surface, zone, grid, base                                                      |
| Constraint           | What must stay true?    | Rule on a place, inventory count, setting of a placed part. Later: alignment between two parts |
| What fills the space | What goes there?        | Systems of parts: products to buy, bins to print, or containers that the user has              |

1. The user describes the space, and says what they have or want.
2. The app arranges the parts inside the constraints, to scale.
3. The user changes something, and the app arranges the rest again.
4. The app explains the result: what fits, what is left over, and why each empty region is empty.
5. The user buys or prints the parts in the BOM.

Each part sits in a zone. The drawer itself is the outermost zone, also when the user makes no other zone.
Before you add a new concept or a new user setting, try to make it from these primitives. For example, a tolerance at the wall is a blocked zone.
"Constraint" is the name of the family. In code and on the screen, use the name of the specific kind, for example rule or pinned.

### The core objects

Six objects make a plan. This selection is **provisional**.

| Object | What it has                                         | How it relates to the others                                                    |
| ------ | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Drawer | Width, depth, height                                | It is the outermost zone                                                        |
| Zone   | Position, size                                      | It is in a drawer or in another zone. It can have rules                         |
| Rule   | What must stay true, must or prefer, met or not met | It applies to a zone, a drawer, a group, or the project                         |
| Base   | Type, grid, largest tile                            | It is in a zone, and bins sit on it. It is optional                             |
| Part   | Size, system, how it mounts, price                  | It is the type of a bin. The inventory can limit how many bins of it are placed |
| Bin    | Position, rotation, pin, real color, label          | It is one copy of a part. It sits on a base, on a grid, or directly on a drawer |

What is the same for all bins of one type belongs to the part. What can be different for each bin belongs to the bin.
The other objects support these six. A project and a group contain drawers. A system and a pack contain parts.
Empty space, the BOM, and left-over parts are results. The user does not make them.

### When a constraint breaks

| What happens                                                    | Result                                                                                                                                    | Example                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| The app arranges parts                                          | It never breaks a hard constraint                                                                                                         | It leaves space empty when the inventory has no more bins    |
| The user moves or adds a part, and a hard constraint forbids it | The app refuses, and says which constraint                                                                                                | Bin 26 from a pack of 25, or a move of a pinned bin          |
| The user changes a fact: a drawer, a rule, or the inventory     | The app accepts it and arranges again. If the parts that the user placed cannot agree with it, they stay, and the constraint is "not met" | The count goes from 25 to 20, but the user placed 22 by hand |
| The user removes one of two parts that have a relation          | The relation goes away. The other part does not move. One undo brings both back                                                           | A is aligned with B, and the user removes B                  |
| A "prefer" constraint cannot be true                            | The app continues, and shows "not met"                                                                                                    | Prefer Gridfinity, but no Gridfinity bin fits                |

A hard constraint is a limit, an inventory count, or anything that is "must".
**Provisional:** the refusal of a move or an addition for limits other than the inventory and a pin.

## Core terms

Use one word for one concept. These terms are sufficient for drawers, counters, and bins.

| Code            | On the screen                 | Meaning                                                                  | Example                     |
| --------------- | ----------------------------- | ------------------------------------------------------------------------ | --------------------------- |
| `Project`       | Project                       | Everything that the user plans and saves together                        | Home                        |
| `Group`         | Its name                      | A named set of surfaces. A surface is in zero or one group               | STORKLINTA chest, kitchen   |
| `Surface`       | Drawer, counter, desk         | One flat face with an outline and a clear height in front of it          | Drawer 1                    |
| `Zone`          | Zone, or its name             | A named region of a surface that has its own rules                       | Front left, drawer slide    |
| `Layout`        | Layout                        | The arrangement on one surface. Each surface has one                     |                             |
| `System`        | Its name                      | A family of parts                                                        | Gridfinity, Schaller        |
| `Part`          | Product name                  | A catalog entry for something to buy, print, or cut                      | Schaller 1×2 bin            |
| `Pack`          | Pack                          | A product that contains a fixed number of one or more parts              | A pack of 25 drawer bins    |
| `InventoryItem` | Inventory                     | A pack or a part that the project can use, with its count                | 2 packs, or 6 boxes at home |
| `PlacedPart`    | Bin, custom container, holder | One part at one position in a layout                                     | The bin at the front left   |
| `Grid`          | Grid                          | A spacing pattern. It is not a physical object                           | 42 mm, 28 mm                |
| `Base`          | Baseplate, board              | An optional physical layer that parts sit on or attach to                | Gridfinity baseplate        |
| `Mount`         | Mounting                      | One permitted way for a part to sit: loose, on a grid, or on a base      | A bin on a baseplate        |
| `Rule`          | Rule                          | A limit, a choice, or a quantity for a project, group, surface, or zone  | Prefer Gridfinity           |
| `Gap`           | Empty space                   | A result, not an object: a region that no part occupies, with one reason | Off grid                    |
| `BomItem`       | Part and quantity             | One thing to buy, print, or cut, with its count                          | 12 × Schaller 1×2 bin, red  |
| `Event`         | Change                        | One change to the project, with its effect on each surface               | Moved a bin                 |

A part has a kind: container, divider, channel, or holder.
"Bin" is a familiar word for a container. Use it on the screen, but not for a different kind of part.

## Later terms

These words are reserved now, so that nobody uses them for something else. Do not build them before their milestone.

| Term               | Meaning                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Divider            | A physical wall. It is a part                                                                                          |
| Compartment        | An enclosure that dividers and the edges of the surface make                                                           |
| Holder, device     | The part that holds the equipment, and the equipment                                                                   |
| Channel            | A part with ports that guides cables                                                                                   |
| Cable, cable route | A cable with two ends, and the path that it follows                                                                    |
| Alignment          | A relation that holds one edge of a part on a line: the edge of the surface, the edge of another part, or a guide line |
| Guide line         | A line that the user draws to align parts. It is not a part                                                            |
| Bin set            | Some placed parts that stay together and move as one. The setting "keep together" is the first step                    |
| Port, connection   | A connection point, and a joint between two ports                                                                      |

## Structure

```mermaid
classDiagram
  Project "1" *-- "many" Group
  Project "1" *-- "many" Surface
  Project "1" *-- "many" SurfaceShape
  Project "1" *-- "many" Rule
  Project "1" *-- "many" InventoryItem
  Project "1" *-- "many" Event : has history
  Group "0..1" o-- "many" Surface
  Surface "many" --> "1" SurfaceShape : has size from
  Surface "1" *-- "many" Zone
  Surface "1" *-- "1" Layout
  Layout "1" *-- "many" LayoutGrid
  Layout "1" *-- "many" Base
  Layout "1" *-- "many" PlacedPart
  LayoutGrid "many" --> "1" Grid
  Base "many" --> "1" LayoutGrid : follows
  Zone "many" --> "0..1" Base : sits on
  PlacedPart "many" --> "0..1" Part
  PlacedPart "many" --> "1" Mount
  System "1" *-- "many" Part
  System "1" *-- "many" Pack
  Pack "many" --> "1..*" Part : contains
  InventoryItem "many" --> "1" Pack : or a part
  Part "1" *-- "1..*" Mount : permits
  Rule "many" --> "1" Scope : applies to
```

- **Saved:** projects, groups, surfaces, shapes, zones, rules, grids in a layout, bases, placed parts, inventory items, imported systems, and events.
- **Calculated:** empty space, BOM items, tiles, conflicts, the height offset of a base, left-over parts, and the result of each rule.
- **Catalog:** systems, parts, packs, grids, and mounts. The user cannot edit the built-in catalog, but can import a system into a project.

`SurfaceShape` is the outline and the clear height that surfaces of the same size share.
It is not an object on the screen. When the user resizes a drawer that shares its size, the app asks: all of them, or only this one.
`LayoutGrid` is one use of a grid, with its extent on the surface.

## Zones

There is one type of zone. An obstruction is a zone with the rule "nothing goes here".
The rules make the difference, and the zone has no kind.

| The user wants                | Rule on the zone                     |
| ----------------------------- | ------------------------------------ |
| Nothing on the drawer slide   | Maximum height 0. Shows as "Blocked" |
| Only low parts below a rail   | Maximum height 40 mm                 |
| Gridfinity on the left        | Use Gridfinity                       |
| A free region for loose tools | Leave open                           |

- A zone can be inside another zone. Zones do not need to cover the surface.
- The surface is the outermost region. A part that is in no zone follows the rules of the surface.
- A zone that has only a height limit can overlap all other zones.
- Two zones on the same support that have a choice rule must be apart, or one must be fully inside the other. The app refuses other overlaps and says which zones conflict.
- A zone sits on the surface or on a base.
- Split, move an edge, and merge are actions to make zones quickly. They do not limit which zones are possible.
- **Provisional:** after a resize, a zone edge that touches the edge of the surface stays on it. A zone with a height limit keeps its size and its position. The app reports a zone that goes outside the surface.
- When dividers come (milestone 3), a zone that the user makes from a compartment moves with its dividers.

## Bases and layers

A grid, a base, and a mount answer three different questions: where can a part align, what is below it, and how does it sit there.

```text
Drawer
└─ Zone "Left": use Gridfinity
   └─ Base: thin baseplate, tiles of 6 × 6 cells or smaller
      └─ Zones on the base: bins and their rules
```

| Case                                  | Grid  | Base           | Mount   |
| ------------------------------------- | ----- | -------------- | ------- |
| Akro-Mils bins, or a box from a store | None  | None           | Loose   |
| Gridfinity bins without a baseplate   | 42 mm | None           | On grid |
| Gridfinity bins on baseplates         | 42 mm | Baseplate      | On base |
| A holder with a snap below a desk     | 28 mm | openGrid board | On base |

- When a zone uses Gridfinity, the app adds a baseplate by default. The user can select the type of baseplate, the largest tile that the printer can make, or "align only".
- "Align only" has no base, so the BOM has no tiles and no warning.
- A surface can have several bases, and one base can be below several zones. Bases do not overlap.
- A base does not go into a region that is blocked. It keeps its grid and leaves out those cells.
- A mount names the grid or the base that it needs. The same pitch does not prove that a part fits: openGrid Full and Lite boards need different snaps.
- The height offset comes from the catalog and is not saved. A bin can go into the baseplate, so the offset can be less than the thickness of the plate.
- A height limit is measured from the surface, so it applies to the base and to the parts on it.
- If the user removes a base, its zones stay and sit on the surface. A part that needs the base stays visible with a conflict.
- The user can slide a grid with its base, for example to move the off-grid strip from the back to the front. The bins on it stay in their cells.
- There are no bases on bases and no stacked bins.

### Parts that do not fill their cells

A part on a grid uses full cells, also when its body is smaller.
For example, an adapter with a body of 3.5 × 3.5 cells uses 4 × 4 cells.
On a grid of 6 × 6 cells, an L-shaped region with a width of 2 cells stays free for other parts.
The strip between the body and the edge of its cells is off grid, except for the normal clearance of the part.

- A catalog part and a custom container both have a body size and a size in cells.
- Fill puts a part only where one of its mounts permits it, so it does not put a loose box on the cells of a grid. Loose bins go into a different zone of the same drawer.
- This result must come from the mounts in the data. Do not write a special case for loose parts or for one system, because a user can later want to put a loose box there.

## Packs and inventory

A user can try a product before they buy it, or plan with containers that they have.
The inventory is the list of what the project can use. All drawers share it, so a bin that is in one drawer is not available for another drawer.
To import a pack does two things: it adds a system, and it sets a hard limit on the number of each part.

| The user has or considers      | In the inventory                             |
| ------------------------------ | -------------------------------------------- |
| Two orders of different packs  | One item for each pack                       |
| Two of the same pack           | One item with a count of 2                   |
| Food containers from a kitchen | One item for each size, with its count       |
| Bins to print                  | Nothing. A part has no limit without an item |

- A product that the user imports is a system with its parts and its packs. It has no special type.
- The limit of a part is the sum of its items. The app and the user cannot place more than that. A part that is not in the inventory has no limit.
- The limit is the same if the user has the pack or plans to buy it. To use more, the user changes the count.
- An inventory item does not select a system. A rule, for example "use SpaceHacks", does that.
- An item says if the user has it or may buy it. The BOM lists only what the user must buy, in complete packs.
- The limit comes from the inventory items. The user does not write a second rule for it, and it always applies to the full project. If a rule asks for more parts than the inventory has, the rule is not met and the app gives the reason.
- Left-over parts are the parts of the inventory that are not in a layout. The app shows their number for each size.
- Two parts from different products stay different parts, also when they have the same listed size.

### Real sizes and tolerance

A listed size is often not the real size, and a small difference can remove a full column of bins.
There is no separate setting for a buffer. Two things that exist already are sufficient:

- The user corrects the size of an imported part after they measure one. All bins of that part change.
- The user blocks a strip at the edge of the drawer, which is a zone with a maximum height of 0.

Example: two packs have 50 bins with listed sizes from 3 × 3 to 9 × 6 in, for three drawers of 24 × 15 3/4 in.
All 50 fit, because eight bins of 3 in are exactly 24 in.
With a blocked strip of 1 mm at the right edge, 35 fit.

## Rules

| Rule type | Rules                             | If more than one applies                                                           |
| --------- | --------------------------------- | ---------------------------------------------------------------------------------- |
| Limit     | Maximum height, inventory count   | All apply. The lowest height wins at each point. The count is for the full project |
| Choice    | Use or prefer systems, leave open | The nearest one wins: inner zone, zone, surface, group, then project               |
| Quantity  | Keep at least                     | All apply. One part can count for more than one rule                               |

- A systems rule or a quantity rule is "must" or "prefer". "Prefer" never excludes a system.
- A limit applies to each part that touches the zone. A choice and a quantity apply to containers that are fully in the zone.
- The allowed systems are a rule. A surface does not have a system property. The number of systems is not limited.
- "Keep at least" has a count **in total** or **in each drawer**. "In each drawer" is only for a project or a group.
- Each quantity rule shows how it was met. For "six in total" on three drawers, the user sees 2 + 2 + 2 or 3 + 2 + 1, selects it, and sees those parts in each drawer.

### Settings of a placed part

A setting belongs to one placed part and is not a rule. There is no single "locked" state.

| Setting        | Meaning                                                      |
| -------------- | ------------------------------------------------------------ |
| Fixed position | The part stays at this place: "prefer" or "must"             |
| Fixed size     | Automatic fill cannot replace the part with a different size |
| Fixed surface  | The part stays in this drawer, but can move in it            |
| Keep together  | The selected parts stay next to each other                   |

- A move by hand sets the position to "prefer". It does not pin the part. The user pins it with a separate action, for example a double-click or a pin button, and that sets "must". The screen says "Pinned".
- A pin holds a part on its base or its grid, in the same cell. It does not hold the part in the zone or the drawer, so a pinned part moves when the user slides its base. If the part is loose, the pin holds it on the surface.
- A refill moves neither of them. A later optimizer can propose to move a "prefer" part, but not a "must" part.
- The user can add a container with their own dimensions, without a catalog part.

## Empty space

A zone is a place that the user defines, with rules. Empty space is what is left in a zone after the parts are placed.
It is a result of the zone and not an object: the user cannot make it, name it, select it, or edit it.
The app calculates it for each surface and each zone, for example "80% bins, 15% free, 5% off grid".
A click on a free place selects the zone there, and the user can add a bin at that place.

| Reason    | On the screen | Meaning                                                                                                                   |
| --------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Reserved  | Blocked       | A height limit lets no allowed part go here                                                                               |
| Clearance | Clearance     | Space that a part needs around it, from the catalog                                                                       |
| Free      | Free          | A part can go here                                                                                                        |
| Off grid  | Off grid      | No allowed part fits, because the space is outside the full cells of the grid, or a part uses only a portion of its cells |
| Too small | Too small     | No part of the allowed systems fits here                                                                                  |

Parts and empty space together cover 100% of each surface.
A base does not count as a part here, because the bins occupy the same area above it.
Each empty region has one reason, so there is no space without an explanation.
Blocked, free, and wasted space must look different.
Wasted space is off grid or too small.

## Colors

A placed part has two independent colors:

- The type color is for the drawing only, and it is the color of the border. All parts of the same size have the same type color.
- The part color is the real color of the object, and it shows as a chip with a name, for example "Clear". The user selects it from the colors that the product is sold in, or sets it for a printed or custom part. The user can name a color in the project, for example "Shop red".

Each placed part has its own part color, so two bins of the same type can have different colors.
The user can set it for one or many bins at any time. It can stay empty until the user prints or buys the part.
The BOM counts each color separately: eight bins of 1 × 1 can be five black and three clear.

The app does not group parts by their contents.

## Units

The user can switch between inches and millimeters at any time.
The switch changes only the display. The app stores each length in one exact internal unit.

## Behavior

- A change returns the new plan and its effect on each surface and each rule.
- After a change, the app arranges the parts that the user did not place or fix. See [when a constraint breaks](#when-a-constraint-breaks).
- The user can add, resize, or remove a surface at any time.
- The user can see the BOM and the comparison for a surface, a group, or the project.
- Each change adds an event to the history. The user can undo, or go to the state after any event.
- A part on a grid saves its cell on that grid. If the user slides the grid or its base, the parts and the zones on it move with it. A loose part saves its position on the surface.
- The app saves placed parts. It does not calculate them again when it opens a plan.
- The BOM is always calculated and never saved. The user can export it. A price is known, estimated, or unknown.
- A BOM link comes from the catalog, or from the user, who can replace it.
- Filling, dividing, and routing are separate planners. They share surfaces, zones, rules, bases, placed parts, and the BOM.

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

## Ready for 3D

3D is not in work. These facts keep the plans of today correct when it comes:

- A surface is one face. A cabinet can have many surfaces: each shelf and each wall is one.
- Positions use the two directions of the face. Height goes away from the face: up from a drawer, down from a desk, and out from a wall.
- A later cabinet gives each surface a position and a direction. It does not change the positions on the surface.
- Two levels of a shelf are two surfaces, not two zones.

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

| Current word or type                                | Replacement                                          |
| --------------------------------------------------- | ---------------------------------------------------- |
| Space, `SpaceInstance`                              | Surface                                              |
| `SpaceTemplate`                                     | SurfaceShape                                         |
| Area, `Area`                                        | Zone. An area is only a measurement, such as 350 cm² |
| Obstacle, dead zone, reserved region, `Obstruction` | Zone with a maximum height                           |
| Placement, box, `BinSpec`, `PlacedBin`              | Part and PlacedPart                                  |
| `GridInstallation`                                  | LayoutGrid and Base                                  |
| `GridTile`                                          | Part of a base                                       |
| Constraint, `Constraint`                            | Rule. For one placed part: setting                   |
| Shopping list, parts list                           | BOM                                                  |
| `BomRow`, BOM line                                  | BomItem. A row is only for the CSV export            |
| Divide an area                                      | Split a zone. A divider is a physical wall           |
| Supply, stock, kit, set                             | Inventory or pack                                    |
| Buffer                                              | The real size of a part, or a blocked zone           |
| Lock                                                | The name of the setting, for example fixed position  |
| `count`, `constraintsBySpace`, `system`             | Removed                                              |
