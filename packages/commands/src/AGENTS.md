# commands/

## Responsibility

This package is the only way to change a plan. It contains pure functions: one entry point for all commands, and the history navigation. The UI and, later, the WebMCP tools use the same commands.

It does not calculate a BOM, save data, or read the clock.

## Rules

- `applyCommand` changes a plan. `undo`, `redo`, and `jumpToEvent` apply saved slices; they do not refill and do not add an event.
- A failure has a typed reason and changes nothing. A command that changes nothing is the failure `no-change`. No function throws.
- To add a command, add its schema to `PlanCommand.ts` and its handler to a `*Handlers.ts` file. A handler only edits the project. `applyCommand` does the refill, the validation, the effects, and the event.
- The refill finds the affected spaces from the data that a layout depends on (`affectedSpaces.ts`), not from the command. Names, units, and links are not in that data. A handler sets `refill: "none"` only for a label or a color, so that other parts do not move while the user types.
- A "keep at least" rule with a total also affects all spaces of its scope. A rule with a count for each space does not. Spaces that can use the same part of the inventory share its count, so `withRefillPartners` refills them together.
- `keepOthers` on `addPart`, `movePart`, `removePart`, and `setPartPinned` is a change by hand without a refill. The part can overlap others, and `layoutEffects` reports the conflict. The planner uses it, so that a drag moves only one bin. The command `refill` arranges the other parts when the user asks.
- `planEffects` compares two projects. Thus a command and its redo give the same effects.
- `satisfied` is reported only for a hard systems rule or a "keep at least" rule, and not for a maximum height or "leave open", that is in force on an affected space and is not broken on any space.
- A move by hand sets the fixed position to `prefer`. Only `setPartPinned` sets `must`, and it also releases it. `must` prevents a move, a rotation, and a swap. Fixed size prevents a swap to a different width, depth, or height. Fixed space prevents a move to another space. Remove and copy are possible, because the user names the part or the space.
- A resize of a space that leaves nothing of a zone fails with `zone-would-disappear`. It does not remove the zone and its rules silently.
- Each command that would make two zones with a choice rule partly overlap fails with `zones-conflict`, which names the two zones. `applyCommand` checks this for all commands, so a handler does not.
- To move, resize, or remove a zone does not change the zones inside it.
- `copyLayout` replaces the parts and grids of the target. All copied parts get the origin `user`, so a refill keeps them. The grids and the bases get new IDs. Connections and cable routes are not copied yet; the desk milestone must add them.
- `setBase` adds or changes a base, and `removeBase` keeps the grid, the zones, and the parts. `slideGrid` and `rotateGrid` move the grid with its base and its parts, also the pinned ones, and are refused outside the space, in a blocked zone, or on a different grid. `setBase` and `removeBase` save `baseChoice`, so that a refill respects them. `releaseGrid` gives the grid back to fill and cancels "align only".
- `partMount.ts` selects the mount of a part that the user adds, moves, rotates, or swaps. A handler does not write a mount itself.
- `applyCommand` refuses each command that places more of a part than the inventory has (`inventoryLimit.ts`). A handler does not check it. Only the parts and the bases that a refill keeps count, because an automatic one gives way. Without a refill, all parts count. A lower count is accepted, and the placed parts stay.
- `removeInventoryItem` keeps the placed parts. `removeImportedSystem` fails with `system-in-use` while a rule or a kept part names the system. In other cases, its inventory items, looks, links, and automatic parts go away with it.
- `importDocument` adds the systems, looks, inventory items, and spaces of one import document as one event. It fills only the new spaces, and adds a "prefer" rule for the imported systems to each new group and each new space without a group. Without a new space, it changes no layout. It fails with `system-exists` when the project has one of the systems, and then adds nothing.
- A command gets the built-in catalog in its context. Use `projectCatalog` with the project before or after the change to find the imported parts.
- IDs come from `idSeed`: `seed.0` for an entity of a command, and `seed-0` for a part from fill.
- A length in a command is not more than 10 m, so that all sums and areas are exact.

## Type Ownership

```ts-exports
chooseMount
ChosenMount
MountRequest
PartChoice
CommandByKind
CommandContext
CommandHandlers
CommandResult
CommandTools
Draft
LayoutView
NavigationResult
Placement
Plan
PlanCommand
PlanCommandSchema
PlanEffects
PlanFailure
refuseGridPlace
settleMount
SpaceSize
TargetEntity
allSpaceIds
applyCommand
editZone
findZone
fitZones
importDocumentHandler
partHandlers
changedSpaces
copyLayoutHandler
coversSpace
dissolveSmallGroups
draftOf
dropUnusedSpaceType
failure
findSpace
gridHandlers
groupHandlers
hasSameSize
importHandlers
inventoryHandlers
jumpToEvent
keepTogetherHandlers
mapPlacedParts
moveEdge
newProjectIds
planEffects
projectHandlers
recountedSpaces
redo
refillDraft
refuseAboveInventory
refusePartChoice
refuseRule
replaceZone
ruleHandlers
sharedFields
spaceHandlers
undo
unknownTarget
updateSpace
withCountPartners
withHeld
withoutOwnGrid
withPlacedParts
withRefillPartners
withZones
withoutKeepTogether
withoutZoneRules
zoneEdgeHandlers
zoneHandlers
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`, `fill/`
- **Must not import from**: `project-file/`, `bom/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: The BOM is read-only and never saved, so this package does not need `bom/`. Strictly functional and immutable. No React, no browser APIs, no random values, no clock, no thrown errors, no barrel `index.ts`.
