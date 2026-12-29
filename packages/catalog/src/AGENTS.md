# catalog/

## Responsibility

This package contains the built-in systems, parts, bases, and grids, the schema of a grid, pure lookup functions, and parameter validation. The schemas of a system, a part, and a pack are in `domain/`, because a project saves the systems that the user imports. The legacy `BinSpec` catalogs stay beside them until the cutover.

`projectCatalog` joins the built-in catalog and the imported systems of a project. Give its result to each lookup and calculation, and do not join them in another place.

The new types use integer `Micrometres`, one `clearancePerSide` convention, `attribution`, and an evidence status. Do not present `illustrative` or `unverified` data as vendor facts. It has no layout planning, no BOM totals, no React, and no browser APIs.

A container lists the mounts that it permits, with the first one preferred. A mount names its grid or its base, because an equal pitch does not prove that a part fits. `heightOffset` stays absent until a source gives it, and the full base then counts. Use `installedHeight` for the height of a part on a base.

`placedPartFootprint` is the only function that gives the area of a placed part. It needs the grids of the space.

## Type Ownership

```ts-exports
AKROMILS_CATALOG
AKROMILS_PARTS
AKROMILS_SYSTEM
ALL_BINS
BUILTIN_GRIDS
BUILTIN_PARTS
BUILTIN_SYSTEMS
BinId
BinSpec
CatalogSource
cellsOnGrid
cellSpan
findBaseById
findContainer
FootprintCatalog
GOLDEN_PATH_STARTER_BIN_IDS
GOLDEN_PATH_SYSTEM
GRIDFINITY_BASES
GRIDFINITY_CATALOG
GRIDFINITY_GRID
GRIDFINITY_PARTS
GRIDFINITY_SYSTEM
GRID_COMBINATIONS
GRID_PITCH_MM
Grid
GridCombination
gridsBelow
GridSchema
InstallationRequirement
installedHeight
mountAt
mountKindOn
nominalSize
OPENGRID_BASES
OPENGRID_CATALOG
OPENGRID_GRID
OPENGRID_PARTS
OPENGRID_SYSTEM
ParamError
ParamErrorReason
ParamValidation
PartContent
PartIdSchema
PlacedPartFootprint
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
binId
binsForDepth
clearanceFromTotal
createBasePartSchema
createPartDimensionsSchema
findBinById
findGridById
findGridPitch
findPackById
findPartById
findSystemById
occupiedLength
partsForSystems
placedPartFootprint
projectCatalog
validateParams
```

## Import Rules

- **May import from**: `geometry/`, `domain/`
- **Must not import from**: `project-file/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: All exports must be frozen `as const` or `ReadonlyArray`. No runtime mutation. Pure functions for lookups only.
