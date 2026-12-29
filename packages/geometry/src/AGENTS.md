# geometry/

## Responsibility

This package contains Euclidean spatial primitives and pure mathematics. It handles concepts related strictly to math and space, without any domain-specific application concepts.

## Rules

- A `Region` is a list of rectangles that do not overlap. It can be an L, a ring, or several pieces. Use the functions in `Region.ts`, because the same region can have different lists.
- Only `Outline.ts`, `OutlineEdit.ts`, and `outlineRegion` know the kinds of outlines. A new kind must fail to compile there, or give a failure, and not a wrong result.

## Type Ownership

```ts-exports
Axis
AxisSpan
CABINET_PROJECTION
Dimensions2D
Dimensions2DSchema
Dimensions3D
GridDimensions
Inches
InchesSchema
Interval
Micrometres
MicrometresSchema
Millimeters
ObliqueProjection
Outline
OutlineSchema
Point2D
Point2DSchema
Point3D
Rect
Rect2D
Rect2DSchema
Region
SpacePartition
UM_PER_INCH
UM_PER_MM
addUm
createDimensions2D
createDimensions3D
createGridDimensions
createInterval
createPoint2D
createPoint3D
createRect
createRect2D
fitOutline
formatDim
formatFraction
formatUmAsInches
formatUmAsMm
inToMm
inches
inchesToUm
intersectIntervals
intersectRects
intersectRegions
intervalContains
intervalLength
intervalsOverlap
maxUm
micrometres
minUm
mm
mmToIn
mmToUm
moveOutlineEnd
mulUm
outlineArea
outlineBounds
outlineContains
outlineContainsPoint
outlineRegion
outlineSpan
outlinesOverlap
parseDim
parseFraction
parseInchesToUm
parseMmToUm
partitionSpace
placeOutline
projectPoint
rectArea
rectBottom
rectContains
rectRight
rectsOverlap
regionArea
regionContains
regionPieces
splitOutline
subUm
subtractInterval
subtractRect
subtractRects
subtractRegion
umToInches
umToMm
uniteOutlines
```

## Import Rules

- **May import from**: Nowhere. This package must have zero internal dependencies to other `src/` packages.
- **Must not import from**: ANY other `src/` package.
- **Other rules**: Must be entirely pure functions with no side effects.
