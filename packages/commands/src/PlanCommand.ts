import { z } from "zod";
import { PartColorSchema } from "@storagemaxxing/domain/Colors";
import {
  ConstraintRuleSchema,
  ConstraintStrengthSchema,
} from "@storagemaxxing/domain/Constraints";
import {
  AreaIdSchema,
  ConstraintIdSchema,
  GridInstallationIdSchema,
  GroupIdSchema,
  ObstructionIdSchema,
  PartIdSchema,
  PlacementIdSchema,
  SurfaceIdSchema,
  SurfaceShapeIdSchema,
} from "@storagemaxxing/domain/Ids";
import { PartLinkSchema } from "@storagemaxxing/domain/PartLinks";
import {
  ParamValueSchema,
  RotationQuarterTurnsSchema,
} from "@storagemaxxing/domain/Placement";
import {
  DisplayUnitSchema,
  SurfaceKindSchema,
} from "@storagemaxxing/domain/Planning";
import {
  GroupScopeSchema,
  ProjectScopeSchema,
  ScopeSchema,
  SurfaceScopeSchema,
} from "@storagemaxxing/domain/Scope";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";

/**
 * The largest length or coordinate in a command: 10 m. It keeps all sums and
 * areas exact, and stops a drawer that is large because of a wrong unit.
 */
const MAX_LENGTH = 10_000_000;

const LengthSchema = MicrometresSchema.refine((v) => v > 0 && v <= MAX_LENGTH, {
  message: "Length must be more than 0 and not more than 10 m",
});

const HeightLimitSchema = MicrometresSchema.refine(
  (v) => v >= 0 && v <= MAX_LENGTH,
  { message: "Height limit must be from 0 to 10 m" },
);

const CoordinateSchema = MicrometresSchema.refine(
  (v) => Math.abs(v) <= MAX_LENGTH,
  { message: "Coordinate must be from -10 m to 10 m" },
);

/** Relative to the surface. */
const PositionSchema = z
  .object({ x: CoordinateSchema, y: CoordinateSchema })
  .readonly();

const NameSchema = z.string().min(1);

const SurfaceSizeSchema = z
  .object({
    width: LengthSchema,
    depth: LengthSchema,
    usableHeight: LengthSchema,
  })
  .readonly();

export type SurfaceSize = z.infer<typeof SurfaceSizeSchema>;

/** A shape that the project has, or a new one. */
const ShapeChoiceSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("existing"), shapeId: SurfaceShapeIdSchema })
    .readonly(),
  z.object({ kind: z.literal("new"), size: SurfaceSizeSchema }).readonly(),
]);

/** What a box is: a catalog container, or a container with its own size. */
const BoxPartSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("catalog"),
      partId: PartIdSchema,
      params: z.record(z.string(), ParamValueSchema).readonly().optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("custom"),
      width: LengthSchema,
      depth: LengthSchema,
      height: LengthSchema,
    })
    .readonly(),
]);

export type BoxPart = z.infer<typeof BoxPartSchema>;

const RefillScopeSchema = z.discriminatedUnion("kind", [
  ProjectScopeSchema,
  GroupScopeSchema,
  SurfaceScopeSchema,
]);

const PlacementIdsSchema = z.array(PlacementIdSchema).readonly();

const surfaceCommands = [
  z
    .object({
      kind: z.literal("addSurface"),
      name: NameSchema,
      surfaceKind: SurfaceKindSchema,
      groupId: GroupIdSchema.optional(),
      shape: ShapeChoiceSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeSurface"),
      surfaceId: SurfaceIdSchema,
      size: SurfaceSizeSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("renameSurface"),
      surfaceId: SurfaceIdSchema,
      name: NameSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setSurfaceGroup"),
      surfaceId: SurfaceIdSchema,
      /** `null` takes the surface out of its group. */
      groupId: GroupIdSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeSurface"),
      surfaceId: SurfaceIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeShape"),
      shapeId: SurfaceShapeIdSchema,
      size: SurfaceSizeSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("copyLayout"),
      fromSurfaceId: SurfaceIdSchema,
      toSurfaceIds: z.array(SurfaceIdSchema).min(1).readonly(),
    })
    .readonly(),
] as const;

const areaTarget = { surfaceId: SurfaceIdSchema, areaId: AreaIdSchema };

const areaCommands = [
  z
    .object({
      kind: z.literal("divideArea"),
      ...areaTarget,
      /** `width`: a left and a right part. `depth`: a front and a back part. */
      across: z.enum(["width", "depth"]),
      /** The new edge, relative to the surface. */
      at: CoordinateSchema,
      /** The name of the right or the back part. */
      name: NameSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("moveAreaEdge"),
      ...areaTarget,
      side: z.enum(["left", "right", "front", "back"]),
      /** Relative to the surface. */
      to: CoordinateSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("joinAreas"),
      surfaceId: SurfaceIdSchema,
      keepAreaId: AreaIdSchema,
      removeAreaId: AreaIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("renameArea"),
      ...areaTarget,
      name: NameSchema,
    })
    .readonly(),
] as const;

