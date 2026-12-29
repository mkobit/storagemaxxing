# fill/

## Responsibility

This package fills spaces with containers, gives one reason for each empty region, and compares storage systems. It contains pure functions only. The caller supplies the catalog data and the ID seed.

It does not divide areas, route channels, apply holder plug clearance, optimize, or calculate a BOM.

## Rules

- The entry points are `fillSpace`, `fillScope`, `fillSpaceList`, `spaceGaps`, `layoutEffects` (in `Fill.ts`), and `compareSystems` (in `Compare.ts`).
- A refill keeps each part for which `isKeptOnRefill` is true, unchanged. Problems of kept parts are effects, not repairs.
- The mix rule: for each system in the order of preference, put one part of each size from the largest to the smallest, and repeat until no part fits. For one size, the tallest part goes first.
- An area gets a new grid only when a part uses it, also when that part is a kept part. The grid starts at the corner of the area. One area does not get two overlapping grids.
- Fill keeps each grid for which `isGridKeptOnRefill` is true, and builds the other grids again. Comparison also removes the grids of other systems that no kept part uses.
- Gap reasons come from maximal empty rectangles (`splitFree`), not from a division into strips.
- `FillBox` is the internal rectangle. It avoids schema validation in the inner loops.

## Type Ownership

```ts-exports
Barrier
FillArea
FillBox
FillCatalog
FillRequest
FillScope
FillSettings
Lattice
PackState
PartDemand
PartVariant
PlanGrid
ResolvedPart
ResolvedLayout
ScopeFill
Spot
SpaceFill
SpaceModel
SystemCapabilities
SystemComparison
UnresolvedPlacedPart
VariantCells
allowedContainers
areaContext
areaDemands
blockingCount
boxArea
partConflicts
boxContains
boxesOverlap
clipBox
compareSystems
countEffects
createPackState
fillLayout
fillScope
fillSpace
fillSpaceList
firstSpot
fullCells
gapsOf
isEmptyBox
isUsableContainer
latticesFor
layoutEffects
layoutGaps
maximalEmptyBoxes
modelSpace
newIds
packArea
reachableBoxes
resolveParts
sharesEdge
splitFree
spaceGaps
systemCapabilities
takeBoxes
toFillBox
toFillRect
totalBoxArea
variantsOf
withoutReplaced
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`
- **Must not import from**: `project-file/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser APIs, no random values, no clock, no thrown errors, no barrel `index.ts`.
