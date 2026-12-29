import type {
  RuleId,
  GroupId,
  KeepTogetherGroupId,
  LayoutGridId,
  PlacedPartId,
  SpaceId,
  SpaceTypeId,
  ZoneId,
} from "./Ids";
import {
  missingImportIssues,
  type MissingImportIssue,
} from "./ImportValidation";
import type { Space } from "./Planning";
import { listScopeSpaces, type Project } from "./Project";
import type { Scope } from "./Scope";
import { listZoneConflicts } from "./ZoneRules";

type IdentifiedEntity =
  | "group"
  | "spaceType"
  | "space"
  | "rule"
  | "placedPart"
  | "zone"
  | "layoutGrid"
  | "divider"
  | "connection"
  | "cableRoute"
  | "importedSystem"
  | "inventoryItem";

/** One reason why a project is not consistent. */
export type ProjectIssue =
  | MissingImportIssue
  | {
      readonly kind: "duplicate-id";
      readonly entity: IdentifiedEntity;
      readonly id: string;
      /** Present when the ID must be unique only in one space. */
      readonly spaceId?: SpaceId;
    }
  | {
      readonly kind: "missing-space-type";
      readonly spaceId: SpaceId;
      readonly spaceTypeId: SpaceTypeId;
    }
  | {
      readonly kind: "missing-group";
      readonly spaceId: SpaceId;
      readonly groupId: GroupId;
    }
  | {
      readonly kind: "missing-scope-target";
      readonly ruleId: RuleId;
      readonly scope: Scope;
    }
  | {
      readonly kind: "keep-together-too-small";
      readonly groupId: KeepTogetherGroupId;
      readonly placedPartIds: readonly PlacedPartId[];
    }
  | {
      /** A placed part is on a grid that its space does not have. */
      readonly kind: "missing-layout-grid";
      readonly spaceId: SpaceId;
      readonly placedPartId: PlacedPartId;
      readonly layoutGridId: LayoutGridId;
    }
  | {
      /** Two zones with a choice rule partly overlap. */
      readonly kind: "zones-conflict";
      readonly spaceId: SpaceId;
      readonly zoneIds: readonly [ZoneId, ZoneId];
    };

const duplicates = (
  entity: IdentifiedEntity,
  items: readonly { readonly id: string }[],
  spaceId?: SpaceId,
): readonly ProjectIssue[] => {
  const ids = items.map((item) => item.id);
  const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
  return [...new Set(repeated)].map((id) => ({
    kind: "duplicate-id",
    entity,
    id,
    ...(spaceId === undefined ? {} : { spaceId }),
  }));
};

const spaceDuplicates = ({
  id,
  zones,
  layout,
}: Space): readonly ProjectIssue[] => [
  ...duplicates("zone", zones, id),
  ...duplicates("layoutGrid", layout.grids, id),
  ...duplicates("divider", layout.dividers, id),
  ...duplicates("connection", layout.connections, id),
  ...duplicates("cableRoute", layout.cableRoutes, id),
];

const allPlacedParts = (project: Project) =>
  project.spaces.flatMap((space) => space.layout.placedParts);

const allBases = (project: Project) =>
  project.spaces.flatMap((space) =>
    space.layout.grids.flatMap(({ base }) => base ?? []),
  );

const duplicateIssues = (project: Project): readonly ProjectIssue[] => [
  ...duplicates("group", project.groups),
  ...duplicates("spaceType", project.spaceTypes),
  ...duplicates("space", project.spaces),
  ...duplicates("rule", project.rules),
  ...duplicates("placedPart", [
    ...allPlacedParts(project),
    ...allBases(project),
  ]),
  ...duplicates("importedSystem", project.importedSystems),
  ...duplicates("inventoryItem", project.inventory),
  ...project.spaces.flatMap(spaceDuplicates),
];

const mountIssues = ({ id, layout }: Space): readonly ProjectIssue[] =>
  layout.placedParts.flatMap(({ id: placedPartId, mount }) =>
    mount.kind === "loose" ||
    layout.grids.some((grid) => grid.id === mount.layoutGridId)
      ? []
      : [
          {
            kind: "missing-layout-grid",
            spaceId: id,
            placedPartId,
            layoutGridId: mount.layoutGridId,
          },
        ],
  );

const spaceIssues = (
  project: Project,
  space: Space,
): readonly ProjectIssue[] => {
  const { id: spaceId, groupId, spaceTypeId } = space;
  return [
    ...(groupId === undefined ||
    project.groups.some((group) => group.id === groupId)
      ? []
      : [{ kind: "missing-group" as const, spaceId, groupId }]),
    ...(project.spaceTypes.some((spaceType) => spaceType.id === spaceTypeId)
      ? []
      : [{ kind: "missing-space-type" as const, spaceId, spaceTypeId }]),
    ...mountIssues(space),
    ...listZoneConflicts(project.rules, space).map((zoneIds) => ({
      kind: "zones-conflict" as const,
      spaceId,
      zoneIds,
    })),
  ];
};

/** True when the project, group, space, or zone of `scope` exists. */
export const hasScopeTarget = (project: Project, scope: Scope): boolean => {
  switch (scope.kind) {
    case "project":
      return scope.projectId === project.id;
    case "group":
      return project.groups.some((group) => group.id === scope.groupId);
    case "space":
    case "zone":
      return listScopeSpaces(project, scope).length > 0;
  }
};

const scopeIssues = (project: Project): readonly ProjectIssue[] =>
  project.rules
    .filter((rule) => !hasScopeTarget(project, rule.scope))
    .map(({ id, scope }) => ({
      kind: "missing-scope-target",
      ruleId: id,
      scope,
    }));

const keepTogetherIssues = (project: Project): readonly ProjectIssue[] => {
  const members = allPlacedParts(project).flatMap(({ id, settings }) =>
    settings.keepTogether === undefined
      ? []
      : [{ id, groupId: settings.keepTogether.groupId }],
  );
  return [...new Set(members.map((member) => member.groupId))]
    .map((groupId) => ({
      kind: "keep-together-too-small" as const,
      groupId,
      placedPartIds: members
        .filter((member) => member.groupId === groupId)
        .map((member) => member.id),
    }))
    .filter((issue) => issue.placedPartIds.length < 2);
};

/** Report what is not consistent in a project. It does not repair data. */
export const validateProject = (project: Project): readonly ProjectIssue[] => [
  ...duplicateIssues(project),
  ...project.spaces.flatMap((space) => spaceIssues(project, space)),
  ...scopeIssues(project),
  ...keepTogetherIssues(project),
  ...missingImportIssues(project),
];
