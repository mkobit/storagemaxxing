import { z } from "zod";
import { EvidenceStatusSchema } from "./Evidence";
import {
  packId,
  partId,
  SystemIdSchema,
  type PackId,
  type PartId,
  type SystemId,
} from "./Ids";
import { ContainerPartSchema } from "./Part";
import { SystemSchema } from "./System";

/**
 * The start of each imported ID. No built-in ID starts with it, so an imported
 * system can never replace built-in data, also when it comes from a shared link.
 */
const IMPORT_PREFIX = "import:";

/** True for the ID of an imported system, and of its parts and packs. */
export const isImportedId = (id: string): boolean =>
  id.startsWith(IMPORT_PREFIX);

/** True when `id` is a part or a pack of the imported system. */
export const isIdInSystem = (systemId: SystemId, id: string): boolean =>
  id.startsWith(`${systemId}/`) && id.length > systemId.length + 1;

const ImportedSystemIdSchema = SystemIdSchema.refine(
  (id) => /^import:[^/]+$/.test(id),
  { message: "An imported system has an ID such as import:my-boxes" },
);

/** The ID of an imported system. `key` is not empty and has no `/`. */
export const importedSystemId = (key: string): SystemId =>
  ImportedSystemIdSchema.parse(`${IMPORT_PREFIX}${key}`);

export const importedPartId = (systemId: SystemId, key: string): PartId =>
  partId(`${systemId}/${key}`);

export const importedPackId = (systemId: SystemId, key: string): PackId =>
  packId(`${systemId}/${key}`);

const ImportedSizeStatusSchema = EvidenceStatusSchema.extract([
  "listing",
  "measured",
]);

/** A container from an import. Nobody checked its sizes against a source. */
const ImportedPartSchema = ContainerPartSchema.unwrap()
  .extend({
    evidence: z
      .object({
        footprint: ImportedSizeStatusSchema,
        height: ImportedSizeStatusSchema,
        note: z.string().min(1).optional(),
      })
      .readonly(),
  })
  .readonly();

export type ImportedPart = z.infer<typeof ImportedPartSchema>;

type SystemContents = {
  readonly id: SystemId;
  readonly parts: readonly {
    readonly id: PartId;
    readonly systemId: SystemId;
  }[];
  readonly packs: readonly {
    readonly id: PackId;
    readonly contents: readonly { readonly partId: PartId }[];
  }[];
};

const hasOwnIds = ({ id, parts, packs }: SystemContents): boolean =>
  parts.every((part) => part.systemId === id) &&
  [parts, packs].every(
    (items) =>
      new Set(items.map((item) => item.id)).size === items.length &&
      items.every((item) => isIdInSystem(id, item.id)),
  );

const hasPackedParts = ({ parts, packs }: SystemContents): boolean => {
  const ids = new Set(parts.map((part) => part.id));
  return packs.every((pack) =>
    pack.contents.every((item) => ids.has(item.partId)),
  );
};

/** A system that the user imported, with its parts. The project saves it. */
export const ImportedSystemSchema = SystemSchema.unwrap()
  .extend({
    id: ImportedSystemIdSchema,
    parts: z.array(ImportedPartSchema).min(1).readonly(),
  })
  .refine(hasOwnIds, {
    message: "Each part and pack has its own ID, which starts with the system",
  })
  .refine(hasPackedParts, {
    message: "A pack contains only parts of its system",
  })
  .readonly();

export type ImportedSystem = z.infer<typeof ImportedSystemSchema>;
