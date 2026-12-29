# bom/

## Responsibility

This package calculates the BOM of a space, a group, or a project from a plan and catalog data. It contains pure functions only. The BOM is calculated on demand and is never saved.

## Rules

- The caller gives the catalog data. The package does not import the built-in catalog, except in tests.
- A catalog part item is for one part, its parameters with defaults applied, and its part color. There is no size color and no label.
- A custom container item is for its dimensions and color. Width and depth that are exchanged give one item. Its price is unknown.
- A plate item is for one base part and one size in cells. A 5 x 4 plate and a 4 x 5 plate are the same item. Its price is unknown, because a catalog base has no size.
- Only a base has plates. A grid that only aligns has no item and no notice. Plates have only cells that exist, and are calculated before the rotation of the grid, so a slide or a rotation does not change them.
- A seam is the shared edge of two adjacent plates of one base. A seam of `k` cells needs `max(0, perSeamCell * k + offset)` items.
- The BOM leaves out the parts that the user has. A placed part or a base uses these first, then the packs and parts to buy, in inventory order.
- A pack item is for complete packs, with their contents and unused pieces. Its count and price are for the full project, also in the BOM of one space. A pack that no placed part needs has no item.
- A part from a pack has no item and no color of its own. A placed part above the inventory count has a notice and no item.
- Nothing disappears silently. A placed part that the catalog cannot describe has an `unresolved` item. A base that is not in the catalog, a rule that is not evaluated, and a divider or cable route give a notice.
- `perimeterMount` and `wallIntersection` rules are for a later milestone.
- Prices are integer cents. Amounts of two currencies are not added.
- A CSV cell that a spreadsheet could read as a formula starts with `'`.

## Type Ownership

```ts-exports
baseContribution
Bom
BomBaseNotice
BomCatalog
BomContribution
BomCostSummary
BomCurrencyTotal
BomCustomItem
BomDimensions
BomExportRow
BomHardwareItem
BomLink
BomNotice
BomPackContent
BomPackItem
BomParam
BomPartItem
BomPlateItem
BomPlates
BomPlateSize
BomPrice
BomItem
BomRuleOwner
BomScope
BomSeam
BomUnresolvedItem
calculateBom
colorKey
formatBomCsv
IsListed
listBomExportRows
listPurchases
mergeItems
normalizeColor
PackPurchase
packContribution
PartSource
placedPartItem
Purchases
splitIntoPlates
summarizeBomCost
spaceContribution
toBomLink
toBomPrice
toCatalogLink
unevaluatedRuleNotices
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`
- **Must not import from**: `project-file/`, `fill/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser APIs, no thrown errors, no barrel `index.ts`.
