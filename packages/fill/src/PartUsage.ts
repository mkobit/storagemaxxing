import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { ContainerPart, Part } from "@storagemaxxing/domain/Part";
import {
  listPartCounts,
  type PartCount,
} from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSystemAllowed } from "@storagemaxxing/domain/Rules";
import type { FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";
import { savedScene } from "./FillLayout";
import type { GridScene } from "./GridOptions";
import { createPackState, hasSpot } from "./Pack";
import { partArea, variantsOf, type PartVariant } from "./PartVariant";
import type { FillRegion } from "./Regions";
import { modelSpace, zoneContext, type SpaceModel } from "./SpaceModel";

/**
 * Why a part of the inventory is left over. The first one that is true for a
 * place in the project applies:
 *
 * - `not-filled`: a place is free, but no fill used it. For example, fill does
 *   not use parts with illustrative dimensions.
 * - `no-base`: a place is free, but the part needs a base there, and the
 *   inventory has no more of that base.
 * - `no-space`: the part is permitted, but no free place is large enough.
 * - `too-high`: a height limit stops the part, also in an empty space.
 * - `excluded-by-rule`: no place permits its system.
 */
export type LeftOverReason =
  "not-filled" | "no-base" | "no-space" | "too-high" | "excluded-by-rule";

/** For example, "2 of 3 used, 1 left". */
export type PartUsage = PartCount & {
  /** `null` when no part is left over. */
  readonly leftOverReason: LeftOverReason | null;
};

const REASONS: readonly LeftOverReason[] = [
  "not-filled",
  "no-base",
  "no-space",
  "too-high",
  "excluded-by-rule",
];

/** A part to find a place for, with the part of the saved layout around it. */
type Candidate = {
  readonly part: ContainerPart;
  readonly boxes: readonly FillBox[];
  readonly scene: GridScene;
};

const reasonInRegion = (
  model: SpaceModel,
  region: FillRegion,
  { part, boxes, scene }: Candidate,
): LeftOverReason => {
  const all = variantsOf(part, scene.catalog);
  const low = all.filter((variant) => variant.height <= model.usableHeight);
  const support = model.support.get(region) ?? region;
  const fits = (
    own: GridScene,
    occupied: readonly FillBox[],
    variants: readonly PartVariant[] = low,
  ) =>
    hasSpot(
      createPackState(
        region,
        support,
        { boxes: occupied, scene: own },
        variants,
      ),
      variants,
    );
  const empty = { ...scene, grids: [], loose: [], hasBase: () => true };
  if (!fits(empty, [])) {
    return fits({ ...empty, barriers: [] }, [], all) ? "too-high" : "no-space";
  }
  if (fits(scene, boxes)) return "not-filled";
  // Without a base, a grid only aligns, and a base can still go below it.
  const bases = scene.grids.filter((grid) => grid.basePartId !== null);
  const open = { ...scene, grids: bases };
  return !fits(open, boxes) && fits({ ...open, hasBase: () => true }, boxes)
    ? "no-base"
    : "no-space";
};

/**
 * A base has a place where a part can go on it, and where no other base and no
 * loose part is. The result has the parts that can use the base, with the lowest
 * and then the smallest one first.
 */
const candidatesFor = (
  part: Part,
  { parts, scene }: ReturnType<typeof savedScene>,
): readonly Candidate[] => {
  if (part.kind === "container") {
    return [{ part, boxes: parts.map(({ occupied }) => occupied), scene }];
  }
  if (part.kind !== "base") return [];
  const grids = scene.grids.filter((grid) => grid.basePartId !== null);
  const boxes = [...scene.loose, ...grids.flatMap((grid) => grid.boxes)];
  const partsOnBase = scene.catalog.parts.flatMap((item) => {
    if (item.kind !== "container") return [];
    const mounts = item.mounts.filter(
      (mount) => mount.kind === "base" && mount.basePartId === part.id,
    );
    return mounts.length === 0
      ? []
      : [{ part: { ...item, mounts }, boxes, scene: { ...scene, grids } }];
  });
  return partsOnBase.toSorted(
    (a, b) =>
      a.part.size.height - b.part.size.height ||
      partArea(a.part) - partArea(b.part),
  );
};

const leftOverReason = (
  project: Project,
  partId: PartId,
  catalog: FillCatalog,
): LeftOverReason => {
  const part = findPartById(catalog.parts, partId);
  if (part?.kind !== "container" && part?.kind !== "base") return "not-filled";
  const models = project.spaces.flatMap(
    (space) => modelSpace(project, space.id) ?? [],
  );
  if (models.length === 0) return "no-space";
  const found = new Set(
    models.flatMap((model) => {
      const { placedParts, grids } = model.space.layout;
      const input = { catalog, settings: { idSeed: "" } };
      const saved = savedScene({ project, model, input }, placedParts, grids);
      const candidates = candidatesFor(part, saved);
      return model.regions.flatMap((region) => {
        const context = zoneContext(project, model.space, region.zoneIds);
        return candidates
          .filter((item) =>
            isSystemAllowed(project.rules, context, item.part.systemId),
          )
          .slice(0, 1)
          .map((item) => reasonInRegion(model, region, item));
      });
    }),
  );
  return REASONS.find((reason) => found.has(reason)) ?? "excluded-by-rule";
};

/**
 * For each part of the inventory: the count, the number placed in each space,
 * and the left-over number with its reason. It reads the saved layouts, without
 * a refill. Unused area is a different result: see `spaceGaps`.
 */
export const partUsage = (
  project: Project,
  catalog: FillCatalog,
): readonly PartUsage[] =>
  listPartCounts(project, catalog.systems).map((item) => ({
    ...item,
    leftOverReason:
      item.left === 0 ? null : leftOverReason(project, item.partId, catalog),
  }));
