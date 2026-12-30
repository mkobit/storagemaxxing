import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type {
  ConflictReason,
  ConstraintEffect,
} from "@storagemaxxing/domain/Effects";
import type { PartId, PlacedPartId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { formatFraction } from "@storagemaxxing/geometry/Fraction";
import {
  micrometres,
  umToInches,
  umToMm,
} from "@storagemaxxing/geometry/Micrometres";
import { outlineBounds, type Rect } from "@storagemaxxing/geometry/Outline";
import { CATALOG, planViews } from "./plannerStore";

/** A length or a position on the drawer, in micrometres. */
export type Size = { readonly width: number; readonly depth: number };

/** `x` is from the left side, and `y` from the front. */
export type Box = Size & { readonly x: number; readonly y: number };

export type SceneBin = Box & {
  readonly id: PlacedPartId;
  readonly partId: PartId | null;
  /** The label of the user, or the name of the part. */
  readonly name: string;
  readonly partName: string;
  readonly label: string;
  readonly isPinned: boolean;
  readonly isTurned: boolean;
};

type Problem = {
  readonly text: string;
  readonly binIds: readonly PlacedPartId[];
  /** Where two bins overlap. */
  readonly box: Box | null;
};

export type Scene = Size & {
  readonly bins: readonly SceneBin[];
  readonly problems: readonly Problem[];
};

const toBox = ({ x, y, width, height }: Rect): Box => ({
  x,
  y,
  width,
  depth: height,
});

/** What is wrong with one bin, after its name. */
const REASONS: Readonly<Record<ConflictReason, string>> = {
  overlap: "overlaps another part. Move one of them",
  obstructed: "is in a blocked place. Move it",
  "outside-space": "is partly outside the drawer. Move it in",
  "too-high": "is too high for this place. Move or remove it",
  "not-adjacent": "is apart from the bins that it stays with",
  "system-not-allowed": "is not permitted here by a rule",
  "count-not-met": "does not have the count of a rule",
  "crosses-zone-edge": "goes across the edge of a zone. Move it",
  "left-open": "is in a place to leave open. Move it",
  "above-inventory-count": "is used more often than you have it",
  "mount-not-permitted": "cannot sit here. Move it",
  "outside-grid": "is off its grid. Move it",
};

const overlapText = (a: SceneBin, b: SceneBin): string => {
  const [free, pinned] = a.isPinned ? [b, a] : [a, b];
  if (pinned.isPinned) {
    const other = free.name === pinned.name ? "another one" : pinned.name;
    return `${free.name} overlaps ${other}, which is pinned. Move or unpin one of them`;
  }
  return a.name === b.name
    ? `Two bins overlap: ${a.name}. Move one of them`
    : `${a.name} and ${b.name} overlap. Move one of them`;
};

const toProblem = (
  effect: ConstraintEffect,
  bins: readonly SceneBin[],
): readonly Problem[] => {
  if (effect.status === "satisfied") return [];
  const found = effect.placedPartIds.flatMap(
    (id) => bins.find((bin) => bin.id === id) ?? [],
  );
  const [a, b] = found;
  return [
    {
      text:
        effect.reason === "overlap" && a && b
          ? overlapText(a, b)
          : `${a?.name ?? "A bin"} ${REASONS[effect.reason]}`,
      binIds: found.map((bin) => bin.id),
      box: effect.outline ? toBox(outlineBounds(effect.outline)) : null,
    },
  ];
};

type Catalog = ReturnType<typeof projectCatalog>;

const partNameOf = (part: PlacedPart, catalog: Catalog): string =>
  part.kind === "catalog"
    ? (catalog.parts.find((item) => item.id === part.partId)?.name ?? "Bin")
    : "Custom bin";

/** All that the drawing of one drawer shows. `null` for an unknown drawer. */
export const plannerScene = (
  project: Project,
  spaceId: SpaceId,
): Scene | null => {
  const space = project.spaces.find((item) => item.id === spaceId);
  const type = project.spaceTypes.find(
    (item) => item.id === space?.spaceTypeId,
  );
  if (space === undefined || type === undefined) return null;
  const catalog = projectCatalog(project, CATALOG);
  const bins = space.layout.placedParts.flatMap((part): readonly SceneBin[] => {
    const place = placedPartFootprint(part, catalog, space.layout.grids);
    if (!place.ok) return [];
    const partName = partNameOf(part, catalog);
    return [
      {
        ...toBox(place.occupied),
        id: part.id,
        partId: part.kind === "catalog" ? part.partId : null,
        name: part.label ?? partName,
        partName,
        label: part.label ?? "",
        isPinned: part.settings.fixedPosition === "must",
        isTurned: place.rotation === 90 || place.rotation === 270,
      },
    ];
  });
  const { width, height } = outlineBounds(type.outline);
  return {
    width,
    depth: height,
    bins,
    problems: planViews
      .conflicts(project, { kind: "space", spaceId })
      .flatMap((effect) => toProblem(effect, bins)),
  };
};

/** The bin that is in a new version of a drawer, and not in the old one. */
export const addedBin = (before: Scene, after: Scene): SceneBin | undefined =>
  after.bins.find((bin) => before.bins.every((old) => old.id !== bin.id));

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.depth &&
  b.y < a.y + a.depth;

export const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.depth <= outer.y + outer.depth;

export const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/** The coordinates where a side of a bin touches the drawer or another bin. */
const stops = (
  length: number,
  room: number,
  sides: readonly (readonly [number, number])[],
): readonly number[] => [
  0,
  room - length,
  ...sides.flatMap(([start, end]) => [end, start - length]),
];

const stopsIn = (scene: Scene, size: Size, others: readonly SceneBin[]) => ({
  xs: stops(
    size.width,
    scene.width,
    others.map((bin) => [bin.x, bin.x + bin.width] as const),
  ),
  ys: stops(
    size.depth,
    scene.depth,
    others.map((bin) => [bin.y, bin.y + bin.depth] as const),
  ),
});

const pull = (
  value: number,
  places: readonly number[],
  reach: number,
): number => {
  const near = places.reduce((best, place) =>
    Math.abs(place - value) < Math.abs(best - value) ? place : best,
  );
  return Math.abs(near - value) <= reach ? near : value;
};

/** Pull a bin to the sides that are near it, and keep it in the drawer. */
export const snapBox = (
  scene: Scene,
  box: Box,
  { reach, ignore }: { readonly reach: number; readonly ignore?: PlacedPartId },
): Box => {
  const others = scene.bins.filter((bin) => bin.id !== ignore);
  const { xs, ys } = stopsIn(scene, box, others);
  const inside = (value: number, room: number) =>
    clamp(value, 0, Math.max(0, room));
  const right = scene.width - box.width;
  const back = scene.depth - box.depth;
  return {
    ...box,
    x: inside(pull(inside(box.x, right), xs, reach), right),
    y: inside(pull(inside(box.y, back), ys, reach), back),
  };
};

export type FreePlace = Box & { readonly rotation: 0 | 90 };

/** The free place nearest to a point. `size` is without a turn. */
export const nearestFreePlace = (
  scene: Scene,
  size: Size,
  {
    near,
    ignore,
  }: { readonly near: Pick<Box, "x" | "y">; readonly ignore?: PlacedPartId },
): FreePlace | null => {
  const others = scene.bins.filter((bin) => bin.id !== ignore);
  const turned = { width: size.depth, depth: size.width };
  const options = [
    { ...size, rotation: 0 as const },
    ...(size.width === size.depth
      ? []
      : [{ ...turned, rotation: 90 as const }]),
  ];
  const distance = (box: Box) => Math.hypot(box.x - near.x, box.y - near.y);
  return (
    options
      .flatMap((option) => {
        const { xs, ys } = stopsIn(scene, option, others);
        return xs.flatMap((x) => ys.map((y) => ({ ...option, x, y })));
      })
      .filter(
        (box) =>
          contains(
            { x: 0, y: 0, width: scene.width, depth: scene.depth },
            box,
          ) && !others.some((bin) => overlaps(box, bin)),
      )
      .toSorted((a, b) => distance(a) - distance(b))[0] ?? null
  );
};

/** The size of a bin without a turn. */
export const plainSize = ({ width, depth, isTurned }: SceneBin): Size =>
  isTurned ? { width: depth, depth: width } : { width, depth };

/** How full the drawer is, from 0 to 100. An overlap counts two times. */
export const percentFull = ({ width, depth, bins }: Scene): number =>
  Math.min(
    100,
    Math.round(
      (100 * bins.reduce((sum, bin) => sum + bin.width * bin.depth, 0)) /
        (width * depth),
    ),
  );

export const formatLength = (value: number, unit: DisplayUnit): string => {
  const length = micrometres(Math.round(value));
  return unit === "in"
    ? formatFraction(umToInches(length))
    : String(Math.round(umToMm(length) * 10) / 10);
};

/** The other bin of an overlap, which the user can move aside. */
export const overlappedBy = (
  scene: Scene,
  id: PlacedPartId,
): SceneBin | null => {
  const otherIds = scene.problems
    .filter(({ box, binIds }) => box !== null && binIds.includes(id))
    .flatMap(({ binIds }) => binIds.filter((item) => item !== id));
  return (
    scene.bins.find((bin) => otherIds.includes(bin.id) && !bin.isPinned) ?? null
  );
};

/** One sentence below the drawing: the first problem, or how full it is. */
export const statusText = (scene: Scene): string => {
  const [problem, ...more] = scene.problems;
  if (problem === undefined) {
    const count = scene.bins.length;
    return `${count} ${count === 1 ? "bin" : "bins"} · drawer is ${percentFull(scene)}% full`;
  }
  return more.length === 0
    ? problem.text
    : `${problem.text} (1 of ${more.length + 1} problems)`;
};
