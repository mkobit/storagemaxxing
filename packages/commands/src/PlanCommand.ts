import { z } from "zod";
import { PartColorSchema } from "@storagemaxxing/domain/Colors";
import {
  RuleContentSchema,
  RuleStrengthSchema,
} from "@storagemaxxing/domain/Rules";
import {
  RuleIdSchema,
  GridInstallationIdSchema,
  GroupIdSchema,
  InventoryItemIdSchema,
  PartIdSchema,
  PlacedPartIdSchema,
  SpaceIdSchema,
  SpaceTypeIdSchema,
  SystemIdSchema,
  ZoneIdSchema,
} from "@storagemaxxing/domain/Ids";
import { ImportContentsSchema } from "@storagemaxxing/domain/ImportContents";
import {
  ImportedSystemSchema,
  type ImportedPart,
} from "@storagemaxxing/domain/ImportedSystem";
import {
  InventoryCountSchema,
  InventoryTypeSchema,
} from "@storagemaxxing/domain/Inventory";
import { PartLinkSchema } from "@storagemaxxing/domain/PartLinks";
import {
  ParamValueSchema,
  RotationQuarterTurnsSchema,
} from "@storagemaxxing/domain/PlacedPart";
import {
  DisplayUnitSchema,
  SpaceKindSchema,
} from "@storagemaxxing/domain/Planning";
import {
  GroupScopeSchema,
  ProjectScopeSchema,
  ScopeSchema,
  SpaceScopeSchema,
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

const CoordinateSchema = MicrometresSchema.refine(
  (v) => Math.abs(v) <= MAX_LENGTH,
  { message: "Coordinate must be from -10 m to 10 m" },
);

/** Relative to the space. */
const PositionSchema = z
  .object({ x: CoordinateSchema, y: CoordinateSchema })
  .readonly();

const NameSchema = z.string().min(1);

const SpaceSizeSchema = z
  .object({
    width: LengthSchema,
    depth: LengthSchema,
    usableHeight: LengthSchema,
  })
  .readonly();

export type SpaceSize = z.infer<typeof SpaceSizeSchema>;

/** A space type that the project has, or a new one. */
const SpaceTypeChoiceSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("existing"), spaceTypeId: SpaceTypeIdSchema })
    .readonly(),
  z.object({ kind: z.literal("new"), size: SpaceSizeSchema }).readonly(),
]);

