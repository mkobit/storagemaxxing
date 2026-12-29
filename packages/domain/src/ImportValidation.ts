import type { PlacedPartId, RuleId, InventoryItemId } from "./Ids";
import { isImportedId } from "./ImportedSystem";
import type { Project } from "./Project";
import type { Rule } from "./Rules";

/** An entity that names an imported system, or a part or a pack of it. */
export type ImportUse = {
  /** The imported system, part, or pack that the entity names. */
  readonly importedId: string;
} & (
  | { readonly entity: "placedPart"; readonly id: PlacedPartId }
  | { readonly entity: "rule"; readonly id: RuleId }
  | { readonly entity: "inventoryItem"; readonly id: InventoryItemId }
);

/** An entity names an imported system, part, or pack that is not there. */
export type MissingImportIssue = {
  readonly kind: "missing-import";
} & ImportUse;

const idsInRule = ({ content }: Rule): readonly string[] => {
  if ("systemIds" in content) return content.systemIds;
  return "partId" in content ? [content.partId] : [];
};

export const listImportUses = ({
  spaces,
  rules,
  inventory,
}: Project): readonly ImportUse[] =>
  [
    ...spaces.flatMap(({ layout }) =>
      layout.placedParts.flatMap((item): readonly ImportUse[] =>
        item.kind === "catalog"
          ? [{ entity: "placedPart", id: item.id, importedId: item.partId }]
          : [],
      ),
    ),
    ...rules.flatMap((rule) =>
      idsInRule(rule).map((importedId): ImportUse => ({
        entity: "rule",
        id: rule.id,
        importedId,
      })),
    ),
    ...inventory.map(({ id, type }): ImportUse => ({
      entity: "inventoryItem",
      id,
      importedId: type.kind === "pack" ? type.packId : type.partId,
    })),
  ].filter((use) => isImportedId(use.importedId));

/** This package does not know the built-in catalog, so it checks only imports. */
export const missingImportIssues = (
  project: Project,
): readonly MissingImportIssue[] => {
  const known = new Set<string>(
    project.importedSystems.flatMap(({ id, parts, packs }) => [
      id,
      ...parts.map((part) => part.id),
      ...packs.map((pack) => pack.id),
    ]),
  );
  return listImportUses(project)
    .filter((use) => !known.has(use.importedId))
    .map((use) => ({ kind: "missing-import", ...use }));
};
