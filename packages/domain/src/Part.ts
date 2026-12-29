import { z } from "zod";
import { GridIdSchema, PortIdSchema } from "./Ids";
import { MountSchema } from "./Mount";
import { RotationQuarterTurnsSchema } from "./Rotation";
import { UmPointSchema } from "./UmPoint";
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

/** Occupies a rectangle and holds things. */
export const ContainerPartSchema = z
  .object({
    kind: z.literal("container"),
    ...catalogEntryShape,
    size: BodySizeSchema,
    /**
     * Each way that the part can sit. The body can be smaller than its cells.
     * Fill uses the first one that is possible.
     */
    mounts: z.array(MountSchema).min(1).readonly(),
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

/**
 * Other parts sit on it or attach to it. The size of a placed base comes from
 * the cells of its layout grid, so the part has no size of its own.
 */
export const BasePartSchema = z
  .object({
    kind: z.literal("base"),
    ...catalogEntryShape,
    gridId: GridIdSchema,
    thickness: PositiveLengthSchema,
  })
  .readonly();

export type BasePart = z.infer<typeof BasePartSchema>;

/** One item that the user places on a space. */
export const PartSchema = z.discriminatedUnion("kind", [
  ContainerPartSchema,
  DividerPartSchema,
  ChannelPartSchema,
  HolderPartSchema,
  BasePartSchema,
]);

export type Part = z.infer<typeof PartSchema>;
