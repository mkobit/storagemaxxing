import { z } from "zod";
import { GridIdSchema, PortIdSchema } from "@storagemaxxing/domain/Ids";
import { UmPointSchema } from "@storagemaxxing/domain/GridInstallation";
import { RotationQuarterTurnsSchema } from "@storagemaxxing/domain/Placement";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";
import { catalogEntryShape } from "./catalogEntry";
import { PositiveLengthSchema } from "./CatalogLength";

/** Body size without clearance. `height` is vertical. */
const BodySizeSchema = z
  .object({
    width: PositiveLengthSchema,
    depth: PositiveLengthSchema,
    height: PositiveLengthSchema,
  })
  .readonly();

/** Grid cells that a part covers when it mounts on a grid. */
const GridFootprintSchema = z
  .object({
    gridId: GridIdSchema,
    cellsX: z.number().int().positive(),
    cellsY: z.number().int().positive(),
  })
  .readonly();

/** Occupies a rectangle and holds things. */
export const ContainerPartSchema = z
  .object({
    kind: z.literal("container"),
    ...catalogEntryShape,
    size: BodySizeSchema,
    gridFootprint: GridFootprintSchema.optional(),
  })
  .readonly();

export type ContainerPart = z.infer<typeof ContainerPartSchema>;

/** A wall with a thickness. Its segment geometry belongs to the plan. */
export const DividerPartSchema = z
  .object({
    kind: z.literal("divider"),
    ...catalogEntryShape,
    thickness: PositiveLengthSchema,
    height: PositiveLengthSchema,
    /** Absent when the user cuts or generates the length. */
    length: PositiveLengthSchema.optional(),
  })
  .readonly();

export type DividerPart = z.infer<typeof DividerPartSchema>;

/** Joint of a channel, relative to the part origin at rotation 0. */
const ChannelPortSchema = z
  .object({
    id: PortIdSchema,
    offset: UmPointSchema,
    facing: RotationQuarterTurnsSchema,
  })
  .readonly();

/** Has ports and joins other channels to make a path. */
export const ChannelPartSchema = z
  .object({
    kind: z.literal("channel"),
    ...catalogEntryShape,
    width: PositiveLengthSchema,
    height: PositiveLengthSchema,
    ports: z.array(ChannelPortSchema).min(2).readonly(),
  })
  .readonly();

export type ChannelPart = z.infer<typeof ChannelPartSchema>;

/** Attaches one device and can need clearance for plugs. */
export const HolderPartSchema = z
  .object({
    kind: z.literal("holder"),
    ...catalogEntryShape,
    size: BodySizeSchema,
    /** Relative to the part origin at rotation 0. It is not part of the body. */
    plugClearance: OutlineSchema.optional(),
  })
  .readonly();

export type HolderPart = z.infer<typeof HolderPartSchema>;

/** One item that the user places on a surface. */
export const PartSchema = z.discriminatedUnion("kind", [
  ContainerPartSchema,
  DividerPartSchema,
  ChannelPartSchema,
  HolderPartSchema,
]);

export type Part = z.infer<typeof PartSchema>;
