import { calculateBom, type Bom } from "@storagemaxxing/bom/Bom";
import type { BomCatalog } from "@storagemaxxing/bom/BomCatalog";
import {
  summarizeBomCost,
  type BomCostSummary,
} from "@storagemaxxing/bom/bomCost";
import { formatBomCsv } from "@storagemaxxing/bom/bomCsv";
import { listBomExportRows } from "@storagemaxxing/bom/bomExport";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { SpaceId, SystemId } from "@storagemaxxing/domain/Ids";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import type { Scope } from "@storagemaxxing/domain/Scope";
import {
  compareSystems,
  type SystemComparison,
} from "@storagemaxxing/fill/Compare";
import { layoutEffects, spaceGaps } from "@storagemaxxing/fill/Fill";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import {
  quantityResults,
  type QuantityResult,
} from "@storagemaxxing/fill/KeepCounts";
import { partUsage, type PartUsage } from "@storagemaxxing/fill/PartUsage";
import { cacheByProject } from "./resultCache";

/** A space, a group, or the project. */
export type ViewScope = Exclude<Scope, { readonly kind: "zone" }>;

export type PlanViewOptions = {
  readonly catalog: BomCatalog & FillCatalog;
  /** Use parts with illustrative dimensions, which are not real products. */
  readonly includeIllustrative?: boolean;
};

type SpaceGaps = {
  readonly spaceId: SpaceId;
  /** `null` when the project does not have the space type of the space. */
  readonly gaps: readonly Gap[] | null;
};

/** What the UI shows about a plan. All of it is calculated and never saved. */
export type PlanViews = {
  readonly bom: (project: Project, scope: ViewScope) => Bom;
  readonly bomCost: (project: Project, scope: ViewScope) => BomCostSummary;
  readonly bomCsv: (project: Project, scope: ViewScope) => string;
  /** One item for each space of the scope, in project order. */
  readonly gaps: (project: Project, scope: ViewScope) => readonly SpaceGaps[];
  /** The conflicts of the layout as it is, without a refill. */
  readonly conflicts: (
    project: Project,
    scope: ViewScope,
  ) => readonly ConstraintEffect[];
  /** Each quantity rule on the scope, also when it is met. */
  readonly quantities: (
    project: Project,
    scope: ViewScope,
  ) => readonly QuantityResult[];
  /** The placed and left-over number of each part in the inventory. */
  readonly partUsage: (project: Project) => readonly PartUsage[];
  /** Without `systemIds`, compare the built-in and the imported systems. */
  readonly comparison: (
    project: Project,
    scope: ViewScope,
    systemIds?: readonly SystemId[],
  ) => readonly SystemComparison[];
};

/** The parts of a comparison are not saved, so their IDs can be constant. */
const COMPARISON_SEED = "compare";

/** Two scopes with the same kind and ID are equal. */
const scopeKey = (scope: ViewScope): string => {
  switch (scope.kind) {
    case "project":
      return `project:${scope.projectId}`;
    case "group":
      return `group:${scope.groupId}`;
    case "space":
      return `space:${scope.spaceId}`;
  }
};

const spaceIdsIn = (project: Project, scope: ViewScope): readonly SpaceId[] =>
  listScopeSpaces(project, scope).map((space) => space.id);

/**
 * Pure views for one built-in catalog. Make them one time for each catalog,
 * because the recent results are kept here: an equal request gives the same
 * object.
 */
export const createPlanViews = ({
  catalog,
  includeIllustrative,
}: PlanViewOptions): PlanViews => {
  const boms = cacheByProject<Bom>();
  const costs = cacheByProject<BomCostSummary>();
  const gapLists = cacheByProject<readonly SpaceGaps[]>();
  const conflictLists = cacheByProject<readonly ConstraintEffect[]>();
  const quantityLists = cacheByProject<readonly QuantityResult[]>();
  const usages = cacheByProject<readonly PartUsage[]>();
  const comparisons = cacheByProject<readonly SystemComparison[]>();
  const catalogOf = (project: Project) => projectCatalog(project, catalog);

  const bom: PlanViews["bom"] = (project, scope) =>
    boms(project, scopeKey(scope), () =>
      calculateBom(project, catalogOf(project), scope),
    );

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
        spaceIdsIn(project, scope).map((spaceId) => ({
          spaceId,
          gaps: spaceGaps(project, spaceId, catalogOf(project), {
            includeIllustrative,
          }),
        })),
      ),
    conflicts: (project, scope) =>
      conflictLists(project, scopeKey(scope), () =>
        layoutEffects(project, spaceIdsIn(project, scope), catalogOf(project)),
      ),
    quantities: (project, scope) =>
      quantityLists(project, scopeKey(scope), () =>
        quantityResults(
          project,
          spaceIdsIn(project, scope),
          catalogOf(project),
        ),
      ),
    partUsage: (project) =>
      usages(project, "project", () => partUsage(project, catalogOf(project))),
    comparison: (project, scope, systemIds) =>
      comparisons(
        project,
        JSON.stringify([scopeKey(scope), systemIds ?? null]),
        () =>
          compareSystems(project, scope, catalogOf(project), {
            idSeed: COMPARISON_SEED,
            includeIllustrative,
            systemIds,
          }),
      ),
  };
};
