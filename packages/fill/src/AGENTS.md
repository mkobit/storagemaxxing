# fill/

## Responsibility

This package fills spaces with containers, gives one reason for each empty region, and compares storage systems. It contains pure functions only. The caller supplies the catalog data and the ID seed.

It does not make zones, route channels, apply holder plug clearance, optimize, or calculate a BOM.

## Rules

- The entry points are `fillSpace`, `fillScope`, `fillSpaceList`, `spaceGaps`, `layoutEffects` (in `Fill.ts`), `compareSystems` (in `Compare.ts`), and `partUsage` (in `PartUsage.ts`).
- A refill keeps each part for which `isKeptOnRefill` is true, unchanged. Problems of kept parts are effects, not repairs.
- The mix rule: for each system in the order of preference, put one part of each size from the largest to the smallest, and repeat until no part fits. For one size, the tallest part goes first.
- Fill never uses more of a part than the inventory has (`Stock.ts`). Parts with a count do not use the mix rule: they go from the largest size to the smallest, and before the parts without a count. `held` keeps the parts that a "keep at least" rule needs on a later space.
- The count of the inventory does not change the gaps. A place is free if an allowed part fits there.
- `fillRegions` divides a space at the edge of each zone that has not only a height limit. A region can be an L or a ring. Fill treats it as one region, so do not divide it into rectangles before a search for a position.
- `fillRegions` finds the rules of a region from all zones that contain it, with the inner zone first. All height limits apply together.
- Fill follows the mounts of a part (`mountRank`), and has no special case for a system. The first mount that is possible is used. A loose part does not go on the cells of a grid.
- A new grid exists only when a part uses it. It starts at the corner of the bounds of its area (`supportAreas`), and has one list of cells without the blocked ones. One grid goes below several zones that allow the same systems, but a part does not cross the edge of a zone.
- A part on a grid uses full cells (`occupied`), also when its body is smaller.
- Fill keeps each grid for which `isGridKept` is true: a grid of the user, or a grid below a kept part. It builds the other grids again. Comparison also removes the grids of other systems that no kept part uses.
- A part counts for a zone only if its complete nominal footprint is in the zone. `quantityResults` (in `KeepCounts.ts`) gives the parts that count for each quantity rule, also when it is met.
- Gap reasons come from maximal empty rectangles (`splitFree`), not from a division into strips.
- `FillBox` is the internal rectangle. It avoids schema validation in the inner loops.
- `BaseClaims.ts` decides which grid gets a base when the inventory has too few: first the grids with a `baseChoice`, then the "keep at least" rules for parts that need a base.

## Type Ownership

```ts-exports
Barrier
BaseClaim
baseLimit
basesBelow
blockedBoxes
cellsIn
chosenBases
FillArea
FillBox
FillCatalog
FillRegion
FillRequest
FillScope
FillSettings
grantedClaims
GridNeed
gridNeedOf
GridScene
isGridKept
isInGrid
isMountPermitted
isOnArea
isOnClaim
Lattice
LeftOverReason
layoutGridsOf
listBases
PackState
partArea
PartDemand
PartUsage
PartVariant
PlanGrid
QuantityResult
partLongSide
planGridOf
putGrid
ResolvedPart
ResolvedLayout
savedGridOf
savedScene
ScopeFill
settleGrids
Spot
SpaceFill
SpaceModel
Stock
StockUse
supportAreas
SystemCapabilities
SystemComparison
UnresolvedPlacedPart
allowedContainers
allowedVariants
blockingCount
boundsOf
boxArea
coverBox
fillRegions
hasSpot
hasStock
inventoryEffects
isLimited
maximalBoxesIn
overlapsRegion
packRegion
partConflicts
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
gapsOf
isEmptyBox
isUsableContainer
latticesFor
layoutEffects
layoutGaps
maximalEmptyBoxes
modelSpace
newIds
partUsage
reachableBoxes
quantityResults
regionDemands
resolveParts
sharesEdge
splitFree
spaceGaps
stockOf
systemCapabilities
takeBoxes
takeFromStock
toFillBox
toFillRect
totalBoxArea
variantsOf
withoutReplaced
zoneConflicts
zoneContext
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`
- **Must not import from**: `project-file/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser APIs, no random values, no clock, no thrown errors, no barrel `index.ts`.