const groupCommands = [
  z.object({ kind: z.literal("addGroup"), name: NameSchema }).readonly(),
  z
    .object({
      kind: z.literal("renameGroup"),
      groupId: GroupIdSchema,
      name: NameSchema,
    })
    .readonly(),
  z
    .object({ kind: z.literal("removeGroup"), groupId: GroupIdSchema })
    .readonly(),
] as const;

const obstructionTarget = {
  surfaceId: SurfaceIdSchema,
  obstructionId: ObstructionIdSchema,
};

const obstructionCommands = [
  z
    .object({
      kind: z.literal("addObstruction"),
      surfaceId: SurfaceIdSchema,
      name: NameSchema,
      position: PositionSchema,
      width: LengthSchema,
      depth: LengthSchema,
      /** Parts up to this height can go here. Without it, no part can. */
      maxAllowedHeight: HeightLimitSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("moveObstruction"),
      ...obstructionTarget,
      position: PositionSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeObstruction"),
      ...obstructionTarget,
      width: LengthSchema,
      depth: LengthSchema,
      /** Absent: no change. `null`: no part can go here. */
      maxAllowedHeight: HeightLimitSchema.nullable().optional(),
    })
    .readonly(),
  z
    .object({ kind: z.literal("removeObstruction"), ...obstructionTarget })
    .readonly(),
] as const;

const gridTarget = {
  surfaceId: SurfaceIdSchema,
  installationId: GridInstallationIdSchema,
};

const TileCellsSchema = z.number().int().positive().max(1000);

const gridCommands = [
  z
    .object({
      kind: z.literal("setGridTile"),
      ...gridTarget,
      tilePartId: PartIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setGridSplit"),
      ...gridTarget,
      split: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("none") }).readonly(),
        z
          .object({
            kind: z.literal("uniformGrid"),
            maxTileCellsX: TileCellsSchema,
            maxTileCellsY: TileCellsSchema,
          })
          .readonly(),
      ]),
    })
    .readonly(),
] as const;

const boxCommands = [
  z
    .object({
      kind: z.literal("addBox"),
      surfaceId: SurfaceIdSchema,
      part: BoxPartSchema,
      position: PositionSchema,
      /** Absent: 0. */
      rotation: RotationQuarterTurnsSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("moveBox"),
      placementId: PlacementIdSchema,
      position: PositionSchema,
      /** Absent: the box stays on its surface. */
      surfaceId: SurfaceIdSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("rotateBox"),
      placementId: PlacementIdSchema,
      rotation: RotationQuarterTurnsSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("swapBox"),
      placementId: PlacementIdSchema,
      part: BoxPartSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setBoxLabel"),
      placementId: PlacementIdSchema,
      label: NameSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setBoxColor"),
      placementId: PlacementIdSchema,
      partColor: PartColorSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeBox"),
      placementId: PlacementIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setBoxConstraint"),
      placementId: PlacementIdSchema,
      constraint: z.enum(["fixedPosition", "fixedSize", "fixedSurface"]),
      value: z.boolean(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("keepBoxesTogether"),
      placementIds: PlacementIdsSchema.refine(
        (ids) => ids.length > 1 && new Set(ids).size === ids.length,
        { message: "Give two or more different boxes" },
      ),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("stopKeepingTogether"),
      placementIds: PlacementIdsSchema.refine((ids) => ids.length > 0, {
        message: "Give one or more boxes",
      }),
    })
    .readonly(),
] as const;

const ruleCommands = [
  z
    .object({
      kind: z.literal("addRule"),
      scope: ScopeSchema,
      strength: ConstraintStrengthSchema,
      rule: ConstraintRuleSchema,
      label: NameSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("changeRule"),
      constraintId: ConstraintIdSchema,
      scope: ScopeSchema.optional(),
      strength: ConstraintStrengthSchema.optional(),
      rule: ConstraintRuleSchema.optional(),
      /** `null` removes the label. */
      label: NameSchema.nullable().optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeRule"),
      constraintId: ConstraintIdSchema,
    })
    .readonly(),
] as const;

const projectCommands = [
  z.object({ kind: z.literal("renameProject"), name: NameSchema }).readonly(),
  z
    .object({
      kind: z.literal("replacePartLink"),
      partId: PartIdSchema,
      /** `null` brings the link of the catalog back. */
      link: PartLinkSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("changeUnits"),
      displayUnit: DisplayUnitSchema,
    })
    .readonly(),
  z.object({ kind: z.literal("refill"), scope: RefillScopeSchema }).readonly(),
] as const;

/** Each change that the UI or a tool can make to a plan. */
export const PlanCommandSchema = z.discriminatedUnion("kind", [
  ...surfaceCommands,
  ...areaCommands,
  ...groupCommands,
  ...obstructionCommands,
  ...gridCommands,
  ...boxCommands,
  ...ruleCommands,
  ...projectCommands,
]);

export type PlanCommand = z.infer<typeof PlanCommandSchema>;
