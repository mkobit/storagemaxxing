# fill/

## Responsibility

This package fills surfaces with containers, gives one reason for each empty region, and compares storage systems. It contains pure functions only. The caller supplies the catalog data and the ID seed.

It does not divide areas, route channels, apply holder plug clearance, optimize, or calculate a BOM.

## Rules

- The entry points are `fillSurface`, `fillScope`, `fillSurfaceList`, `surfaceGaps`, `layoutEffects` (in `Fill.ts`), and `compareSystems` (in `Compare.ts`).
- A refill keeps each box for which `isKeptOnRefill` is true, unchanged. Problems of kept boxes are effects, not repairs.
- The mix rule: for each system in the order of preference, put one box of each size from the largest to the smallest, and repeat until no box fits. For one size, the tallest part goes first.
- An area gets a new grid only when a box uses it, also when that box is a kept box. The grid starts at the corner of the area. One area does not get two overlapping grids.
- Fill keeps each grid for which `isGridKeptOnRefill` is true, and builds the other grids again. Comparison also removes the grids of other systems that no kept box uses.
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
ResolvedBox
ResolvedLayout
ScopeFill
Spot
SurfaceFill
SurfaceModel
SystemCapabilities
SystemComparison
UnresolvedPlacement
VariantCells
allowedContainers
areaContext
areaDemands
blockingCount
boxArea
boxConflicts
boxContains
boxesOverlap
clipBox
compareSystems
countEffects
createPackState
fillLayout
fillScope
fillSurface
fillSurfaceList
firstSpot
fullCells
gapsOf
isEmptyBox
isUsableContainer
latticesFor
layoutEffects
layoutGaps
maximalEmptyBoxes
modelSurface
newIds
packArea
reachableBoxes
resolveBoxes
sharesEdge
splitFree
surfaceGaps
systemCapabilities
takeBoxes
toFillBox
toFillRect
totalBoxArea
variantsOf
withoutReplaced
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`, `project-file/`
- **Must not import from**: `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Import only from `geometry/`, `domain/`, and `catalog/`. The linear lint order permits `project-file/`, but the architecture does not. Strictly functional and immutable. No React, no browser APIs, no random values, no clock, no thrown errors, no barrel `index.ts`.
