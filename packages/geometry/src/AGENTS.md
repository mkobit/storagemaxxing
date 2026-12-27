# geometry/

## Responsibility

This package contains Euclidean spatial primitives and pure mathematics. It handles concepts related strictly to math and space, without any domain-specific application concepts.

## Type Ownership

```ts-exports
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
formatDim
formatFraction
formatUmAsInches
formatUmAsMm
inToMm
inches
inchesToUm
intersectIntervals
intersectRects
intervalContains
intervalLength
intervalsOverlap
maxUm
micrometres
minUm
mm
mmToIn
mmToUm
mulUm
outlineArea
outlineBounds
parseDim
parseFraction
parseInchesToUm
parseMmToUm
partitionSpace
projectPoint
rectArea
rectBottom
rectContains
rectRight
rectsOverlap
subUm
subtractInterval
subtractRect
subtractRects
umToInches
umToMm
```

## Import Rules

- **May import from**: Nowhere. This package must have zero internal dependencies to other `src/` packages.
- **Must not import from**: ANY other `src/` package.
- **Other rules**: Must be entirely pure functions with no side effects.
