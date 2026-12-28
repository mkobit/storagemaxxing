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

| Feature set    | The question it answers                 | Objects that it changes                                  | Milestone                  | Package                 |
| -------------- | --------------------------------------- | -------------------------------------------------------- | -------------------------- | ----------------------- |
| Spaces         | What do I have to fill?                 | Project, Group, Surface, SurfaceShape, Area, Obstruction | 1; groups and areas in 2a  | `domain`, `commands`    |
| Arrange        | What goes where?                        | Layout, GridInstallation, Placement                      | 1                          | `fill`, `commands`      |
| Rules          | What must stay true?                    | Constraint                                               | 1; group and area in 2a    | `domain`, `commands`    |
| Compare        | Which system is best here?              | None                                                     | 1                          | `fill`, `bom`           |
| BOM            | What do I buy, print, or cut?           | None, except a link that the user replaces               | 1                          | `bom`                   |
| History        | What changed, and how do I go back?     | Event                                                    | 1                          | `commands`              |
| Save and share | How do I keep it and open it elsewhere? | Saved projects                                           | 1; phone to desktop in 2b  | `project-file`, `store` |
| Catalog        | Which parts exist?                      | None. The user reads it                                  | 1                          | `catalog`               |
| Dividers       | How do I divide this area?              | Placement of a divider                                   | 3                          | Later planner           |
| Draw channels  | Where do the cables go?                 | Holder and channel placements, Connection, CableRoute    | Desk                       | Later planner           |
| Optimize       | Is there a better arrangement?          | None. It proposes a change                               | Later, when the owner asks | Later planner           |

Spaces and Arrange are the product.
Rules, Compare, and BOM make the arrangement useful.
History and Save and share protect the work of the user.
If two feature sets compete for screen space or time, the higher row in this order wins.

## Boundaries

- **Spaces and Arrange:** a space is a measurement and changes rarely. A placement changes often. Do not mix the two edit actions in one control.
- **Rules and Arrange:** a rule says what must be true. It never moves a part by itself. Fill reads the rules and moves the parts.
- **Rules and part facts:** a rule comes from the user. A pitch, a clearance, or a port comes from the catalog, and the user cannot edit it as a rule.
- **Compare and Arrange:** a comparison never changes the plan. The plan changes only when the user selects a result.
- **Compare and BOM:** a comparison shows a cost summary. Only the BOM lists the items.
- **BOM and the workspace:** the BOM is the last action. It does not have a permanent place in the workspace.
- **History and Save and share:** history belongs to one project on one device. A shared link does not include it.
- **Draw channels and Optimize:** drawing records what the user wants, and needs no solver. Optimize proposes a better network, and the user accepts or rejects it. It does not move a part with a fixed position.
- **All planners:** fill, dividers, and channels use the same surfaces, obstructions, rules, and BOM. A new planner does not add a second rule system.

## Objects in the UI

This table supports object-oriented UX: design the objects first, then the screens that contain them.
An object looks the same and has the same actions in each place where it appears.

| Object, in the words of the user | Contains               | Always shows                                            | Actions                                                                                              | Feature set |
| -------------------------------- | ---------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------- |
| Project                          | Groups, rules, history | Name, units                                             | Rename, change units, share, open the BOM                                                            | Spaces      |
| Group (chest or room)            | Drawers, rules         | Name, number of drawers                                 | Add a drawer, rename, compare systems, open the BOM                                                  | Spaces      |
| Drawer, counter, or desk         | Areas, boxes, rules    | Name, width × depth × height, space totals of 100%      | Resize, add a box, reserve a region, copy the layout, compare systems, remove                        | Spaces      |
| Area                             | Boxes, rules           | Name, size                                              | Resize, add a rule                                                                                   | Spaces      |
| Reserved region                  | Nothing                | Size, height limit if it has one                        | Move, resize, remove                                                                                 | Spaces      |
| Box                              | Nothing                | Size, size color, part color, label, each fixed state   | Move, rotate, swap, fix position, fix size, fix drawer, keep together, label, set part color, remove | Arrange     |
| Empty space                      | Nothing                | Size and one reason                                     | Add a box, only if the reason is free                                                                | Arrange     |
| Rule                             | Nothing                | Its text, its level, must or prefer, met or not met     | Edit, change the level, remove                                                                       | Rules       |
| System                           | Parts                  | Name, print or buy, result for the selected level       | Use here                                                                                             | Compare     |
| BOM line                         | Nothing                | Part, dimensions, count, part color, price status, link | Replace the link                                                                                     | BOM         |
| Change                           | Nothing                | What changed, effect on each drawer, current or undone  | Go to this state                                                                                     | History     |

The app calculates empty space, BOM lines, and system results. The user cannot edit them directly.
Undo and redo are actions of the project, because one change can affect more than one drawer.

## Not a feature

The [user journeys](user-journeys.md#out-of-scope) list what is out of scope.
Earlier mockups had these items, and the owner does not want them:

- Groups of boxes by content, for example fasteners.
- Steps that the user must complete in sequence.
- Grid, cutout, or system as a part of the project dimensions.
- One lock state for a box.
- "Generate BOM" as a main action at the top of the screen.
