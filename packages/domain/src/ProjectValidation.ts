import { rectArea, type Rect } from "@storagemaxxing/geometry/Outline";
import {
  rectContains,
  rectsOverlap,
  subtractRects,
} from "@storagemaxxing/geometry/Partition";
import type {
  AreaId,
  RuleId,
  GroupId,
  KeepTogetherGroupId,
  PlacedPartId,
  SpaceId,
  SpaceTypeId,
} from "./Ids";
import {
  missingImportIssues,
  type MissingImportIssue,
} from "./ImportValidation";
import type { Space } from "./Planning";
import { listScopeSpaces, type Project } from "./Project";
import type { Scope } from "./Scope";

type IdentifiedEntity =
  | "group"
  | "spaceType"
  | "space"
  | "rule"
  | "placedPart"
  | "area"
  | "obstruction"
  | "gridInstallation"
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
      readonly kind: "areas-overlap";
      readonly spaceId: SpaceId;
      readonly areaIds: readonly [AreaId, AreaId];
    }
  | {
      readonly kind: "area-outside-space";
      readonly spaceId: SpaceId;
      readonly areaId: AreaId;
    }
  | {
      readonly kind: "space-not-covered";
      readonly spaceId: SpaceId;
      /** In square micrometres. */
      readonly uncoveredArea: number;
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
  areas,
  obstructions,
  layout,
}: Space): readonly ProjectIssue[] => [
  ...duplicates("area", areas, id),
  ...duplicates("obstruction", obstructions, id),
  ...duplicates("gridInstallation", layout.gridInstallations, id),
  ...duplicates("divider", layout.dividers, id),
  ...duplicates("connection", layout.connections, id),
  ...duplicates("cableRoute", layout.cableRoutes, id),
];

const allPlacedParts = (project: Project) =>
  project.spaces.flatMap((space) => space.layout.placedParts);

const duplicateIssues = (project: Project): readonly ProjectIssue[] => [
  ...duplicates("group", project.groups),
  ...duplicates("spaceType", project.spaceTypes),
  ...duplicates("space", project.spaces),
  ...duplicates("rule", project.rules),
  ...duplicates("placedPart", allPlacedParts(project)),
  ...duplicates("importedSystem", project.importedSystems),
  ...duplicates("inventoryItem", project.inventory),
  ...project.spaces.flatMap(spaceDuplicates),
];

const overlapIssues = ({ id, areas }: Space): readonly ProjectIssue[] =>
  areas.flatMap((area, index) =>
    areas
      .slice(index + 1)
      .filter((other) => rectsOverlap(area.outline, other.outline))
      .map((other): ProjectIssue => ({
        kind: "areas-overlap",
        spaceId: id,
        areaIds: [area.id, other.id],
      })),
  );

const coverageIssues = (
  { id, areas }: Space,
  outline: Rect,
): readonly ProjectIssue[] => {
  const uncoveredArea = subtractRects(
    outline,
    areas.map((area) => area.outline),
  ).reduce((total, rect) => total + rectArea(rect), 0);
  return uncoveredArea === 0
    ? []
    : [{ kind: "space-not-covered", spaceId: id, uncoveredArea }];
};

const areaIssues = (space: Space, outline: Rect): readonly ProjectIssue[] => [
  ...overlapIssues(space),
  ...space.areas
    .filter((area) => !rectContains(outline, area.outline))
    .map((area): ProjectIssue => ({
      kind: "area-outside-space",
      spaceId: space.id,
      areaId: area.id,
    })),
  ...coverageIssues(space, outline),
];

const spaceIssues = (
  project: Project,
  space: Space,
): readonly ProjectIssue[] => {
  const { id: spaceId, groupId, spaceTypeId } = space;
  const spaceType = project.spaceTypes.find((s) => s.id === spaceTypeId);
  return [
    ...(groupId === undefined ||
    project.groups.some((group) => group.id === groupId)
      ? []
      : [{ kind: "missing-group" as const, spaceId, groupId }]),
    ...(spaceType === undefined
      ? [{ kind: "missing-space-type" as const, spaceId, spaceTypeId }]
      : areaIssues(space, spaceType.outline)),
  ];
};

/** True when the project, group, space, or area of `scope` exists. */
export const hasScopeTarget = (project: Project, scope: Scope): boolean => {
  switch (scope.kind) {
    case "project":
      return scope.projectId === project.id;
    case "group":
      return project.groups.some((group) => group.id === scope.groupId);
    case "space":
    case "area":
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
