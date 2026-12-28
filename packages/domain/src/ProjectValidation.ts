import { rectArea, type Rect } from "@storagemaxxing/geometry/Outline";
import {
  rectContains,
  rectsOverlap,
  subtractRects,
} from "@storagemaxxing/geometry/Partition";
import type {
  AreaId,
  ConstraintId,
  GroupId,
  KeepTogetherGroupId,
  PlacementId,
  SurfaceId,
  SurfaceShapeId,
} from "./Ids";
import type { Surface } from "./Planning";
import { listScopeSurfaces, type Project } from "./Project";
import type { Scope } from "./Scope";

type IdentifiedEntity =
  | "group"
  | "surfaceShape"
  | "surface"
  | "constraint"
  | "placement"
  | "area"
  | "obstruction"
  | "gridInstallation"
  | "divider"
  | "connection"
  | "cableRoute";

/** One reason why a project is not consistent. */
export type ProjectIssue =
  | {
      readonly kind: "duplicate-id";
      readonly entity: IdentifiedEntity;
      readonly id: string;
      /** Present when the ID must be unique only in one surface. */
      readonly surfaceId?: SurfaceId;
    }
  | {
      readonly kind: "missing-shape";
      readonly surfaceId: SurfaceId;
      readonly shapeId: SurfaceShapeId;
    }
  | {
      readonly kind: "missing-group";
      readonly surfaceId: SurfaceId;
      readonly groupId: GroupId;
    }
  | {
      readonly kind: "missing-scope-target";
      readonly constraintId: ConstraintId;
      readonly scope: Scope;
    }
  | {
      readonly kind: "keep-together-too-small";
      readonly groupId: KeepTogetherGroupId;
      readonly placementIds: readonly PlacementId[];
    }
  | {
      readonly kind: "areas-overlap";
      readonly surfaceId: SurfaceId;
      readonly areaIds: readonly [AreaId, AreaId];
    }
  | {
      readonly kind: "area-outside-surface";
      readonly surfaceId: SurfaceId;
      readonly areaId: AreaId;
    }
  | {
      readonly kind: "surface-not-covered";
      readonly surfaceId: SurfaceId;
      /** In square micrometres. */
      readonly uncoveredArea: number;
    };

const duplicates = (
  entity: IdentifiedEntity,
  items: readonly { readonly id: string }[],
  surfaceId?: SurfaceId,
): readonly ProjectIssue[] => {
  const ids = items.map((item) => item.id);
  const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
  return [...new Set(repeated)].map((id) => ({
    kind: "duplicate-id",
    entity,
    id,
    ...(surfaceId === undefined ? {} : { surfaceId }),
  }));
};

const surfaceDuplicates = ({
  id,
  areas,
  obstructions,
  layout,
}: Surface): readonly ProjectIssue[] => [
  ...duplicates("area", areas, id),
  ...duplicates("obstruction", obstructions, id),
  ...duplicates("gridInstallation", layout.gridInstallations, id),
  ...duplicates("divider", layout.dividers, id),
  ...duplicates("connection", layout.connections, id),
  ...duplicates("cableRoute", layout.cableRoutes, id),
];

const allPlacements = (project: Project) =>
  project.surfaces.flatMap((surface) => surface.layout.placements);

const duplicateIssues = (project: Project): readonly ProjectIssue[] => [
  ...duplicates("group", project.groups),
  ...duplicates("surfaceShape", project.surfaceShapes),
  ...duplicates("surface", project.surfaces),
  ...duplicates("constraint", project.constraints),
  ...duplicates("placement", allPlacements(project)),
  ...project.surfaces.flatMap(surfaceDuplicates),
];

const overlapIssues = ({ id, areas }: Surface): readonly ProjectIssue[] =>
  areas.flatMap((area, index) =>
    areas
      .slice(index + 1)
      .filter((other) => rectsOverlap(area.outline, other.outline))
      .map((other): ProjectIssue => ({
        kind: "areas-overlap",
        surfaceId: id,
        areaIds: [area.id, other.id],
      })),
  );

const coverageIssues = (
  { id, areas }: Surface,
  outline: Rect,
): readonly ProjectIssue[] => {
  const uncoveredArea = subtractRects(
    outline,
    areas.map((area) => area.outline),
  ).reduce((total, rect) => total + rectArea(rect), 0);
  return uncoveredArea === 0
    ? []
    : [{ kind: "surface-not-covered", surfaceId: id, uncoveredArea }];
};

const areaIssues = (
  surface: Surface,
  outline: Rect,
): readonly ProjectIssue[] => [
  ...overlapIssues(surface),
  ...surface.areas
    .filter((area) => !rectContains(outline, area.outline))
    .map((area): ProjectIssue => ({
      kind: "area-outside-surface",
      surfaceId: surface.id,
      areaId: area.id,
    })),
  ...coverageIssues(surface, outline),
];

const surfaceIssues = (
  project: Project,
  surface: Surface,
): readonly ProjectIssue[] => {
  const { id: surfaceId, groupId, shapeId } = surface;
  const shape = project.surfaceShapes.find((s) => s.id === shapeId);
  return [
    ...(groupId === undefined ||
    project.groups.some((group) => group.id === groupId)
      ? []
      : [{ kind: "missing-group" as const, surfaceId, groupId }]),
    ...(shape === undefined
      ? [{ kind: "missing-shape" as const, surfaceId, shapeId }]
      : areaIssues(surface, shape.outline)),
  ];
};

/** True when the project, group, surface, or area of `scope` exists. */
export const hasScopeTarget = (project: Project, scope: Scope): boolean => {
  switch (scope.kind) {
    case "project":
      return scope.projectId === project.id;
    case "group":
      return project.groups.some((group) => group.id === scope.groupId);
    case "surface":
    case "area":
      return listScopeSurfaces(project, scope).length > 0;
  }
};

const scopeIssues = (project: Project): readonly ProjectIssue[] =>
  project.constraints
    .filter((constraint) => !hasScopeTarget(project, constraint.scope))
    .map(({ id, scope }) => ({
      kind: "missing-scope-target",
      constraintId: id,
      scope,
    }));

const keepTogetherIssues = (project: Project): readonly ProjectIssue[] => {
  const members = allPlacements(project).flatMap(({ id, constraints }) =>
    constraints.keepTogether === undefined
      ? []
      : [{ id, groupId: constraints.keepTogether.groupId }],
  );
  return [...new Set(members.map((member) => member.groupId))]
    .map((groupId) => ({
      kind: "keep-together-too-small" as const,
      groupId,
      placementIds: members
        .filter((member) => member.groupId === groupId)
        .map((member) => member.id),
    }))
    .filter((issue) => issue.placementIds.length < 2);
};

/** Report what is not consistent in a project. It does not repair data. */
export const validateProject = (project: Project): readonly ProjectIssue[] => [
  ...duplicateIssues(project),
  ...project.surfaces.flatMap((surface) => surfaceIssues(project, surface)),
  ...scopeIssues(project),
  ...keepTogetherIssues(project),
];
