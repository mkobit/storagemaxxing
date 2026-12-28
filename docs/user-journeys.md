# User journeys

## Status

This is the result of the discussions with the owner from 2026-12-25 to 2026-12-28 (sm-nagj.1, sm-l9t3.1, sm-nagj.8).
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
A pack or a set of boxes that the user has is a list of containers, so it agrees with this rule.

## Why this app exists

The user measured a drawer and asks: which system is best here, and what do I buy or print?
The app compares and mixes systems from different makers, and both printed and purchased parts.
Automatic layout is how it gives the answer.
[Gridfinity Layout Tool](https://github.com/andymai/gridfinity-layout-tool) is the nearest product and already plans Gridfinity drawers well.
Its license is AGPL-3.0, so use its ideas but do not copy its code.

## Words

The [domain model](domain-model.md) defines each term and the word for it on the screen.
Do not show "surface", "constraint", "hard", or "soft" to the user.
If rules cannot all be true, the app shows "Does not fit" with the reason.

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
4. The user swaps, moves, or adds bins, and blocks zones where nothing can go. The app refills the space around the bins that the user changed or fixed.
5. If something does not fit, the app shows where and why.
6. The user gets the BOM. Each part has its dimensions and, where possible, a link to a store or to a tool that makes the printable file.

### 2. Plan a chest as one group

1. The user creates a group for the chest and says that it has three drawers of the same size.
2. The user sets rules for all drawers, for example one preferred system, or at least six small bins in total or in each drawer. The user selects a rule and sees which bins meet it in each drawer.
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
On the phone, the user can make small changes, for example swap a bin or fix its position.

### 4. Combine systems in one drawer

This journey comes after journeys 1 to 3.

1. The user makes zones in a drawer and gives each zone a different system.
2. The user combines a divider system, for example [Neogrid](https://www.handsonkatie.com/neogrid), with a bin system.
3. The output includes a print list and a cut list for sheet material.

### 5. Plan the underside of a desk

The first real case is the owner's Jarvis standing desk (sm-34xl).
It has the same priority as the chest.

1. The user enters the size of the desk and blocks the zones of the frame bars.
2. The user puts an openGrid grid on the underside.
3. The user places devices with holders.
4. The user draws cable routes between the devices, and the app selects the channels.
5. The user gets the BOM, which includes the grid tiles, channels, and holders.

The owner wants Underware 2.0. Its source uses a 25 mm grid by default and has no openGrid snap.
"Underware for openGrid" is a different set of parts for the 28 mm grid.
Select the part set before the catalog work starts (sm-34xl.1).

### 6. Try containers before you buy them

This journey shows the promise of the app in the shortest time, so it is in milestone 1 with journey 1.
The user found a product, for example a pack of 25 drawer bins, or has containers at home.
The question is: how do these fit in my drawers?

1. The user gives the store page and a prompt from the app to their own AI. The AI makes a document in the import format of the app. The app does not read the store page.
2. The user pastes the document, and sets the number of packs. The app shows the parts, their counts, and that the sizes come from a listing.
3. The user enters the drawers, or the document has them.
4. The app fills the drawers immediately, and shows how many bins fit, how many are left over for each size, and the used area of each drawer.
5. The user drags a left-over bin into a drawer, moves a bin to a different drawer, or swaps a size. The app refills the space around these bins.
6. The user corrects a size, or blocks a strip at the edge, and sees the new result.
7. The user compares: one pack, two packs, a different pack, or Gridfinity.
8. The BOM shows how many packs to buy and which bins stay unused.

The same journey must work with a few calls from an AI agent, with the same import document (sm-mol-0nyf).
The user sees each change of the agent in the drawing and can undo it.

Grid systems, mixed systems, and later stacking add to this journey. They do not replace it.

## Milestones

| Milestone            | Contents                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. One drawer        | Journeys 1 and 6, and a shared link that never replaces other plans                                                                                                                                                                                               |
| 2a. The chest        | Journey 2, and zones with their own rules in one system                                                                                                                                                                                                           |
| 2b. Phone to desktop | Journey 3                                                                                                                                                                                                                                                         |
| 3. Mixed systems     | Journey 4, and physical dividers                                                                                                                                                                                                                                  |
| Desk                 | Journey 5. It starts after the shared core of milestone 1 and can run in parallel with 2a and 2b                                                                                                                                                                  |
| 4. Later             | Photo as a background to trace (sm-eh4l), sign-in and sync, saved versions, automatic photo recognition, full design on the phone, outlines that are not rectangles, explanation of rules that conflict, notes on a bin (for example embossed text), stacked bins |

The data model must include zones and bases from milestone 1, also when the user sees only one zone.

The shared core is the surface, zone, grid, base, placed part, and BOM, with saved plans.
Complete it first, because the chest and the desk both use it.

## Out of scope

- Printable files (STL, STEP, 3MF) and bin design. The app links to tools that make them.
- A store, a price tracker, and automatic reading of store pages.
- Pegboard and wall-mounted storage.

## Current end-to-end tests

These tests in `apps/web/e2e/` cover behavior of the current app, from the earlier journeys.
Keep them until the new journeys have tests.

- `workshop-drawer-planning.spec.ts`
- `multi-space-bom.spec.ts`
- `akromils-bin-selection.spec.ts`
- `constraint-edit-refresh.spec.ts`
- `multi-space-round-trip.spec.ts`
