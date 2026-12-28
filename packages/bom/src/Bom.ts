import {
  listScopeSurfaces,
  type Project,
} from "@storagemaxxing/domain/Project";
import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import type { BomCatalog } from "./BomCatalog";
import type { BomNotice } from "./BomNotice";
import type { BomRow } from "./BomRow";
import type { BomScope } from "./BomScope";
import { mergeRows } from "./mergeRows";
import { surfaceContribution } from "./surfaceContribution";

/** What the user must buy or print. It is calculated and never saved. */
export type Bom = {
  readonly scope: BomScope;
  readonly displayUnit: DisplayUnit;
  readonly rows: readonly BomRow[];
  /** When this is not empty, the rows can be incomplete. */
  readonly notices: readonly BomNotice[];
};

const unique = (notices: readonly BomNotice[]): readonly BomNotice[] => [
  ...new Map(
    notices.map((notice) => [JSON.stringify(notice), notice]),
  ).values(),
];

export const calculateBom = (
  project: Project,
  catalog: BomCatalog,
  scope: BomScope,
): Bom => {
  const contributions = listScopeSurfaces(project, scope).map((surface) =>
    surfaceContribution(surface, catalog, project.partLinks),
  );
  return {
    scope,
    displayUnit: project.displayUnit,
    rows: mergeRows(contributions.flatMap((c) => c.rows)),
    notices: unique(contributions.flatMap((c) => c.notices)),
  };
};
