import type { Grid } from "@storagemaxxing/catalog/Grid";
import type { GridTile } from "@storagemaxxing/catalog/GridTile";
import type { Part } from "@storagemaxxing/catalog/Part";
import type { System } from "@storagemaxxing/catalog/System";

/** Catalog data that the caller supplies. */
export type FillCatalog = {
  readonly systems: readonly System[];
  readonly grids: readonly Grid[];
  readonly parts: readonly Part[];
  readonly gridTiles: readonly GridTile[];
};

export type FillSettings = {
  /** The prefix of each new ID. */
  readonly idSeed: string;
  /** Use parts with illustrative dimensions, which are not real products. */
  readonly includeIllustrative?: boolean;
};