/** What a placed part is: a catalog container, or a container with its own size. */
const PartChoiceSchema = z.discriminatedUnion("kind", [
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

export type PartChoice = z.infer<typeof PartChoiceSchema>;

const RefillScopeSchema = z.discriminatedUnion("kind", [
  ProjectScopeSchema,
  GroupScopeSchema,
  SpaceScopeSchema,
]);

const PlacedPartIdsSchema = z.array(PlacedPartIdSchema).readonly();

const spaceCommands = [
  z
    .object({
      kind: z.literal("addSpace"),
      name: NameSchema,
      spaceKind: SpaceKindSchema,
      groupId: GroupIdSchema.optional(),
      spaceType: SpaceTypeChoiceSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeSpace"),
      spaceId: SpaceIdSchema,
      size: SpaceSizeSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("renameSpace"),
      spaceId: SpaceIdSchema,
      name: NameSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setSpaceGroup"),
      spaceId: SpaceIdSchema,
      /** `null` takes the space out of its group. */
      groupId: GroupIdSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeSpace"),
      spaceId: SpaceIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeSpaceType"),
      spaceTypeId: SpaceTypeIdSchema,
      size: SpaceSizeSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("copyLayout"),
      fromSpaceId: SpaceIdSchema,
      toSpaceIds: z.array(SpaceIdSchema).min(1).readonly(),
    })
    .readonly(),
] as const;

const zoneTarget = { spaceId: SpaceIdSchema, zoneId: ZoneIdSchema };

const AcrossSchema = z.enum(["width", "depth"]);

const zoneCommands = [
  z
    .object({
      kind: z.literal("addZone"),
      spaceId: SpaceIdSchema,
      name: NameSchema,
      position: PositionSchema,
      width: LengthSchema,
      depth: LengthSchema,
      /** The rules of the zone, for example a maximum height of 0. */
      rules: z
        .array(
          z
            .object({
              strength: RuleStrengthSchema,
              content: RuleContentSchema,
              label: NameSchema.optional(),
            })
            .readonly(),
        )
        .readonly()
        .optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("moveZone"),
      ...zoneTarget,
      position: PositionSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("resizeZone"),
      ...zoneTarget,
      width: LengthSchema,
      depth: LengthSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("renameZone"),
      ...zoneTarget,
      name: NameSchema,
    })
    .readonly(),
  z.object({ kind: z.literal("removeZone"), ...zoneTarget }).readonly(),
] as const;

const zoneEdgeCommands = [
  z
    .object({
      kind: z.literal("splitSpace"),
      spaceId: SpaceIdSchema,
      /** `width`: a left and a right zone. `depth`: a front and a back zone. */
      across: AcrossSchema,
      /** The new edge, relative to the space. */
      at: CoordinateSchema,
      /** The left or front zone, and the right or back zone. */
      names: z.tuple([NameSchema, NameSchema]).readonly(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("splitZone"),
      ...zoneTarget,
      /** `width`: a left and a right part. `depth`: a front and a back part. */
      across: AcrossSchema,
      /** The new edge, relative to the space. */
      at: CoordinateSchema,
      /** The name of the right or the back part. */
      name: NameSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("moveZoneEdge"),
      ...zoneTarget,
      side: z.enum(["left", "right", "front", "back"]),
      /** Relative to the space. */
      to: CoordinateSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("mergeZones"),
      spaceId: SpaceIdSchema,
      keepZoneId: ZoneIdSchema,
      removeZoneId: ZoneIdSchema,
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

const gridTarget = {
  spaceId: SpaceIdSchema,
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

const partCommands = [
  z
    .object({
      kind: z.literal("addPart"),
      spaceId: SpaceIdSchema,
      part: PartChoiceSchema,
      position: PositionSchema,
      /** Absent: 0. */
      rotation: RotationQuarterTurnsSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("movePart"),
      placedPartId: PlacedPartIdSchema,
      position: PositionSchema,
      /** Absent: the part stays on its space. */
      spaceId: SpaceIdSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("rotatePart"),
      placedPartId: PlacedPartIdSchema,
      rotation: RotationQuarterTurnsSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("swapPart"),
      placedPartId: PlacedPartIdSchema,
      part: PartChoiceSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setPartLabel"),
      placedPartId: PlacedPartIdSchema,
      label: NameSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setPartColor"),
      placedPartId: PlacedPartIdSchema,
      partColor: PartColorSchema.nullable(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removePart"),
      placedPartId: PlacedPartIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setPartPinned"),
      placedPartId: PlacedPartIdSchema,
      /** `true`: the position is "must". `false`: the user releases the part. */
      pinned: z.boolean(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setPartSetting"),
      placedPartId: PlacedPartIdSchema,
      setting: z.enum(["fixedSize", "fixedSpace"]),
      value: z.boolean(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("keepPartsTogether"),
      placedPartIds: PlacedPartIdsSchema.refine(
        (ids) => ids.length > 1 && new Set(ids).size === ids.length,
        { message: "Give two or more different parts" },
      ),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("stopKeepingTogether"),
      placedPartIds: PlacedPartIdsSchema.refine((ids) => ids.length > 0, {
        message: "Give one or more parts",
      }),
    })
    .readonly(),
] as const;

const ruleCommands = [
  z
    .object({
      kind: z.literal("addRule"),
      scope: ScopeSchema,
      strength: RuleStrengthSchema,
      content: RuleContentSchema,
      label: NameSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("changeRule"),
      ruleId: RuleIdSchema,
      scope: ScopeSchema.optional(),
      strength: RuleStrengthSchema.optional(),
      content: RuleContentSchema.optional(),
      /** `null` removes the label. */
      label: NameSchema.nullable().optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeRule"),
      ruleId: RuleIdSchema,
    })
    .readonly(),
] as const;

const inventoryCommands = [
  z
    .object({
      kind: z.literal("addInventoryItem"),
      type: InventoryTypeSchema,
      count: InventoryCountSchema,
      owned: z.boolean(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("changeInventoryItem"),
      inventoryItemId: InventoryItemIdSchema,
      count: InventoryCountSchema.optional(),
      owned: z.boolean().optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeInventoryItem"),
      inventoryItemId: InventoryItemIdSchema,
    })
    .readonly(),
] as const;

const isPartInRange = ({ size, clearancePerSide }: ImportedPart): boolean =>
  [size.width, size.depth, size.height, clearancePerSide].every(
    (length) => length <= MAX_LENGTH,
  );

const importCommands = [
  z
    .object({
      kind: z.literal("importDocument"),
      /** What `readImportDocument` of `project-file` gives. */
      contents: ImportContentsSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("addImportedSystem"),
      system: ImportedSystemSchema.refine(
        ({ parts }) => parts.every(isPartInRange),
        { message: "Length must be not more than 10 m" },
      ),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("removeImportedSystem"),
      systemId: SystemIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("correctPartSize"),
      /** A part of an imported system. All placed parts of it change. */
      partId: PartIdSchema,
      /** What the user measured. Absent: no change. */
      footprint: z
        .object({ width: LengthSchema, depth: LengthSchema })
        .readonly()
        .optional(),
      height: LengthSchema.optional(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setTypeLook"),
      partId: PartIdSchema,
      /** Absent: no change. `null` removes it. */
      label: NameSchema.nullable().optional(),
      partColor: PartColorSchema.nullable().optional(),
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
  ...spaceCommands,
  ...zoneCommands,
  ...zoneEdgeCommands,
  ...groupCommands,
  ...gridCommands,
  ...partCommands,
  ...ruleCommands,
  ...inventoryCommands,
  ...importCommands,
  ...projectCommands,
]);

export type PlanCommand = z.infer<typeof PlanCommandSchema>;
