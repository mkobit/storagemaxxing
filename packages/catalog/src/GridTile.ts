import { z } from "zod";
import { GridIdSchema } from "@storagemaxxing/domain/Ids";
import { catalogEntryShape } from "./catalogEntry";
import { PositiveLengthSchema } from "./CatalogLength";

/**
 * A board or baseplate that provides a grid; `GridInstallation.tilePartId`
 * refers to its `id`. It is not one of the four {@link Part} kinds, because the
 * user does not place it. Its cell extent comes from the installation and its
 * print-bed split, so it has no size of its own.
 */
export const GridTileSchema = z
  .object({
    kind: z.literal("gridTile"),
    ...catalogEntryShape,
    gridId: GridIdSchema,
    thickness: PositiveLengthSchema,
  })
  .readonly();

export type GridTile = z.infer<typeof GridTileSchema>;
