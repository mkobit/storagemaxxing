import { isGridKeptOnRefill } from "@storagemaxxing/domain/GridInstallation";
import type { AreaId, SurfaceId } from "@storagemaxxing/domain/Ids";
import { isKeptOnRefill } from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { ScopeContext } from "@storagemaxxing/domain/Scope";
import { clipBox, toFillBox, type FillBox } from "./Boxes";

/** An obstruction. A box with a height above `limit` cannot cover it. */
export type Barrier = {
  readonly box: FillBox;
  readonly limit: number;
};

export type FillArea = {
  readonly id: AreaId;
  readonly box: FillBox;
};

export type SurfaceModel = {
  readonly surface: Surface;
  readonly bounds: FillBox;
  readonly usableHeight: number;
  readonly areas: readonly FillArea[];
  /** In the order of their limit, lowest first. */
  readonly barriers: readonly Barrier[];
};

export const modelSurface = (
  project: Project,
  surfaceId: SurfaceId,
): SurfaceModel | null => {
  const surface = project.surfaces.find((item) => item.id === surfaceId);
  const shape = project.surfaceShapes.find(
    (item) => item.id === surface?.shapeId,
  );
  if (surface === undefined || shape === undefined) return null;
  const bounds = toFillBox(shape.outline);
  return {
    surface,
    bounds,
    usableHeight: shape.usableHeight,
    areas: surface.areas.flatMap(({ id, outline }) => {
      const box = clipBox(toFillBox(outline), bounds);
      return box === null ? [] : [{ id, box }];
    }),
    barriers: surface.obstructions
      .map(({ outline, maxAllowedHeight }) => ({
        box: toFillBox(outline),
        limit: maxAllowedHeight ?? 0,
      }))
      .sort((a, b) => a.limit - b.limit),
  };
};

/** The barriers that stop a box of `height` are the first of this count. */
export const blockingCount = (
  barriers: readonly Barrier[],
  height: number,
): number => barriers.filter((barrier) => barrier.limit < height).length;

export const areaContext = (
  project: Project,
  surface: Surface,
  areaId?: AreaId,
): ScopeContext => ({
  projectId: project.id,
  groupId: surface.groupId,
  surfaceId: surface.id,
  areaId,
});

/** `project` without the boxes and grids that a refill of these surfaces replaces. */
export const withoutReplaced = (
  project: Project,
  surfaceIds: readonly SurfaceId[],
): Project => ({
  ...project,
  surfaces: project.surfaces.map((surface) =>
    surfaceIds.includes(surface.id)
      ? {
          ...surface,
          layout: {
            ...surface.layout,
            placements: surface.layout.placements.filter(isKeptOnRefill),
            gridInstallations:
              surface.layout.gridInstallations.filter(isGridKeptOnRefill),
          },
        }
      : surface,
  ),
});
