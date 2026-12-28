import type { SurfaceId, SurfaceShapeId } from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";

export const findSurface = (
  project: Project,
  id: SurfaceId,
): Surface | undefined => project.surfaces.find((item) => item.id === id);

export const updateSurface = (
  project: Project,
  id: SurfaceId,
  change: (surface: Surface) => Surface,
): Project => ({
  ...project,
  surfaces: project.surfaces.map((surface) =>
    surface.id === id ? change(surface) : surface,
  ),
});

export const withPlacements = (
  surface: Surface,
  placements: readonly Placement[],
): Surface => ({ ...surface, layout: { ...surface.layout, placements } });

/** Change each placement. A surface without a changed placement stays the same. */
export const mapPlacements = (
  project: Project,
  change: (placement: Placement) => Placement,
): Project => ({
  ...project,
  surfaces: project.surfaces.map((surface) => {
    const { placements } = surface.layout;
    const next = placements.map(change);
    return next.every((placement, index) => placement === placements[index])
      ? surface
      : withPlacements(surface, next);
  }),
});

export const withoutKeepTogether = (placement: Placement): Placement => {
  const { keepTogether, ...constraints } = placement.constraints;
  return keepTogether === undefined ? placement : { ...placement, constraints };
};

/** A keep-together group needs two boxes, so the last box leaves its group. */
export const dissolveSmallGroups = (project: Project): Project => {
  const groupIds = project.surfaces.flatMap(({ layout }) =>
    layout.placements.flatMap(
      (placement) => placement.constraints.keepTogether?.groupId ?? [],
    ),
  );
  const small = new Set(
    groupIds.filter((id) => groupIds.indexOf(id) === groupIds.lastIndexOf(id)),
  );
  return mapPlacements(project, (placement) => {
    const id = placement.constraints.keepTogether?.groupId;
    return id !== undefined && small.has(id)
      ? withoutKeepTogether(placement)
      : placement;
  });
};

export const dropUnusedShape = (
  project: Project,
  shapeId: SurfaceShapeId,
): Project =>
  project.surfaces.some((surface) => surface.shapeId === shapeId)
    ? project
    : {
        ...project,
        surfaceShapes: project.surfaceShapes.filter(
          (shape) => shape.id !== shapeId,
        ),
      };
