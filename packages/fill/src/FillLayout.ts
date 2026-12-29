import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import {
  gridInstallationId,
  placedPartId,
  type GridId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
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
import { allowedContainers } from "./AllowedParts";
import { toFillBox, toFillRect } from "./Boxes";
import { partConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import { gapsOf } from "./Gaps";
import { regionDemands } from "./KeepCounts";
import {
  resolveParts,
  type ResolvedPart,
  type UnresolvedPlacedPart,
} from "./KeptParts";
import { latticesFor, type PlanGrid } from "./Lattice";
import { newIds } from "./NewIds";
import { createPackState, packRegion } from "./Pack";
import { variantsOf } from "./PartVariant";
import type { Spot } from "./Positions";
import { overlapsRegion, type FillRegion } from "./Regions";
import { zoneContext, type SpaceModel } from "./SpaceModel";
import type { Stock } from "./Stock";
import { zoneConflicts } from "./ZoneConflicts";

export type SpaceFill = {
  readonly spaceId: SpaceId;
  readonly gridInstallations: readonly GridInstallation[];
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
  /** The grids that the refill builds again, for their IDs and tiles. */
  readonly replacedGrids: readonly GridInstallation[];
  /** All IDs that a new part or grid must not have. */
  readonly taken: ReadonlySet<string>;
  /** What the inventory has for this space and the spaces after it. */
  readonly stock: Stock;
  /** `rules`: put only the parts that "keep at least" rules ask for. */
  readonly parts: "all" | "rules";
};

type Filled = {
  readonly grids: readonly PlanGrid[];
  readonly spots: readonly Spot[];
  readonly stock: Stock;
};

const toPlacedPart = (spot: Spot, id: string): CatalogPlacedPart => ({
  kind: "catalog",
  id: placedPartId(id),
  origin: "auto",
  partId: spot.variant.part.id,
  position: { x: micrometres(spot.x), y: micrometres(spot.y) },
  rotation: spot.variant.rotation,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

/** The grids of a region, with a grid for each kept part in it that needs one. */
const gridsForKept = (
  { catalog }: FillRequest["input"],
  kept: readonly ResolvedPart[],
  grids: readonly PlanGrid[],
  region: FillRegion,
): readonly PlanGrid[] =>
  kept
    .filter((part) => overlapsRegion(part.nominal, region))
    .flatMap(({ placedPart }) => {
      const part =
        placedPart.kind === "catalog"
          ? findPartById(catalog.parts, placedPart.partId)
          : undefined;
      return part?.kind === "container"
        ? variantsOf(part, catalog.grids).slice(0, 1)
        : [];
    })
    .reduce<readonly PlanGrid[]>((current, { cells }) => {
      if (cells === null) return current;
      const [lattice] = latticesFor(cells, region, current);
      return lattice === undefined ? current : [...current, ...lattice.added];
    }, grids);

const fillRegion = (
  { project, model, input, parts: wanted }: FillRequest,
  kept: readonly ResolvedPart[],
  filled: Filled,
  region: FillRegion,
): Filled => {
  const grids = gridsForKept(input, kept, filled.grids, region);
  const parts = allowedContainers(project, model, region, input);
  const variants = parts.flatMap((part) =>
    variantsOf(part, input.catalog.grids),
  );
  const context = zoneContext(project, model.space, region.zoneIds);
  const state = createPackState(
    region,
    model.barriers,
    { boxes: kept.map((part) => part.nominal), grids, stock: filled.stock },
    variants,
  );
  const placed = filled.spots.map((spot) => toPlacedPart(spot, "pending"));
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
    grids: packed.grids,
    spots: [...filled.spots, ...packed.spots],
    stock: packed.stock,
  };
};

const samePart = (a: PlacedPart, b: CatalogPlacedPart): boolean =>
  a.kind === "catalog" &&
  a.partId === b.partId &&
  a.params === undefined &&
  a.rotation === b.rotation &&
  a.position.x === b.position.x &&
  a.position.y === b.position.y;

/** Give each new part the ID of an equal old part, or a new ID. */
const newPlacedParts = (
  { replaced, taken, input }: FillRequest,
  spots: readonly Spot[],
  kept: readonly PlacedPart[],
): readonly PlacedPart[] => {
  const keptIds = new Set(kept.map((placedPart) => placedPart.id));
  const candidates = spots.map((spot) => {
    const part = toPlacedPart(spot, "pending");
    const old = replaced.find(
      (item) => samePart(item, part) && !keptIds.has(item.id),
    );
    return { part, old: old?.id };
  });
  const fresh = candidates.filter((item) => item.old === undefined);
  const ids = newIds(`${input.settings.idSeed}-`, fresh.length, taken);
  return candidates.map(({ part, old }) => ({
    ...part,
    id: old ?? placedPartId(ids[fresh.findIndex((item) => item.part === part)]),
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
  const added = grids.slice(model.space.layout.gridInstallations.length);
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

/** The gaps of a space with the given placed parts and grids. */
export const layoutGaps = (
  request: Pick<FillRequest, "project" | "model" | "input">,
  placedParts: readonly PlacedPart[],
  installations: readonly GridInstallation[],
): readonly Gap[] =>
  gapsOf({
    ...request,
    parts: resolveParts(placedParts, request.input.catalog, installations)
      .parts,
    grids: planGrids(installations),
  });

const pack = (
  request: FillRequest,
  kept: readonly ResolvedPart[],
  grids: readonly PlanGrid[],
): Filled =>
  request.model.regions.reduce<Filled>(
    (state, region) => fillRegion(request, kept, state, region),
    { grids, spots: [], stock: request.stock },
  );

/**
 * A new grid can give a kept custom part a clearance, and then a larger
 * footprint. In that case, pack again with the new grids installed.
 */
const packAround = (request: FillRequest, kept: readonly PlacedPart[]) => {
  const { gridInstallations } = request.model.space.layout;
  const { catalog } = request.input;
  const before = resolveParts(kept, catalog, gridInstallations);
  const first = pack(request, before.parts, planGrids(gridInstallations));
  const after = resolveParts(kept, catalog, [
    ...gridInstallations,
    ...newInstallations(request, first.grids),
  ]);
  return isSameData(before, after)
    ? { resolved: before, filled: first }
    : { resolved: after, filled: pack(request, after.parts, first.grids) };
};

/**
 * Fill one space, and give the stock that is left for the next one. The count
 * rules of a scope are not part of the result.
 */
export const fillLayout = (
  request: FillRequest,
): { readonly fill: SpaceFill; readonly stock: Stock } => {
  const { project, model, input } = request;
  const { gridInstallations, placedParts } = model.space.layout;
  const kept = placedParts.filter(isKeptOnRefill);
  const { resolved, filled } = packAround(request, kept);
  const all = [...kept, ...newPlacedParts(request, filled.spots, kept)];
  const installations = [
    ...gridInstallations,
    ...newInstallations(request, filled.grids),
  ];
  const fill: SpaceFill = {
    spaceId: model.space.id,
    gridInstallations: installations,
    placedParts: all,
    gaps: layoutGaps(request, all, installations),
    effects: [
      ...partConflicts(
        { project, model, catalog: input.catalog },
        resolved.parts,
      ),
      ...zoneConflicts(model),
    ],
    unresolved: resolved.unresolved,
  };
  return { fill, stock: filled.stock };
};
