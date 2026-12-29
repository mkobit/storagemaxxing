import { AKROMILS_PARTS, AKROMILS_SYSTEM } from "./builtinAkromils";
import {
  GRIDFINITY_BASES,
  GRIDFINITY_GRID,
  GRIDFINITY_PARTS,
  GRIDFINITY_SYSTEM,
} from "./builtinGridfinity";
import {
  OPENGRID_BASES,
  OPENGRID_GRID,
  OPENGRID_PARTS,
  OPENGRID_SYSTEM,
} from "./builtinOpengrid";
import { SCHALLER_PARTS, SCHALLER_SYSTEM } from "./builtinSchaller";
import type { Grid } from "./Grid";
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
  ...GRIDFINITY_BASES,
  ...OPENGRID_BASES,
];
