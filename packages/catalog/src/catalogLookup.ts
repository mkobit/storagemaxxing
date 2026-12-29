import type {
  GridId,
  PackId,
  PartId,
  SystemId,
} from "@storagemaxxing/domain/Ids";
import type { Pack } from "@storagemaxxing/domain/Pack";
import type { Grid } from "./Grid";
import type { GridTile } from "./GridTile";
import type { Part } from "@storagemaxxing/domain/Part";
import type { System } from "@storagemaxxing/domain/System";

export const findSystemById = (
  systems: readonly System[],
  id: SystemId,
): System | undefined => systems.find((system) => system.id === id);

export const findGridById = (
  grids: readonly Grid[],
  id: GridId,
): Grid | undefined => grids.find((grid) => grid.id === id);

export const findPartById = (
  parts: readonly Part[],
  id: PartId,
): Part | undefined => parts.find((part) => part.id === id);

export const findPackById = (
  systems: readonly System[],
  id: PackId,
): Pack | undefined =>
  systems.flatMap((system) => system.packs).find((pack) => pack.id === id);

export const findGridTileById = (
  tiles: readonly GridTile[],
  id: PartId,
): GridTile | undefined => tiles.find((tile) => tile.id === id);

/**
 * Parts of the allowed systems. `null` means no restriction, as returned by
 * `resolveAllowedSystems` in `packages/domain`.
 */
export const partsForSystems = (
  parts: readonly Part[],
  systemIds: readonly SystemId[] | null,
): readonly Part[] =>
  systemIds === null
    ? parts
    : parts.filter((part) => systemIds.includes(part.systemId));
