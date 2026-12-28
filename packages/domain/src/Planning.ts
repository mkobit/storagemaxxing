import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";
import {
  AreaIdSchema,
  GroupIdSchema,
  ObstructionIdSchema,
  SurfaceIdSchema,
  SurfaceShapeIdSchema,
} from "./Ids";
import { GridInstallationSchema } from "./GridInstallation";
import { DividerSegmentSchema, PlacementSchema } from "./Placement";
import { CableRouteSchema, ConnectionSchema } from "./Routing";

export const DisplayUnitSchema = z.enum(["mm", "in"]);
export type DisplayUnit = z.infer<typeof DisplayUnitSchema>;

export const SurfaceKindSchema = z.enum([
  "drawer",
  "counter",
  "desk-underside",
]);
export type SurfaceKind = z.infer<typeof SurfaceKindSchema>;

const PositiveUmSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Height must be positive",
});

const NonNegativeUmSchema = MicrometresSchema.refine((v) => v >= 0, {
  message: "Height must be non-negative",
});

/** Reusable outline and usable height shared by surfaces of the same size. */
export const SurfaceShapeSchema = z
  .object({
    id: SurfaceShapeIdSchema,
    name: z.string().min(1),
    outline: OutlineSchema,
    usableHeight: PositiveUmSchema,
  })
  .readonly();

export type SurfaceShape = z.infer<typeof SurfaceShapeSchema>;

/** Sub-region of a surface that can hold its own scoped constraints. */
export const AreaSchema = z
  .object({
    id: AreaIdSchema,
    name: z.string().min(1),
    outline: OutlineSchema,
  })
  .readonly();

export type Area = z.infer<typeof AreaSchema>;

/**
 * Region where parts cannot go, or can go only up to `maxAllowedHeight`.
 * When `maxAllowedHeight` is omitted or `0`, parts are completely blocked.
 */
export const ObstructionSchema = z
  .object({
    id: ObstructionIdSchema,
    name: z.string().min(1),
    outline: OutlineSchema,
    maxAllowedHeight: NonNegativeUmSchema.optional(),
  })
  .readonly();

export type Obstruction = z.infer<typeof ObstructionSchema>;

/** All grids, placements, dividers, connections, and cable routes on one surface. */
export const LayoutSchema = z
  .object({
    gridInstallations: z.array(GridInstallationSchema).readonly(),
    placements: z.array(PlacementSchema).readonly(),
    dividers: z.array(DividerSegmentSchema).readonly(),
    connections: z.array(ConnectionSchema).readonly(),
    cableRoutes: z.array(CableRouteSchema).readonly(),
  })
  .readonly();

export type Layout = z.infer<typeof LayoutSchema>;

/**
 * One flat planning surface (drawer, counter, or desk underside).
 * Intentionally has no `system` property: allowed systems are a scoped constraint.
 */
export const SurfaceSchema = z
  .object({
    id: SurfaceIdSchema,
    /** Absent when the surface is in no group. */
    groupId: GroupIdSchema.optional(),
    name: z.string().min(1),
    kind: SurfaceKindSchema,
    shapeId: SurfaceShapeIdSchema,
    areas: z.array(AreaSchema).min(1).readonly(),
    obstructions: z.array(ObstructionSchema).readonly(),
    layout: LayoutSchema,
  })
  .readonly();

export type Surface = z.infer<typeof SurfaceSchema>;

/**
 * Surfaces that belong together (for example, one piece of furniture or one
 * room). {@link Surface} `groupId` is the only record of membership, and a
 * surface can be in no group.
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
  placements: [],
  dividers: [],
  connections: [],
  cableRoutes: [],
});
