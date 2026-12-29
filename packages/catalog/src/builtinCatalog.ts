import { AKROMILS_PARTS, AKROMILS_SYSTEM } from "./builtinAkromils";
import {
  GRIDFINITY_GRID,
  GRIDFINITY_PARTS,
  GRIDFINITY_SYSTEM,
  GRIDFINITY_TILES,
} from "./builtinGridfinity";
import {
  OPENGRID_GRID,
  OPENGRID_PARTS,
  OPENGRID_SYSTEM,
  OPENGRID_TILES,
} from "./builtinOpengrid";
import { SCHALLER_PARTS, SCHALLER_SYSTEM } from "./builtinSchaller";
import type { Grid } from "./Grid";
import type { GridTile } from "./GridTile";
import type { Part } from "@storagemaxxing/domain/Part";
import type { System } from "@storagemaxxing/domain/System";

export const BUILTIN_SYSTEMS: readonly System[] = [
  SCHALLER_SYSTEM,
  GRIDFINITY_SYSTEM,
  AKROMILS_SYSTEM,
  OPENGRID_SYSTEM,
];

export const BUILTIN_GRIDS: readonly Grid[] = [GRIDFINITY_GRID, OPENGRID_GRID];

export const BUILTIN_PARTS: readonly Part[] = [
  ...SCHALLER_PARTS,
  ...GRIDFINITY_PARTS,
  ...AKROMILS_PARTS,
  ...OPENGRID_PARTS,
];

export const BUILTIN_GRID_TILES: readonly GridTile[] = [
  ...GRIDFINITY_TILES,
  ...OPENGRID_TILES,
];
