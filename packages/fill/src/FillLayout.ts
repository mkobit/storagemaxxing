import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import {
  gridInstallationId,
  placementId,
  type GridId,
  type SurfaceId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  isKeptOnRefill,
  type CatalogPlacement,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import { orderSystemsByPreference } from "@storagemaxxing/domain/Constraints";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { allowedContainers } from "./AllowedParts";
import { boxesOverlap, toFillBox, toFillRect } from "./Boxes";
import { boxConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import { gapsOf } from "./Gaps";
import { areaDemands } from "./KeepCounts";
import {
  resolveBoxes,
  type ResolvedBox,
  type UnresolvedPlacement,
} from "./KeptBoxes";
import { latticesFor, type PlanGrid } from "./Lattice";
import { newIds } from "./NewIds";
import { createPackState, packArea } from "./Pack";
import { variantsOf } from "./PartVariant";
import type { Spot } from "./Positions";
import { areaContext, type FillArea, type SurfaceModel } from "./SurfaceModel";

export type SurfaceFill = {
  readonly surfaceId: SurfaceId;
  readonly gridInstallations: readonly GridInstallation[];
  /** The kept placements in their order, then the new ones. */
  readonly placements: readonly Placement[];
  readonly gaps: readonly Gap[];
  readonly effects: readonly ConstraintEffect[];
  readonly unresolved: readonly UnresolvedPlacement[];
};

export type FillRequest = {
  /** The project without the boxes that the refill replaces. */
  readonly project: Project;
  readonly model: SurfaceModel;
  readonly input: {
    readonly catalog: FillCatalog;
    readonly settings: FillSettings;
  };
  /** The boxes that the refill replaces, for their IDs. */
  readonly replaced: readonly Placement[];
  /** The grids that the refill builds again, for their IDs and tiles. */
  readonly replacedGrids: readonly GridInstallation[];
  /** All IDs that a new box or grid must not have. */
  readonly taken: ReadonlySet<string>;
};

type Filled = {
  readonly grids: readonly PlanGrid[];
  readonly spots: readonly Spot[];
};

const toPlacement = (spot: Spot, id: string): CatalogPlacement => ({
  kind: "catalog",
  id: placementId(id),
  origin: "auto",
  partId: spot.variant.part.id,
  position: { x: micrometres(spot.x), y: micrometres(spot.y) },
  rotation: spot.variant.rotation,
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

/** The grids of an area, with a grid for each kept box in it that needs one. */
const gridsForKept = (
  { catalog }: FillRequest["input"],
  kept: readonly ResolvedBox[],
  grids: readonly PlanGrid[],
  area: FillArea,
): readonly PlanGrid[] =>
  kept
    .filter((box) => boxesOverlap(box.nominal, area.box))
    .flatMap(({ placement }) => {
      const part =
        placement.kind === "catalog"
          ? findPartById(catalog.parts, placement.partId)
          : undefined;
      return part?.kind === "container"
        ? variantsOf(part, catalog.grids).slice(0, 1)
        : [];
    })
    .reduce<readonly PlanGrid[]>((current, { cells }) => {
      if (cells === null) return current;
      const added = latticesFor(cells, area.box, current).flatMap(
        (lattice) => lattice.added ?? [],
      );
      return [...current, ...added];
    }, grids);

const fillArea = (
  { project, model, input }: FillRequest,
  kept: readonly ResolvedBox[],
  filled: Filled,
  area: FillArea,
): Filled => {
  const grids = gridsForKept(input, kept, filled.grids, area);
  const parts = allowedContainers(project, model, area.id, input);
  const variants = parts.flatMap((part) =>
    variantsOf(part, input.catalog.grids),
  );
  const context = areaContext(project, model.surface, area.id);
  const state = createPackState(
    area.box,
    model.barriers,
    { boxes: kept.map((box) => box.nominal), grids },
    variants,
  );
  const placed = filled.spots.map((spot) => toPlacement(spot, "pending"));
  const packed = packArea(state, variants, {
    demands: areaDemands(project, model.surface, area.id, placed),
    systemIds: orderSystemsByPreference(project.constraints, context, [
      ...new Set([
        ...input.catalog.systems.map((system) => system.id),
        ...input.catalog.parts.map((part) => part.systemId),
      ]),
    ]),
  });
  return { grids: packed.grids, spots: [...filled.spots, ...packed.spots] };
};

const sameBox = (a: Placement, b: CatalogPlacement): boolean =>
  a.kind === "catalog" &&
  a.partId === b.partId &&
  a.params === undefined &&
  a.rotation === b.rotation &&
  a.position.x === b.position.x &&
  a.position.y === b.position.y;

/** Give each new box the ID of an equal old box, or a new ID. */
const newPlacements = (
  { replaced, taken, input }: FillRequest,
  spots: readonly Spot[],
  kept: readonly Placement[],
): readonly Placement[] => {
  const keptIds = new Set(kept.map((placement) => placement.id));
  const candidates = spots.map((spot) => {
    const box = toPlacement(spot, "pending");
    const old = replaced.find(
      (item) => sameBox(item, box) && !keptIds.has(item.id),
    );
    return { box, old: old?.id };
  });
  const fresh = candidates.filter((item) => item.old === undefined);
  const ids = newIds(`${input.settings.idSeed}-`, fresh.length, taken);
  return candidates.map(({ box, old }) => ({
    ...box,
    id: old ?? placementId(ids[fresh.findIndex((item) => item.box === box)]),
  }));
};

/** The tile for a grid when there is no choice, or nothing. */
const defaultTile = (
  { gridTiles }: FillCatalog,
  gridId: GridId,
): Pick<GridInstallation, "tilePartId"> => {
  const tiles = gridTiles.filter((tile) => tile.gridId === gridId);
  return tiles.length === 1 ? { tilePartId: tiles[0].id } : {};
};

/** A new grid at the corner of an equal old grid is the old grid, resized. */
const newInstallations = (
  { model, taken, input, replacedGrids }: FillRequest,
  grids: readonly PlanGrid[],
): readonly GridInstallation[] => {
  const added = grids.slice(model.surface.layout.gridInstallations.length);
  const ids = newIds(`${input.settings.idSeed}-g`, added.length, taken);
  return added.map(({ gridId, extent }, index): GridInstallation => {
    const old = replacedGrids.find(
      (grid) =>
        grid.gridId === gridId &&
        grid.extent.x === extent.x0 &&
        grid.extent.y === extent.y0,
    );
    return {
      id: gridInstallationId(ids[index]),
      origin: "auto",
      gridId,
      ...defaultTile(input.catalog, gridId),
      splitStrategy: { kind: "none" },
      ...old,
      extent: toFillRect(extent),
    };
  });
};

const planGrids = (
  installations: readonly GridInstallation[],
): readonly PlanGrid[] =>
  installations.map(({ gridId, extent }) => ({
    gridId,
    extent: toFillBox(extent),
  }));

/** The gaps of a surface with the given placements and grids. */
export const layoutGaps = (
  request: Pick<FillRequest, "project" | "model" | "input">,
  placements: readonly Placement[],
  installations: readonly GridInstallation[],
): readonly Gap[] =>
  gapsOf({
    ...request,
    boxes: resolveBoxes(placements, request.input.catalog, installations).boxes,
    grids: planGrids(installations),
  });

const pack = (
  request: FillRequest,
  kept: readonly ResolvedBox[],
  grids: readonly PlanGrid[],
): Filled =>
  request.model.areas.reduce<Filled>(
    (state, area) => fillArea(request, kept, state, area),
    { grids, spots: [] },
  );

/**
 * A new grid can give a kept custom box a clearance, and then a larger
 * footprint. In that case, pack again with the new grids installed.
 */
const packAround = (request: FillRequest, kept: readonly Placement[]) => {
  const { gridInstallations } = request.model.surface.layout;
  const { catalog } = request.input;
  const before = resolveBoxes(kept, catalog, gridInstallations);
  const first = pack(request, before.boxes, planGrids(gridInstallations));
  const after = resolveBoxes(kept, catalog, [
    ...gridInstallations,
    ...newInstallations(request, first.grids),
  ]);
  return isSameData(before, after)
    ? { resolved: before, filled: first }
    : { resolved: after, filled: pack(request, after.boxes, first.grids) };
};

/** Fill one surface. The count rules of a scope are not part of the result. */
export const fillLayout = (request: FillRequest): SurfaceFill => {
  const { project, model, input } = request;
  const { gridInstallations, placements } = model.surface.layout;
  const kept = placements.filter(isKeptOnRefill);
  const { resolved, filled } = packAround(request, kept);
  const all = [...kept, ...newPlacements(request, filled.spots, kept)];
  const installations = [
    ...gridInstallations,
    ...newInstallations(request, filled.grids),
  ];
  return {
    surfaceId: model.surface.id,
    gridInstallations: installations,
    placements: all,
    gaps: layoutGaps(request, all, installations),
    effects: boxConflicts(
      { project, model, catalog: input.catalog },
      resolved.boxes,
    ),
    unresolved: resolved.unresolved,
  };
};
