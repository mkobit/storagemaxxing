# Catalog: System and bin definitions

This document summarizes `packages/catalog` conventions and points to the canonical workflow for adding a storage system.
For the full step-by-step recipe, see [the add-storage-system skill](../../.agents/skills/add-storage-system/SKILL.md).

## 1. Bin specification (`BinSpec`)

Every entry in `packages/catalog/src/bin.ts` provides:

- `id`: Globally unique branded `BinId` via `binId(...)` (for example, `schaller-1x2x3-red`).
- `kind`: `"bin"` (`StandardBinSpec`) or `"accessory"` (`AccessoryBinSpec` with `accessoryType`).
- `nominal`: Display dimensions in branded `Inches`.
- `actual`: Physical dimensions in branded `Inches` (metric systems convert with `mm / 25.4`).
- `tolerance`: Positive per-axis packing allowance in branded `Inches` added to `actual`.
- `price`: Optional catalog price in USD (with optional `priceApproximate`).
- `catalogSource`: Provenance (`"builtin"`, `"csv_import"`, or `"user_defined"`).
- `system`: Optional `StorageSystem` literal from `packages/catalog/src/StorageSystem.ts`.

## 2. System taxonomy

- **Vendor (`schaller`, `akromils`)**: Fixed dimensions and catalog SKUs.
- **Grid (`gridfinity`, `opengrid`)**: Parameterized by grid units and converted from millimeters.
- **Custom (`custom`)**: User-provided dimensions via `csv_import` or `user_defined`.

## 3. Adding a new system

Follow [`.agents/skills/add-storage-system/SKILL.md`](../../.agents/skills/add-storage-system/SKILL.md) to cover source evidence, `Inches` units, `BinSpec` variants, `StorageSystemSchema` registration, direct subpath exports (barrel `index.ts` files are banned), `ALL_BINS` lookup in `packages/catalog/src/lookup.ts`, catalog tests, and downstream handoffs to `packages/store` and `apps/web`.

## Linked docs

- Product: [./product.md](./product.md)
- Constraints: [./constraints.md](./constraints.md)
- Evidence: [../research/catalog-evidence.md](../research/catalog-evidence.md)
