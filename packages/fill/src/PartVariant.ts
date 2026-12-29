import {
  cellSpan,
  installedHeight,
  nominalSize,
} from "@storagemaxxing/catalog/mounting";
import type { ContainerPart } from "@storagemaxxing/domain/Part";
import type { Mount } from "@storagemaxxing/domain/Mount";
import { findBaseById } from "@storagemaxxing/catalog/catalogLookup";
import type { FillCatalog } from "./FillInput";
import { gridNeedOf, type GridNeed } from "./PlanGrid";

/** One part with one of its mounts in one orientation. */
export type PartVariant = {
  readonly part: ContainerPart;
  /** Relative to the space. */
  readonly rotation: 0 | 90;
  /** The room that no other part can use. On a grid, these are full cells. */
  readonly width: number;
  readonly depth: number;
  /** From the space to the top of the part, with the base below it. */
  readonly height: number;
  /** `null`: loose. */
  readonly cells: GridNeed | null;
  /** The place of the mount in the catalog data. The first is preferred. */
  readonly mountRank: number;
};

const bothTurns = (
  variant: Omit<PartVariant, "rotation">,
): readonly PartVariant[] => [
  { ...variant, rotation: 0 },
  ...(variant.width === variant.depth
    ? []
    : [
        {
          ...variant,
          rotation: 90 as const,
          width: variant.depth,
          depth: variant.width,
        },
      ]),
];

const needOf = (
  mount: Exclude<Mount, { readonly kind: "loose" }>,
  catalog: Pick<FillCatalog, "grids" | "parts">,
): GridNeed | null => {
  if (mount.kind === "grid") return gridNeedOf(mount, catalog);
  const base = findBaseById(catalog.parts, mount.basePartId);
  return base === undefined
    ? null
    : gridNeedOf({ gridId: base.gridId, base: { partId: base.id } }, catalog);
};

const variantsOn = (
  part: ContainerPart,
  mountRank: number,
  catalog: Pick<FillCatalog, "grids" | "parts">,
): readonly PartVariant[] => {
  const mount = part.mounts[mountRank];
  const container = { size: part.size, clearance: part.clearancePerSide };
  const height = installedHeight(
    part,
    mount.kind === "base"
      ? findBaseById(catalog.parts, mount.basePartId)
      : undefined,
  );
  const shared = { part, height, mountRank };
  if (mount.kind === "loose") {
    return bothTurns({ ...shared, ...nominalSize(container), cells: null });
  }
  const cells = needOf(mount, catalog);
  if (cells === null) return [];
  const { x, y } = cellSpan(container, mount.cells, cells.pitch);
  const size = { width: x * cells.pitch, depth: y * cells.pitch };
  return bothTurns({ ...shared, ...size, cells });
};

/** Each mount and orientation of a part that the catalog data permits. */
export const variantsOf = (
  part: ContainerPart,
  catalog: Pick<FillCatalog, "grids" | "parts">,
): readonly PartVariant[] =>
  part.mounts.flatMap((_, index) => variantsOn(part, index, catalog));

const nominalOf = ({ size, clearancePerSide }: ContainerPart) =>
  nominalSize({ size, clearance: clearancePerSide });

/** The area of the body plus its clearance. */
export const partArea = (part: ContainerPart): number => {
  const { width, depth } = nominalOf(part);
  return width * depth;
};

export const partLongSide = (part: ContainerPart): number => {
  const { width, depth } = nominalOf(part);
  return Math.max(width, depth);
};
