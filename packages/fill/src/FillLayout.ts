import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import { cellsAt } from "@storagemaxxing/domain/gridFrame";
import { placedPartId, type SpaceId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  isKeptOnRefill,
  type CatalogPlacedPart,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import { orderSystemsByPreference } from "@storagemaxxing/domain/Rules";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { addTurns, oppositeTurn } from "@storagemaxxing/geometry/QuarterTurn";
import { allowedVariants } from "./AllowedParts";
import { toFillRect } from "./Boxes";
import { partConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import { gapsOf } from "./Gaps";
import type { GridScene } from "./GridOptions";
import { regionDemands } from "./KeepCounts";
import {
  resolveParts,
  type ResolvedPart,
  type UnresolvedPlacedPart,
} from "./KeptParts";
import { baseLimit, type BaseClaim } from "./BaseClaims";
import { layoutGridsOf } from "./NewGrids";
import { newIds } from "./NewIds";
import { createPackState, packRegion } from "./Pack";
import { planGridOf } from "./PlanGrid";
import type { Spot } from "./Positions";
import type { FillRegion } from "./Regions";
import { zoneContext, type SpaceModel } from "./SpaceModel";
import type { Stock } from "./Stock";
import { zoneConflicts } from "./ZoneConflicts";

export type SpaceFill = {
  readonly spaceId: SpaceId;
  readonly grids: readonly LayoutGrid[];
  /** The kept placed parts in their order, then the new ones. */
  readonly placedParts: readonly PlacedPart[];
  readonly gaps: readonly Gap[];
  readonly effects: readonly ConstraintEffect[];
  readonly unresolved: readonly UnresolvedPlacedPart[];
};

export type FillRequest = {
  /** The project without the parts that the refill replaces. */
  readonly project: Project;
  readonly model: SpaceModel;
  readonly input: {
    readonly catalog: FillCatalog;
    readonly settings: FillSettings;
  };
  /** The parts that the refill replaces, for their IDs. */
  readonly replaced: readonly PlacedPart[];
  /** The grids that the refill builds again, for their IDs and bases. */
  readonly replacedGrids: readonly LayoutGrid[];
  /** All IDs that a new part or grid must not have. */
  readonly taken: ReadonlySet<string>;
  /** What the inventory has for this space and the spaces after it. */
  readonly stock: Stock;
  /** The places in this space and the spaces after it that get a base first. */
  readonly claims: readonly BaseClaim[];
  /** `rules`: put only the parts that "keep at least" rules ask for. */
  readonly parts: "all" | "rules";
};

type Filled = {
  readonly scene: GridScene;
  readonly spots: readonly Spot[];
  readonly stock: Stock;
};

/** A new part before its grid has its final cells, and thus without a cell. */
const pendingPart = ({ variant, x, y }: Spot): CatalogPlacedPart => ({
  kind: "catalog",
  id: placedPartId("pending"),
  origin: "auto",
  partId: variant.part.id,
  mount: {
    kind: "loose",
    position: { x: micrometres(x), y: micrometres(y) },
  },
  rotation: variant.rotation,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

const toPlacedPart = (
  spot: Spot,
  layoutGrids: ReadonlyMap<string, LayoutGrid>,
): CatalogPlacedPart => {
  const { variant, x, y, grid } = spot;
  const pending = pendingPart(spot);
  const layoutGrid = grid === null ? undefined : layoutGrids.get(grid.key);
  if (grid === null || layoutGrid === undefined) return pending;
  const cells = cellsAt(
    layoutGrid,
    grid.pitch,
    toFillRect({
      x0: x,
      y0: y,
      x1: x + variant.width,
      y1: y + variant.depth,
    }),
  );
  return {
    ...pending,
    mount: {
      kind: grid.basePartId === null ? "grid" : "base",
      layoutGridId: layoutGrid.id,
      cell: { x: cells.x, y: cells.y },
    },
    rotation: addTurns(variant.rotation, oppositeTurn(layoutGrid.rotation)),
  };
};

const fillRegion = (
  { project, model, input, parts: wanted }: FillRequest,
  kept: readonly ResolvedPart[],
  filled: Filled,
  region: FillRegion,
): Filled => {
  const variants = allowedVariants(project, model, region, input);
  const context = zoneContext(project, model.space, region.zoneIds);
  const state = createPackState(
    region,
    model.support.get(region) ?? region,
    {
      boxes: kept.map((part) => part.occupied),
      scene: filled.scene,
      stock: filled.stock,
    },
    variants,
  );
  const placed = filled.spots.map(pendingPart);
  const packed = packRegion(state, variants, {
    demands: regionDemands(
      project,
      model.space,
      { region, placed },
      input.catalog,
    ),
    systemIds:
      wanted === "rules"
        ? []
        : orderSystemsByPreference(project.rules, context, [
            ...new Set([
              ...input.catalog.systems.map((system) => system.id),
              ...input.catalog.parts.map((part) => part.systemId),
            ]),
          ]),
  });
  return {
    scene: packed.scene,
    spots: [...filled.spots, ...packed.spots],
    stock: packed.stock,
  };
};

const isSamePlace = (a: ResolvedPart, b: ResolvedPart): boolean =>
  isSameData(a.occupied, b.occupied) &&
  a.rotation === b.rotation &&
  a.placedPart.mount.kind === b.placedPart.mount.kind;

const samePart = (a: ResolvedPart, b: ResolvedPart): boolean =>
  a.placedPart.kind === "catalog" &&
  b.placedPart.kind === "catalog" &&
  a.placedPart.partId === b.placedPart.partId &&
  a.placedPart.params === undefined &&
  isSamePlace(a, b);

/** Give each new part the ID of an equal old part, or a new ID. */
const withIds = (
  { replaced, replacedGrids, taken, input, model }: FillRequest,
  parts: readonly PlacedPart[],
  kept: readonly PlacedPart[],
  layoutGrids: readonly LayoutGrid[],
): readonly PlacedPart[] => {
  const keptIds = new Set(kept.map((placedPart) => placedPart.id));
  const old = resolveParts(replaced, input.catalog, [
    ...model.space.layout.grids,
    ...replacedGrids,
  ]).parts.filter(({ placedPart }) => !keptIds.has(placedPart.id));
  const candidates = resolveParts(parts, input.catalog, layoutGrids).parts.map(
    (part) => ({
      part: part.placedPart,
      old: old.find((item) => samePart(item, part))?.placedPart.id,
    }),
  );
  const fresh = candidates.filter((item) => item.old === undefined);
  const ids = newIds(`${input.settings.idSeed}-`, fresh.length, taken);
  return candidates.map((item) => ({
    ...item.part,
    id: item.old ?? placedPartId(ids[fresh.indexOf(item)]),
  }));
};

type LayoutRequest = Pick<FillRequest, "project" | "model" | "input"> &
  Partial<Pick<FillRequest, "claims">>;

/** The grids and the kept parts of a space before fill adds something. */
const startScene = (
  { project, model, input: { catalog }, claims = [] }: LayoutRequest,
  parts: readonly ResolvedPart[],
  old: readonly LayoutGrid[],
): GridScene => ({
  barriers: model.barriers,
  grids: model.space.layout.grids.flatMap(
    (grid) => planGridOf(grid, model, parts, catalog) ?? [],
  ),
  loose: parts
    .filter(({ placedPart }) => placedPart.mount.kind === "loose")
    .map((part) => part.occupied),
  old,
  catalog,
  hasBase: baseLimit(project, catalog.systems, {
    spaceId: model.space.id,
    claims,
  }),
});

/** The parts and the grids of a layout as they are, without a refill. */
export const savedScene = (
  request: LayoutRequest,
  placedParts: readonly PlacedPart[],
  grids: readonly LayoutGrid[],
): {
  readonly parts: readonly ResolvedPart[];
  readonly scene: GridScene;
} => {
  const { model, input } = request;
  const { parts } = resolveParts(placedParts, input.catalog, grids);
  // The saved cells are final, so no grid is built again around its parts.
  const final = grids.map((grid) => ({ ...grid, origin: "user" as const }));
  const space = {
    ...model.space,
    layout: { ...model.space.layout, grids: final },
  };
  return {
    parts,
    scene: startScene({ ...request, model: { ...model, space } }, parts, []),
  };
};

/** The gaps of a space with the given placed parts and grids. */
export const layoutGaps = (
  request: LayoutRequest,
  placedParts: readonly PlacedPart[],
  grids: readonly LayoutGrid[],
): readonly Gap[] => {
  const { parts, scene } = savedScene(request, placedParts, grids);
  return gapsOf({
    ...request,
    parts,
    scene: { ...scene, hasBase: () => true },
  });
};

/**
 * Fill one space, and give the stock that is left for the next one. The count
 * rules of a scope are not part of the result.
 */
export const fillLayout = (
  request: FillRequest,
): { readonly fill: SpaceFill; readonly stock: Stock } => {
  const { project, model, input, replacedGrids, taken } = request;
  const { grids, placedParts } = model.space.layout;
  const { catalog } = input;
  const kept = placedParts.filter(isKeptOnRefill);
  const resolved = resolveParts(kept, catalog, grids);
  const filled = model.regions.reduce<Filled>(
    (state, region) => fillRegion(request, resolved.parts, state, region),
    {
      scene: startScene(request, resolved.parts, replacedGrids),
      spots: [],
      stock: request.stock,
    },
  );
  const { idSeed } = input.settings;
  const byKey = layoutGridsOf(
    grids,
    filled.scene.grids,
    { idSeed, taken },
    catalog,
  );
  const layoutGrids = [...byKey.values()];
  const added = filled.spots.map((spot) => toPlacedPart(spot, byKey));
  const all = [...kept, ...withIds(request, added, kept, layoutGrids)];
  const fill: SpaceFill = {
    spaceId: model.space.id,
    grids: layoutGrids,
    placedParts: all,
    gaps: layoutGaps(request, all, layoutGrids),
    effects: [
      ...partConflicts(
        { project, model, catalog, grids: layoutGrids },
        resolveParts(kept, catalog, layoutGrids).parts,
      ),
      ...zoneConflicts(model),
    ],
    unresolved: resolved.unresolved,
  };
  return { fill, stock: filled.stock };
};
