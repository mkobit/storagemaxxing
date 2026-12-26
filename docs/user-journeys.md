# User journeys

## Status

This is the result of the discussions with the owner on 2026-12-25 and 2026-12-26 (sm-nagj.1, sm-l9t3.1).
It replaces the five journeys from sm-vj2v.
It describes the wanted product, not the current app.
See the [UI inventory](ui-inventory.md) for what the app does today.

## Role

**Space planner.**
A person who organizes drawers and counter surfaces with printed or purchased organizers.
The first real case is the owner's IKEA STORKLINTA chest: three drawers of the same size, for 3D printing supplies and tools.

## Job statement

When I have a space to organize, I want to measure it, see what each organizer system can do in it, and adjust a suggested layout, so that I buy or print only parts that fit.

The user starts from the space and the containers that fit in it, not from a list of things to store.

## Why this app exists

The user measured a drawer and asks: which system is best here, and what do I buy or print?
The app compares and mixes systems from different makers, and both printed and purchased parts.
Automatic layout is how it gives the answer.
[Gridfinity Layout Tool](https://github.com/andymai/gridfinity-layout-tool) is the nearest product and already plans Gridfinity drawers well.
Its license is AGPL-3.0, so use its ideas but do not copy its code.

## Words

The [domain model](domain-model.md) defines the terms for code, beads, and design documents.
The user sees simpler words:

| Domain term                              | Word that the user sees                              |
| ---------------------------------------- | ---------------------------------------------------- |
| Surface                                  | Drawer, counter, or desk                             |
| Hard constraint                          | Fixed position, fixed size, or keep at least (count) |
| Soft constraint                          | Prefer                                               |
| Obstruction                              | Reserve                                              |
| BOM                                      | BOM                                                  |
| Hard constraints that cannot all be true | Does not fit, with the reason                        |

Do not show "surface", "constraint", "hard", or "soft" to the user.

The drawing is the main tool. Forms support it.

The app is one workspace, not a sequence of steps.
One project holds the full home, with a group for each chest or room.
The user can keep several drawers open together, and sees the rules for the project, the group, and each drawer.
A history shows each change and its effect. The user can undo, or go back to any change.
The BOM is the last action. It does not use space in the workspace.
The UI design is open and continues in epic sm-l9t3.

## Journeys

### 1. Plan one drawer

This is the core journey.

1. The user enters the width, depth, and height of the drawer.
2. The app compares the systems for that drawer: use of space, capacity, and capabilities.
3. The user selects a system and sees a full suggested layout.
4. The user swaps, moves, adds, or locks boxes, and reserves regions. The app refills the space around the locked boxes.
5. If something does not fit, the app shows where and why.
6. The user gets the BOM. Each part has its dimensions and, where possible, a link to a store or to a tool that makes the printable file.

### 2. Plan a chest as one group

1. The user creates a group for the chest and says that it has three drawers of the same size.
2. The user sets constraints for all drawers, for example one preferred system.
3. Each drawer gets its own layout. The user can copy a layout from one drawer to another.
4. A size correction updates all linked drawers.
5. The BOM shows the total for the chest, and the list for each drawer. The user can export it, for example as CSV.

### 3. Measure on the phone and design on the desktop

1. The user stands at the drawer with a tape measure and enters the sizes on the phone.
2. The user compares systems and looks at the layout on the phone.
3. The user sends a link to the desktop.
4. The desktop asks whether to add a new project or to update an existing one. It does not replace other projects.
5. The user does the detailed design with drag and drop on the desktop.
6. The user opens the BOM on the phone in the store or at the printer.

Target devices are modern iPhones, modern Pixel phones, and desktop browsers.
On the phone, the user can make small changes, for example swap or lock a box.

### 4. Combine systems in one drawer

This journey comes after journeys 1 to 3.

1. The user divides a drawer into areas and gives each area a different system.
2. The user combines a divider system, for example [Neogrid](https://www.handsonkatie.com/neogrid), with a bin system.
3. The output includes a print list and a cut list for sheet material.

### 5. Plan the underside of a desk

The first real case is the owner's Jarvis standing desk (sm-34xl).
It has the same priority as the chest.

1. The user enters the size of the desk and reserves the regions of the frame bars.
2. The user puts an openGrid grid on the underside.
3. The user places devices with holders.
4. The user draws cable routes between the devices, and the app selects the channels.
5. The user gets the BOM, which includes the grid tiles, channels, and holders.

The owner wants Underware 2.0. Its source uses a 25 mm grid by default and has no openGrid snap.
"Underware for openGrid" is a different set of parts for the 28 mm grid.
Select the part set before the catalog work starts (sm-34xl.1).

## Milestones

| Milestone            | Contents                                                                                                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. One drawer        | Journey 1, and a shared link that never replaces other plans                                                                                                                                                                                              |
| 2a. The chest        | Journey 2, and areas with their own constraints in one system                                                                                                                                                                                             |
| 2b. Phone to desktop | Journey 3                                                                                                                                                                                                                                                 |
| 3. Mixed systems     | Journey 4, and physical dividers                                                                                                                                                                                                                          |
| Desk                 | Journey 5. It starts after the shared core of milestone 1 and can run in parallel with 2a and 2b                                                                                                                                                          |
| 4. Later             | Photo as a background to trace (sm-eh4l), sign-in and sync, saved versions, automatic photo recognition, full design on the phone, outlines that are not rectangles, explanation of constraints that conflict, notes on a box (for example embossed text) |

The data model must include areas from milestone 1, also when the user cannot see them.

The shared core is the surface, obstruction, grid, placement, and parts list, with saved plans.
Complete it first, because the chest and the desk both use it.

## Out of scope

- Printable files (STL, STEP, 3MF) and bin design. The app links to tools that make them.
- Stacking. Height is only a limit on what fits.
- Pegboard and wall-mounted storage.

## Current end-to-end tests

These tests in `apps/web/e2e/` cover behavior of the current app, from the earlier journeys.
Keep them until the new journeys have tests.

- `workshop-drawer-planning.spec.ts`
- `multi-space-bom.spec.ts`
- `akromils-bin-selection.spec.ts`
- `constraint-edit-refresh.spec.ts`
- `multi-space-round-trip.spec.ts`
