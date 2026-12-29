import { z } from "zod";
import {
  GroupIdSchema,
  ProjectIdSchema,
  SpaceIdSchema,
  ZoneIdSchema,
  type GroupId,
  type ProjectId,
  type SpaceId,
  type ZoneId,
} from "./Ids";

/** Nearest-to-broadest scope precedence: `zone > space > group > project`. */
export const SCOPE_PRECEDENCE = ["zone", "space", "group", "project"] as const;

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

export const SpaceScopeSchema = z
  .object({
    kind: z.literal("space"),
    spaceId: SpaceIdSchema,
  })
  .readonly();

export const ZoneScopeSchema = z
  .object({
    kind: z.literal("zone"),
    spaceId: SpaceIdSchema,
    zoneId: ZoneIdSchema,
  })
  .readonly();

/** Discriminated union of planning scopes ordered by specificity. */
export const ScopeSchema = z.discriminatedUnion("kind", [
  ProjectScopeSchema,
  GroupScopeSchema,
  SpaceScopeSchema,
  ZoneScopeSchema,
]);

export type Scope = z.infer<typeof ScopeSchema>;

/** Context identifying the target location when resolving scoped rules. */
export type ScopeContext = {
  readonly projectId: ProjectId;
  readonly groupId?: GroupId;
  readonly spaceId?: SpaceId;
  /** The zones around the location, with the inner zone first. */
  readonly zoneIds?: readonly ZoneId[];
};

export const projectScope = (projectId: ProjectId): Scope => ({
  kind: "project",
  projectId,
});

export const groupScope = (groupId: GroupId): Scope => ({
  kind: "group",
  groupId,
});

export const spaceScope = (spaceId: SpaceId): Scope => ({
  kind: "space",
  spaceId,
});

export const zoneScope = (spaceId: SpaceId, zoneId: ZoneId): Scope => ({
  kind: "zone",
  spaceId,
  zoneId,
});

/** Lower rank means higher precedence (`zone = 0`, `space = 1`, `group = 2`, `project = 3`). */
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
    case "space":
      return scope.spaceId === context.spaceId;
    case "zone":
      return (
        scope.spaceId === context.spaceId &&
        (context.zoneIds ?? []).includes(scope.zoneId)
      );
  }
};

/** Lower is nearer. Of two zones, the inner one is nearer. */
const scopeDistance = (scope: Scope, { zoneIds = [] }: ScopeContext): number =>
  scope.kind === "zone"
    ? zoneIds.indexOf(scope.zoneId)
    : zoneIds.length + scopeRank(scope);

/**
 * Return the nearest-scope item that matches `context`, or `null`. At the same
 * scope, the later item wins.
 */
export const resolveNearestScoped = <T extends { readonly scope: Scope }>(
  items: readonly T[],
  context: ScopeContext,
): T | null =>
  items
    .filter((item) => scopeMatchesContext(item.scope, context))
    .reduce<T | null>(
      (best, item) =>
        best === null ||
        scopeDistance(item.scope, context) <= scopeDistance(best.scope, context)
          ? item
          : best,
      null,
    );
