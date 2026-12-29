import type { Grid } from "@storagemaxxing/catalog/Grid";
import type { GridTile } from "@storagemaxxing/catalog/GridTile";
import type { Part } from "@storagemaxxing/domain/Part";
import type { System } from "@storagemaxxing/domain/System";

/** Catalog data that the caller gives to the BOM calculation. */
export type BomCatalog = {
  readonly systems: readonly System[];
  readonly grids: readonly Grid[];
  readonly parts: readonly Part[];
  readonly gridTiles: readonly GridTile[];
};
