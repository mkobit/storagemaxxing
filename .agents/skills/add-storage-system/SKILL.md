---
name: add-storage-system
description: Add a new storage system to packages/catalog and scope downstream handoffs to packages/store and apps/web. Use when researching, defining, registering, or testing a new built-in storage system catalog.
---

# Add storage system

Follow this workflow when adding a built-in storage system to `@storagemaxxing/catalog`.

## 1. Verify source evidence

Check `docs/research/catalog-evidence.md` and `docs/2026-04-13-PRD.md` before defining dimensions or SKUs.
Distinguish retrieved primary evidence (vendor specs, CAD source, pinned upstream docs) from unverified claims, and check for same-name system disambiguation (for example, 28mm `opengrid` vs 75mm wall-panel OpenGrid).
Set `priceApproximate: true` when pricing is estimated, and omit unverified `installation` or `weightLbs` metadata rather than guessing.

## 2. Define units and dimensions

All `nominal`, `actual`, and `tolerance` `Dimensions3D` values in `packages/catalog` use branded `Inches` via `inches(...)` from `@storagemaxxing/geometry/Inches`.
Convert metric specifications using `mm / 25.4`.
`tolerance` is a positive per-axis packing allowance added once to `actual` by `getEffectiveFootprint` in `packages/packer/src/geometryUtils.ts`.
`binsForDepth` in `packages/catalog/src/lookup.ts` filters on `nominal.h`, so keep `nominal`, `actual`, and `tolerance` consistent with the system's physical model.

## 3. Author `BinSpec` variants and catalog module

Create `packages/catalog/src/<system>.ts` exporting a frozen `ReadonlyArray<BinSpec>` (split large static tables into `packages/catalog/src/<system>_data/` like `schaller.ts`).
Every entry must satisfy `BinSpec` (`packages/catalog/src/bin.ts`):

- `id`: Branded `BinId` via `binId(...)` with a `<system>-` prefix.
- `system`: Matching `StorageSystem` enum value.
- `catalogSource`: `"builtin"` for static catalog modules (`"csv_import"` and `"user_defined"` are reserved for imports and user entries).
- `kind`: `"bin"` (`StandardBinSpec`, `accessoryType?: never`) or `"accessory"` (`AccessoryBinSpec`, with `accessoryType` in `"hook" | "label" | "divider" | "blank" | "cable_clip" | "custom"`).
- `installation`: Optional `InstallationRequirement` (`"drill" | "rail" | "adhesive" | "freestanding" | "stack-only"`).

`packages/catalog` may import only from `@storagemaxxing/geometry` and `zod`; never import from `packer`, `assembly`, `store`, or `web`.

## 4. Register system, exports, and lookup

Barrel `index.ts` files are banned by `eslint.config.ts`.
Consumers import subpaths directly via `tsconfig.json` `@storagemaxxing/catalog/*` mappings.

1. Add the new enum literal to `StorageSystemSchema` in `packages/catalog/src/StorageSystem.ts`.
2. Import and spread the new `*_CATALOG` into `ALL_BINS` in `packages/catalog/src/lookup.ts` so `findBinById` and `binsForDepth` resolve its entries.
3. Add the exported catalog constant to `packages/catalog/src/AGENTS.md` (`ts-exports`) and `packages/catalog/src/README.md`.

## 5. Add catalog tests

1. Add unit tests in `packages/catalog/src/<system>.test.ts` verifying entry counts, `kind`/accessory variants, and `nominal`/`actual`/`tolerance` dimensions.
2. Add a `system` tag check in `packages/catalog/src/system-tags.test.ts`.
3. Add `findBinById` or `binsForDepth` coverage in `packages/catalog/src/lookup.test.ts`.
4. Run `bun test packages/catalog`, `bun run typecheck`, and `bun run format:check`.

## 6. Scope downstream handoffs

Adding a system to `packages/catalog` does not automatically expose it in Options comparison or space creation.
Scope separate follow-up work (or downstream edits when in scope) for:

- `packages/store`: Add the system to `COMPARABLE_SYSTEMS` in `packages/store/src/layoutSelectors.ts`, update `packages/store/test/options-mode-strategies.test.ts`, and update `packages/store/src/README.md` if it belongs in Options mode comparison.
- `apps/web`: Add the system to `SYSTEMS` and `cardMetricsBySystem` in `apps/web/src/ui/options/OptionsPanel.tsx`, `SYSTEM_LABELS` in `apps/web/src/ui/options/StrategyCard.tsx`, `SUPPORTED_STORAGE_SYSTEMS` in `apps/web/src/ui/spaceManager/CreateSpaceForm.ts`, `CreateSpaceOptions["system"]` in `apps/web/scripts/screenshot-recipes.ts`, and their tests and UI READMEs.
