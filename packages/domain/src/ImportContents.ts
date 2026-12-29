import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import {
  outlineBounds,
  OutlineSchema,
  type Outline,
} from "@storagemaxxing/geometry/Outline";
import { ImportedSystemSchema } from "./ImportedSystem";
import { InventoryItemSchema } from "./Inventory";
import { PartLooksSchema } from "./PartLook";
import { SpaceKindSchema } from "./Planning";

/** The most that one import can add. It keeps the work of the app small. */
export const IMPORT_LIMITS = {
  systems: 20,
  partsPerSystem: 200,
  packsPerSystem: 50,
  inventoryItems: 200,
  spaces: 100,
  /** 10 m, as in each command. */
  length: 10_000_000,
} as const;

const isInRange = (length: number): boolean =>
  length > 0 && length <= IMPORT_LIMITS.length;

const LENGTH_ERROR = {
  message: "Length must be more than 0 and not more than 10 m",
};

const ImportSystemSchema = ImportedSystemSchema.refine(
  ({ parts, packs }) =>
    parts.length <= IMPORT_LIMITS.partsPerSystem &&
    packs.length <= IMPORT_LIMITS.packsPerSystem,
  { message: "The system has too many parts or packs" },
).refine(
  ({ parts }) =>
    parts.every(
      ({ size, clearancePerSide }) =>
        [size.width, size.depth, size.height].every(isInRange) &&
        clearancePerSide <= IMPORT_LIMITS.length,
    ),
  LENGTH_ERROR,
);

const isOutlineInRange = (outline: Outline): boolean => {
  const { x, y, width, height } = outlineBounds(outline);
  return x === 0 && y === 0 && isInRange(width) && isInRange(height);
};

const ImportSpaceSchema = z
  .object({
    /** Spaces with the same group name go into one new group. */
    groupName: z.string().min(1).optional(),
    name: z.string().min(1),
    kind: SpaceKindSchema,
    /** The number of spaces that share this size. */
    count: z.number().int().positive().max(IMPORT_LIMITS.spaces),
    outline: OutlineSchema.refine(isOutlineInRange, {
      message: "An outline starts at 0 and is not larger than 10 m",
    }),
    usableHeight: MicrometresSchema.refine(isInRange, LENGTH_ERROR),
  })
  .readonly();

type NamedIds = {
  readonly systems: readonly z.infer<typeof ImportedSystemSchema>[];
  readonly partLooks: z.infer<typeof PartLooksSchema>;
  readonly inventory: readonly Pick<
    z.infer<typeof InventoryItemSchema>,
    "type"
  >[];
};

const namesOwnTypes = ({ systems, partLooks, inventory }: NamedIds) => {
  const parts = new Set<string>(
    systems.flatMap((system) => system.parts.map((part) => part.id)),
  );
  const packs = new Set<string>(
    systems.flatMap((system) => system.packs.map((pack) => pack.id)),
  );
  return (
    Object.keys(partLooks).every((id) => parts.has(id)) &&
    inventory.every(({ type }) =>
      type.kind === "pack" ? packs.has(type.packId) : parts.has(type.partId),
    )
  );
};

/**
 * What an import adds to a project: types, counts, and spaces, and no placed parts.
 * `project-file` reads it from a document, and `commands` applies it.
 */
export const ImportContentsSchema = z
  .object({
    systems: z
      .array(ImportSystemSchema)
      .max(IMPORT_LIMITS.systems)
      .refine(
        (systems) =>
          new Set(systems.map((system) => system.id)).size === systems.length,
        { message: "Each system has its own ID" },
      )
      .readonly(),
    partLooks: PartLooksSchema,
    inventory: z
      .array(InventoryItemSchema.unwrap().omit({ id: true }).readonly())
      .max(IMPORT_LIMITS.inventoryItems)
      .readonly(),
    spaces: z
      .array(ImportSpaceSchema)
      .refine(
        (spaces) =>
          spaces.reduce((total, { count }) => total + count, 0) <=
          IMPORT_LIMITS.spaces,
        {
          message: `An import has not more than ${IMPORT_LIMITS.spaces} spaces`,
        },
      )
      .readonly(),
  })
  .refine(namesOwnTypes, {
    message: "An import names only parts and packs of its own systems",
  })
  .readonly();

export type ImportContents = z.infer<typeof ImportContentsSchema>;
