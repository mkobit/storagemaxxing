import type { ImportContents } from "@storagemaxxing/domain/ImportContents";
import {
  importedPackId,
  importedPartId,
  importedSystemId,
  type ImportedPart,
  type ImportedSystem,
} from "@storagemaxxing/domain/ImportedSystem";
import type { InventoryType } from "@storagemaxxing/domain/Inventory";
import type { PartLook } from "@storagemaxxing/domain/PartLook";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { checkDocument, type ImportDocumentError } from "./ImportDocumentError";
import {
  importDocumentSchema,
  ImportHeaderSchema,
  type ImportDocument,
} from "./ImportDocumentSchema";
import { parseJson } from "./Json";

export type ImportDocumentResult =
  | { readonly ok: true; readonly contents: ImportContents }
  | { readonly ok: false; readonly errors: readonly ImportDocumentError[] };

type DocumentSystem = NonNullable<ImportDocument["systems"]>[number];
type DocumentInventoryEntry = NonNullable<ImportDocument["inventory"]>[number];
type DocumentSpace = NonNullable<ImportDocument["spaces"]>[number];

/** The largest text of a document, in characters. */
const MAX_TEXT_LENGTH = 256 * 1024;

const toSystem = (system: DocumentSystem): ImportedSystem => {
  const { key, name, link, sizesFrom, parts, packs = [] } = system;
  const id = importedSystemId(key);
  const shared = {
    attribution: {
      author: "Unknown",
      ...(link === undefined ? {} : { sourceUrl: link }),
      license: "LicenseRef-imported-product-facts",
    },
    hardware: [],
    links:
      link === undefined
        ? []
        : [{ kind: "store" as const, label: name, url: link }],
  };
  return {
    ...shared,
    id,
    name,
    gridIds: [],
    parts: parts.map((part): ImportedPart => ({
      ...shared,
      kind: "container",
      mounts: [{ kind: "loose" }],
      id: importedPartId(id, part.key),
      systemId: id,
      name: part.name,
      evidence: { footprint: sizesFrom, height: sizesFrom },
      clearancePerSide: micrometres(0),
      params: {},
      size: { width: part.width, depth: part.depth, height: part.height },
    })),
    packs: packs.map((pack) => ({
      id: importedPackId(id, pack.key),
      name: pack.name,
      // In the order of the parts, because the keys of JSON have no order.
      contents: parts.flatMap((part) =>
        Object.hasOwn(pack.contents, part.key)
          ? [
              {
                partId: importedPartId(id, part.key),
                count: pack.contents[part.key],
              },
            ]
          : [],
      ),
      links: shared.links,
    })),
  };
};

/** The real color of a part is the look of its type. */
const toLooks = ({
  key,
  parts,
}: DocumentSystem): readonly (readonly [string, PartLook])[] =>
  parts.flatMap((part) =>
    part.color === undefined
      ? []
      : [
          [
            importedPartId(importedSystemId(key), part.key),
            {
              partColor: {
                kind: "part",
                color: part.color.hex,
                ...(part.color.name === undefined
                  ? {}
                  : { name: part.color.name }),
              },
            },
          ],
        ],
  );

/** The schema permits a pack or a part, and not both. */
const toType = ({
  system,
  pack,
  part,
}: DocumentInventoryEntry): InventoryType => {
  const id = importedSystemId(system);
  return pack === undefined
    ? { kind: "part", partId: importedPartId(id, part ?? "") }
    : { kind: "pack", packId: importedPackId(id, pack) };
};

const toOutline = ({ width, depth }: DocumentSpace["outline"]) =>
  createRect(micrometres(0), micrometres(0), width, depth);

const toContents = ({
  systems = [],
  inventory = [],
  spaces = [],
}: ImportDocument): ImportContents => ({
  systems: systems.map(toSystem),
  partLooks: Object.fromEntries(systems.flatMap(toLooks)),
  inventory: inventory.map((entry) => ({
    type: toType(entry),
    count: entry.count,
    owned: entry.have,
  })),
  spaces: spaces.map(
    ({ group, name, kind = "drawer", count = 1, outline, height }) => ({
      ...(group === undefined ? {} : { groupName: group }),
      name,
      kind,
      count,
      outline: toOutline(outline),
      usableHeight: height,
    }),
  ),
});

const refused = (reason: string): ImportDocumentResult => ({
  ok: false,
  errors: [{ path: "", reason }],
});

/**
 * Read an import document from a paste, a file, or a tool. The text is not
 * trusted: one problem in any section refuses the complete document, and each
 * error says where it is and how to correct it.
 */
export const readImportDocument = (text: string): ImportDocumentResult => {
  if (text.length > MAX_TEXT_LENGTH) {
    return refused(
      `The document is too large. It can have ${MAX_TEXT_LENGTH} characters.`,
    );
  }
  const json = parseJson(text);
  if (!json.ok) {
    return refused(
      "This is not JSON. Give only the document, with no other text.",
    );
  }
  const header = checkDocument(ImportHeaderSchema, json.value);
  if (!header.ok) return header;
  const document = checkDocument(
    importDocumentSchema(header.value.units),
    json.value,
  );
  return document.ok
    ? { ok: true, contents: toContents(document.value) }
    : document;
};
