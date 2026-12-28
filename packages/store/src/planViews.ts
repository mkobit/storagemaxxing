import { calculateBom, type Bom } from "@storagemaxxing/bom/Bom";
import type { BomCatalog } from "@storagemaxxing/bom/BomCatalog";
import {
  summarizeBomCost,
  type BomCostSummary,
} from "@storagemaxxing/bom/bomCost";
import { formatBomCsv } from "@storagemaxxing/bom/bomCsv";
import { listBomExportRows } from "@storagemaxxing/bom/bomExport";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { SurfaceId, SystemId } from "@storagemaxxing/domain/Ids";
import {
  listScopeSurfaces,
  type Project,
} from "@storagemaxxing/domain/Project";
import type { Scope } from "@storagemaxxing/domain/Scope";
import {
  compareSystems,
  type SystemComparison,
} from "@storagemaxxing/fill/Compare";
import { layoutEffects, surfaceGaps } from "@storagemaxxing/fill/Fill";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { cacheByProject } from "./resultCache";

/** A surface, a group, or the project. */
export type ViewScope = Exclude<Scope, { readonly kind: "area" }>;

export type PlanViewOptions = {
  readonly catalog: BomCatalog & FillCatalog;
  /** Use parts with illustrative dimensions, which are not real products. */
  readonly includeIllustrative?: boolean;
};

type SurfaceGaps = {
  readonly surfaceId: SurfaceId;
  /** `null` when the project does not have the shape of the surface. */
  readonly gaps: readonly Gap[] | null;
};

/** What the UI shows about a plan. All of it is calculated and never saved. */
export type PlanViews = {
  readonly bom: (project: Project, scope: ViewScope) => Bom;
  readonly bomCost: (project: Project, scope: ViewScope) => BomCostSummary;
  readonly bomCsv: (project: Project, scope: ViewScope) => string;
  /** One item for each surface of the scope, in project order. */
  readonly gaps: (project: Project, scope: ViewScope) => readonly SurfaceGaps[];
  /** The conflicts of the layout as it is, without a refill. */
  readonly conflicts: (
    project: Project,
    scope: ViewScope,
  ) => readonly ConstraintEffect[];
  /** Without `systemIds`, compare all systems of the catalog. */
  readonly comparison: (
    project: Project,
    scope: ViewScope,
    systemIds?: readonly SystemId[],
  ) => readonly SystemComparison[];
};

/** The boxes of a comparison are not saved, so their IDs can be constant. */
const COMPARISON_SEED = "compare";

/** Two scopes with the same kind and ID are equal. */
const scopeKey = (scope: ViewScope): string => {
  switch (scope.kind) {
    case "project":
      return `project:${scope.projectId}`;
    case "group":
      return `group:${scope.groupId}`;
    case "surface":
      return `surface:${scope.surfaceId}`;
  }
};

const surfaceIdsIn = (
  project: Project,
  scope: ViewScope,
): readonly SurfaceId[] =>
  listScopeSurfaces(project, scope).map((surface) => surface.id);

/**
 * Pure views for one catalog. Make them one time for each catalog, because the
 * recent results are kept here: an equal request gives the same object.
 */
export const createPlanViews = ({
  catalog,
  includeIllustrative,
}: PlanViewOptions): PlanViews => {
  const boms = cacheByProject<Bom>();
  const costs = cacheByProject<BomCostSummary>();
  const gapLists = cacheByProject<readonly SurfaceGaps[]>();
  const conflictLists = cacheByProject<readonly ConstraintEffect[]>();
  const comparisons = cacheByProject<readonly SystemComparison[]>();

  const bom: PlanViews["bom"] = (project, scope) =>
    boms(project, scopeKey(scope), () => calculateBom(project, catalog, scope));

  return {
    bom,
    bomCost: (project, scope) =>
      costs(project, scopeKey(scope), () =>
        summarizeBomCost(bom(project, scope)),
      ),
    bomCsv: (project, scope) =>
      formatBomCsv(listBomExportRows(bom(project, scope))),
    gaps: (project, scope) =>
      gapLists(project, scopeKey(scope), () =>
        surfaceIdsIn(project, scope).map((surfaceId) => ({
          surfaceId,
          gaps: surfaceGaps(project, surfaceId, catalog, {
            includeIllustrative,
          }),
        })),
      ),
    conflicts: (project, scope) =>
      conflictLists(project, scopeKey(scope), () =>
        layoutEffects(project, surfaceIdsIn(project, scope), catalog),
      ),
    comparison: (project, scope, systemIds) =>
      comparisons(
        project,
        JSON.stringify([scopeKey(scope), systemIds ?? null]),
        () =>
          compareSystems(project, scope, catalog, {
            idSeed: COMPARISON_SEED,
            includeIllustrative,
            systemIds,
          }),
      ),
  };
};
