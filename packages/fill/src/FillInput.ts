import type { Grid } from "@storagemaxxing/catalog/Grid";
import type { Part } from "@storagemaxxing/domain/Part";
import type { System } from "@storagemaxxing/domain/System";

/** Catalog data that the caller supplies. */
export type FillCatalog = {
  readonly systems: readonly System[];
  readonly grids: readonly Grid[];
  readonly parts: readonly Part[];
};

export type FillSettings = {
  /** The prefix of each new ID. */
  readonly idSeed: string;
  /** Use parts with illustrative dimensions, which are not real products. */
  readonly includeIllustrative?: boolean;
};
