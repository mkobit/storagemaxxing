import { z } from "zod";
import {
  AreaIdSchema,
  GroupIdSchema,
  ProjectIdSchema,
  SurfaceIdSchema,
  type AreaId,
  type GroupId,
  type ProjectId,
  type SurfaceId,
} from "./Ids";

/** Nearest-to-broadest scope precedence: `area > surface > group > project`. */
export const SCOPE_PRECEDENCE = [
  "area",
  "surface",
  "group",
  "project",
] as const;

export type ScopeKind = (typeof SCOPE_PRECEDENCE)[number];

export const ProjectScopeSchema = z
  .object({
    kind: z.literal("project"),
    projectId: ProjectIdSchema,
  })
  .readonly();

export const GroupScopeSchema = z
  .object({
    kind: z.literal("group"),
    groupId: GroupIdSchema,
  })
  .readonly();

export const SurfaceScopeSchema = z
  .object({
    kind: z.literal("surface"),
    surfaceId: SurfaceIdSchema,
  })
  .readonly();

export const AreaScopeSchema = z
  .object({
    kind: z.literal("area"),
    surfaceId: SurfaceIdSchema,
    areaId: AreaIdSchema,
  })
  .readonly();

/** Discriminated union of planning scopes ordered by specificity. */
export const ScopeSchema = z.discriminatedUnion("kind", [
  ProjectScopeSchema,
  GroupScopeSchema,
  SurfaceScopeSchema,
  AreaScopeSchema,
]);

export type Scope = z.infer<typeof ScopeSchema>;

/** Context identifying the target location when resolving scoped rules. */
export type ScopeContext = {
  readonly projectId: ProjectId;
  readonly groupId?: GroupId;
  readonly surfaceId?: SurfaceId;
  readonly areaId?: AreaId;
};

export const projectScope = (projectId: ProjectId): Scope => ({
  kind: "project",
  projectId,
});

export const groupScope = (groupId: GroupId): Scope => ({
  kind: "group",
  groupId,
});

export const surfaceScope = (surfaceId: SurfaceId): Scope => ({
  kind: "surface",
  surfaceId,
});

export const areaScope = (surfaceId: SurfaceId, areaId: AreaId): Scope => ({
  kind: "area",
  surfaceId,
  areaId,
});

/** Lower rank means higher precedence (`area = 0`, `surface = 1`, `group = 2`, `project = 3`). */
export const scopeRank = (scope: Scope): number =>
  SCOPE_PRECEDENCE.indexOf(scope.kind);

/** True when `scope` applies to `context`. */
export const scopeMatchesContext = (
  scope: Scope,
  context: ScopeContext,
): boolean => {
  switch (scope.kind) {
    case "project":
      return scope.projectId === context.projectId;
    case "group":
      return scope.groupId === context.groupId;
    case "surface":
      return scope.surfaceId === context.surfaceId;
    case "area":
      return (
        scope.surfaceId === context.surfaceId && scope.areaId === context.areaId
      );
  }
};

/** Sort comparator ordering nearest scope first (`area < surface < group < project`). */
export const compareScopesByPrecedence = (a: Scope, b: Scope): number =>
  scopeRank(a) - scopeRank(b);

/** Return the single highest-precedence item matching `context`, or `null`. */
export const resolveNearestScoped = <T extends { readonly scope: Scope }>(
  items: readonly T[],
  context: ScopeContext,
): T | null => {
  const matching = items
    .filter((item) => scopeMatchesContext(item.scope, context))
    .toSorted((a, b) => compareScopesByPrecedence(a.scope, b.scope));
  return matching[0] ?? null;
};

/**
 * Group matching items by `keyOf` and keep the nearest-scope winner for each key.
 * For ties at the same scope level, the later item in `items` wins.
 */
export const resolveRulesByKey = <T extends { readonly scope: Scope }>(
  items: readonly T[],
  context: ScopeContext,
  keyOf: (item: T) => string,
): ReadonlyMap<string, T> =>
  items
    .filter((item) => scopeMatchesContext(item.scope, context))
    .reduce<ReadonlyMap<string, T>>((acc, item) => {
      const key = keyOf(item);
      const current = acc.get(key);
      if (
        current === undefined ||
        scopeRank(item.scope) <= scopeRank(current.scope)
      ) {
        return new Map([...acc, [key, item]]);
      }
      return acc;
    }, new Map<string, T>());
