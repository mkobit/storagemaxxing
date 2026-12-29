# Feature map

## Status

The owner asked for this map on 2026-12-28.
It sets the boundary and the importance of each feature set in the wanted product.
Use it to split beads, to decide where a function belongs, and to write a Stitch prompt.

The [domain model](domain-model.md) owns the terms.
The [user journeys](user-journeys.md) own the journeys, the milestones, and the words that the user sees.
The [core architecture](core-architecture.md) owns the packages.
If this map does not agree with one of them, correct this map.

## Feature sets

| Feature set    | The question it answers                 | Objects that it changes                      | Milestone                  | Package                              |
| -------------- | --------------------------------------- | -------------------------------------------- | -------------------------- | ------------------------------------ |
| Measure        | What do I have to fill?                 | Project, Group, Space, SpaceType, Zone       | 1; groups and zones in 2a  | `domain`, `commands`                 |
| Arrange        | What goes where?                        | Layout, LayoutGrid, Base, PlacedPart         | 1                          | `fill`, `commands`                   |
| Rules          | What must stay true?                    | Rule                                         | 1; group and zone in 2a    | `domain`, `commands`                 |
| Inventory      | What can I use, and how many?           | InventoryItem, imported systems              | 1                          | `domain`, `commands`, `project-file` |
| Compare        | Which system is best here?              | None                                         | 1                          | `fill`, `bom`                        |
| BOM            | What do I buy, print, or cut?           | None, except a link that the user replaces   | 1                          | `bom`                                |
| History        | What changed, and how do I go back?     | Event                                        | 1                          | `commands`                           |
| Save and share | How do I keep it and open it elsewhere? | Saved projects                               | 1; phone to desktop in 2b  | `project-file`, `store`              |
| Catalog        | Which parts exist?                      | None. The user reads it, or imports a system | 1                          | `catalog`                            |
| Dividers       | Where do the walls go?                  | PlacedPart of the kind divider               | 3                          | Later planner                        |
| Draw channels  | Where do the cables go?                 | Holders, channels, Connection, CableRoute    | Desk                       | Later planner                        |
| Optimize       | Is there a better arrangement?          | None. It proposes a change                   | Later, when the owner asks | Later planner                        |

Measure and Arrange are the product.
Rules, Compare, and BOM make the arrangement useful.
History and Save and share protect the work of the user.
If two feature sets compete for screen space or time, the higher row in this order wins.

## Boundaries

- **Measure and Arrange:** a measurement changes rarely. A placed part changes often. Do not mix the two edit actions in one control.
- **Rules and Arrange:** a rule says what must be true. It never moves a part by itself. Fill reads the rules and moves the parts.
- **Rules and settings:** a rule is on a project, a group, a space, or a zone. A setting, for example a fixed position, is on one placed part.
- **Rules and part facts:** a rule comes from the user. A pitch, a clearance, or a mount comes from the catalog, and the user cannot edit it as a rule.
- **Inventory and Rules:** the inventory is a hard limit on the number of each part, for the full project. The user changes the count in the inventory, and not in a rule.
- **Inventory and BOM:** the inventory limits what fill can use. The BOM lists what the user must still buy.
- **Zones and dividers:** a zone is a decision and has no thickness. A divider is a physical wall.
- **Compare and Arrange:** a comparison never changes the plan. The plan changes only when the user selects a result.
- **Compare and BOM:** a comparison shows a cost summary. Only the BOM lists the items.
- **BOM and the workspace:** the BOM is the last action. It does not have a permanent place in the workspace.
- **History and Save and share:** history belongs to one project on one device. A shared link does not include it.
- **Draw channels and Optimize:** drawing records what the user wants, and needs no solver. Optimize proposes a better network, and the user accepts or rejects it. It does not move a pinned part.
- **All planners:** fill, dividers, and channels use the same spaces, zones, rules, and BOM. A new planner does not add a second rule system.

## Objects in the UI

This table supports object-oriented UX: design the objects first, then the screens that contain them.
An object looks the same and has the same actions in each place where it appears.
It covers milestones 1 and 2a. The [domain model](domain-model.md) defines each object.

| Object, in the words of the user | Contains                                   | Always shows                                                                               | Actions                                                                                                                  | Feature set |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Project                          | Groups, drawers, inventory, rules, changes | Name, units                                                                                | Rename, change units, add a group or a drawer, share, open the BOM, undo, redo                                           | Measure     |
| Group (chest or room)            | Drawers, rules                             | Name, number of drawers                                                                    | Rename, add a drawer, compare systems, open the BOM, remove                                                              | Measure     |
| Space: drawer, shelf, counter    | Zones, bases, bins, rules                  | Name, width × depth × height, shared size, totals of 100%                                  | Rename, resize (all or only this one), move to a group, add a zone, add a bin, copy the layout, compare systems, remove  | Measure     |
| Zone                             | Zones, rules                               | Name, size, "Blocked" or its height limit, its use and unused area                         | Add a bin, add a rule (a system, a height limit, blocked, leave open, or a quantity), drag, split, merge, rename, remove | Measure     |
| Base                             | Bins, plates                               | System, size in cells, its cells, where each plate ends                                    | Slide with its bins, change the type, set the largest plate, align only, remove                                          | Arrange     |
| Bin                              | Nothing                                    | Size in cells, real size, label if it has one, system icon, drawing color, real color, pin | Move, rotate, swap, pin, keep size, keep in this drawer, keep together, set its look (label, real color), remove         | Arrange     |
| Rule                             | Nothing                                    | Its text, where it applies, must or prefer, met or not met                                 | Show how it is met in each drawer, edit, change where it applies, remove                                                 | Rules       |
| Inventory item                   | Nothing                                    | Pack or part, count, number placed and left over by size, have or may buy                  | Change the count, correct a size, drag a left-over bin into a drawer, remove                                             | Inventory   |
| System                           | Parts, packs                               | Name, print or buy, result for the selected drawer or group                                | Use here                                                                                                                 | Compare     |
| Part (the type)                  | Nothing                                    | Name, size, how it mounts, source, price                                                   | Add, use as a replacement, set the look of the type                                                                      | Catalog     |
| BOM item                         | Nothing                                    | Part, dimensions, count, real color, price status, link                                    | Replace the link                                                                                                         | BOM         |
| Change                           | Nothing                                    | What changed, effect on each drawer, current or undone                                     | Go to this state                                                                                                         | History     |

The app calculates unused area, BOM items, and system results. The user cannot edit them directly.
"Must or prefer" does not apply to a height limit or to "leave open".
When a zone uses Gridfinity, show the zone and its base together. Do not add a panel for layers in milestone 1.

These are not objects: unused area, because it is what is left in a zone after the bins are placed; a layout, because the user edits it through the drawer; a grid, because the user sees it through the base or "align only"; and a shared size, a mount, and a plate, because each one is a property of another object.

When the user selects an object, the screen shows two to four actions on it, and the others are in a menu or in the details. The [object map](stitch/object-map.html) shows which.

## Not a feature

The [user journeys](user-journeys.md#out-of-scope) list what is out of scope.
Earlier mockups had these items, and the owner does not want them:

- Groups of bins by content, for example fasteners.
- Steps that the user must complete in sequence.
- Grid, cutout, or system as a part of the project dimensions.
- One lock state for a bin.
- "Generate BOM" as a main action at the top of the screen.
