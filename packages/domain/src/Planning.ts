import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";
import { GroupIdSchema, SpaceIdSchema, SpaceTypeIdSchema } from "./Ids";
import { GridInstallationSchema } from "./GridInstallation";
import { DividerSegmentSchema, PlacedPartSchema } from "./PlacedPart";
import { CableRouteSchema, ConnectionSchema } from "./Routing";
import { ZoneSchema } from "./Zone";

export const DisplayUnitSchema = z.enum(["mm", "in"]);
export type DisplayUnit = z.infer<typeof DisplayUnitSchema>;

export const SpaceKindSchema = z.enum(["drawer", "counter", "desk-underside"]);
export type SpaceKind = z.infer<typeof SpaceKindSchema>;

const PositiveUmSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Height must be positive",
});

/** Reusable outline and usable height shared by spaces of the same size. */
export const SpaceTypeSchema = z
  .object({
    id: SpaceTypeIdSchema,
    name: z.string().min(1),
    outline: OutlineSchema,
    usableHeight: PositiveUmSchema,
  })
  .readonly();

export type SpaceType = z.infer<typeof SpaceTypeSchema>;

/** All grids, placed parts, dividers, connections, and cable routes on one space. */
export const LayoutSchema = z
  .object({
    gridInstallations: z.array(GridInstallationSchema).readonly(),
    placedParts: z.array(PlacedPartSchema).readonly(),
    dividers: z.array(DividerSegmentSchema).readonly(),
    connections: z.array(ConnectionSchema).readonly(),
    cableRoutes: z.array(CableRouteSchema).readonly(),
  })
  .readonly();

export type Layout = z.infer<typeof LayoutSchema>;

/**
 * One flat planning space (drawer, counter, or desk underside).
 * Intentionally has no `system` property: allowed systems are a scoped rule.
 */
export const SpaceSchema = z
  .object({
    id: SpaceIdSchema,
    /** Absent when the space is in no group. */
    groupId: GroupIdSchema.optional(),
    name: z.string().min(1),
    kind: SpaceKindSchema,
    spaceTypeId: SpaceTypeIdSchema,
    /** The space itself is the outermost region, so this can be empty. */
    zones: z.array(ZoneSchema).readonly(),
    layout: LayoutSchema,
  })
  .readonly();

export type Space = z.infer<typeof SpaceSchema>;

/**
 * Spaces that belong together (for example, one piece of furniture or one
 * room). {@link Space} `groupId` is the only record of membership, and a
 * space can be in no group.
 */
export const GroupSchema = z
  .object({
    id: GroupIdSchema,
    name: z.string().min(1),
  })
  .readonly();

export type Group = z.infer<typeof GroupSchema>;

/** Create an empty immutable {@link Layout}. */
export const createEmptyLayout = (): Layout => ({
  gridInstallations: [],
  placedParts: [],
  dividers: [],
  connections: [],
  cableRoutes: [],
});
