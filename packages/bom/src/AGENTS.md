# bom/

## Responsibility

This package calculates the BOM of a surface, a group, or a project from a plan and catalog data. It contains pure functions only. The BOM is calculated on demand and is never saved.

## Rules

- The caller gives the catalog data. The package does not import the built-in catalog, except in tests.
- A catalog part row is for one part, its parameters with defaults applied, and its part color. There is no size color and no label.
- A custom container row is for its dimensions and color. Width and depth that are exchanged give one row. Its price is unknown.
- A grid tile row is for one tile part and one size in cells. A 5 x 4 tile and a 4 x 5 tile are the same item. Its price is unknown, because a catalog tile has no size.
- A seam is the shared edge of two adjacent tiles of one installation. A seam of `k` cells needs `max(0, perSeamCell * k + offset)` items.
- Nothing disappears silently. A placement that the catalog cannot describe has an `unresolved` row. A missing tile, a rule that is not evaluated, and a divider or cable route give a notice.
- `perimeterMount` and `wallIntersection` rules are for a later milestone.
- Prices are integer cents. Amounts of two currencies are not added.
- A CSV cell that a spreadsheet could read as a formula starts with `'`.

## Type Ownership

```ts-exports
Bom
BomCatalog
BomContribution
BomCostSummary
BomCurrencyTotal
BomCustomRow
BomDimensions
BomExportRow
BomGridTileRow
BomHardwareRow
BomLink
BomNotice
BomParam
BomPartRow
BomPrice
BomRow
BomRuleOwner
BomScope
BomSeam
BomTileNotice
BomTileSize
BomTiling
BomUnresolvedRow
calculateBom
colorKey
formatBomCsv
installationContribution
listBomExportRows
mergeRows
normalizeColor
placementRow
splitIntoTiles
summarizeBomCost
surfaceContribution
toBomLink
toBomPrice
unevaluatedRuleNotices
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`, `project-file/`, `fill/`
- **Must not import from**: `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Import only from `geometry/`, `domain/`, and `catalog/`, and never from `fill/`. The linear lint order permits `project-file/` and `fill/`, but the architecture does not. Strictly functional and immutable. No React, no browser APIs, no thrown errors, no barrel `index.ts`.
