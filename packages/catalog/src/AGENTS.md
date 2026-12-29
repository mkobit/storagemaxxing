# catalog/

## Responsibility

This package contains the schemas for systems, grids, grid tiles, and parts, their built-in data, pure lookup functions, and parameter validation. The legacy `BinSpec` catalogs stay beside them until the cutover.

The new types use integer `Micrometres`, one `clearancePerSide` convention, `attribution`, and an evidence status. Do not present `illustrative` or `unverified` data as vendor facts. It has no layout planning, no BOM totals, no React, and no browser APIs.

## Type Ownership

```ts-exports
AKROMILS_CATALOG
AKROMILS_PARTS
AKROMILS_SYSTEM
ALL_BINS
Attribution
AttributionSchema
BUILTIN_GRIDS
BUILTIN_GRID_TILES
BUILTIN_PARTS
BUILTIN_SYSTEMS
BinId
BinSpec
CatalogLink
CatalogLinkSchema
CatalogPrice
CatalogPriceSchema
CatalogSource
ChannelPart
ChannelPartSchema
ContainerPart
ContainerPartSchema
DimensionEvidence
DimensionEvidenceSchema
DividerPart
DividerPartSchema
EvidenceStatus
EvidenceStatusSchema
FootprintCatalog
GOLDEN_PATH_STARTER_BIN_IDS
GOLDEN_PATH_SYSTEM
GRIDFINITY_CATALOG
GRIDFINITY_GRID
GRIDFINITY_PARTS
GRIDFINITY_SYSTEM
GRIDFINITY_TILES
GRID_COMBINATIONS
GRID_PITCH_MM
Grid
GridCombination
GridSchema
GridTile
GridTileSchema
HardwareItem
HardwareItemSchema
HardwareRule
HardwareRuleSchema
HolderPart
HolderPartSchema
InstallationRequirement
NonNegativeLengthSchema
OPENGRID_CATALOG
OPENGRID_GRID
OPENGRID_PARTS
OPENGRID_SYSTEM
OPENGRID_TILES
ParamError
ParamErrorReason
ParamSpec
ParamSpecSchema
ParamSpecs
ParamSpecsSchema
ParamValidation
Part
PartIdSchema
PartSchema
PlacedPartFootprint
PositiveLengthSchema
SCHALLER_CATALOG
SCHALLER_PARTS
SCHALLER_PART_0
SCHALLER_PART_1
SCHALLER_PART_2
SCHALLER_PART_3
SCHALLER_PART_4
SCHALLER_PART_5
SCHALLER_PART_6
SCHALLER_PART_7
SCHALLER_SYSTEM
StorageSystem
StorageSystemSchema
System
SystemSchema
binId
binsForDepth
catalogEntryShape
clearanceFromTotal
createBasePartSchema
createPartDimensionsSchema
findBinById
findGridById
findGridPitch
findGridTileById
findPartById
findSystemById
occupiedLength
partsForSystems
placedPartFootprint
validateParams
```

## Import Rules

- **May import from**: `geometry/`, `domain/`
- **Must not import from**: `project-file/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: All exports must be frozen `as const` or `ReadonlyArray`. No runtime mutation. Pure functions for lookups only.
