# commands/

## Responsibility

This package is the only way to change a plan. It contains pure functions: one entry point for all commands, and the history navigation. The UI and, later, the WebMCP tools use the same commands.

It does not calculate a BOM, save data, or read the clock.

## Rules

- `applyCommand` changes a plan. `undo`, `redo`, and `jumpToEvent` apply saved slices; they do not refill and do not add an event.
- A failure has a typed reason and changes nothing. A command that changes nothing is the failure `no-change`. No function throws.
- To add a command, add its schema to `PlanCommand.ts` and its handler to a `*Handlers.ts` file. A handler only edits the project. `applyCommand` does the refill, the validation, the effects, and the event.
- The refill finds the affected surfaces from the data that a layout depends on (`affectedSurfaces.ts`), not from the command. Names, units, and links are not in that data. A handler sets `refill: "none"` only for a label or a color, so that other boxes do not move while the user types.
- A "keep at least" rule also affects all surfaces of its scope, because its count is a total.
- `planEffects` compares two projects. Thus a command and its redo give the same effects.
- `satisfied` is reported only for a hard systems rule or a "keep at least" rule that is in force on an affected surface and is not broken on any surface.
- Fixed position prevents a move and a rotation. Fixed size prevents a swap to a different width, depth, or height. Fixed surface prevents a move to another surface. Remove and copy are possible, because the user names the box or the surface.
- A resize that leaves no space for an area fails with `area-would-disappear`. It does not remove the area and its rules silently.
- `copyLayout` replaces the boxes and grids of the target. All copied boxes get the origin `user`, so a refill keeps them. A grid keeps its origin, but all grids become grids of the user when one does not start at the corner of an area of the target. Connections and cable routes are not copied yet; the desk milestone must add them.
- IDs come from `idSeed`: `seed.0` for an entity of a command, and `seed-0` for a box from fill.
- A length in a command is not more than 10 m, so that all sums and areas are exact.

## Type Ownership

```ts-exports
BoxPart
CommandByKind
CommandContext
CommandHandlers
CommandResult
CommandTools
Draft
LayoutView
NavigationResult
Plan
PlanCommand
PlanCommandSchema
PlanEffects
PlanFailure
SurfaceSize
TargetEntity
allSurfaceIds
applyCommand
boxHandlers
changedSurfaces
copyLayoutHandler
coversSurface
dissolveSmallGroups
draftOf
dropUnusedShape
failure
findSurface
fitAreas
groupHandlers
hasSameSize
jumpToEvent
keepTogetherHandlers
mapPlacements
newProjectIds
obstructionHandlers
planEffects
projectHandlers
redo
refillDraft
refuseBoxPart
ruleHandlers
sharedFields
surfaceHandlers
undo
unknownTarget
updateSurface
withCountPartners
withPlacements
withoutKeepTogether
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`, `project-file/`, `fill/`, `bom/`
- **Must not import from**: `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Import only from `geometry/`, `domain/`, `catalog/`, and `fill/`. Never import from `bom/`, because the BOM is read-only and never saved. The linear lint order permits `project-file/` and `bom/`, but the architecture does not. Strictly functional and immutable. No React, no browser APIs, no random values, no clock, no thrown errors, no barrel `index.ts`.
