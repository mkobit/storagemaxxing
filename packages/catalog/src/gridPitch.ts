import { inches, Inches } from "@storagemaxxing/geometry/Inches";
import { StorageSystem } from "./StorageSystem";

/** Systems whose bins sit on a fixed grid, with the grid unit in millimeters. */
export const GRID_PITCH_MM: Readonly<Partial<Record<StorageSystem, number>>> =
  Object.freeze({ gridfinity: 42, opengrid: 28 });

export const findGridPitch = (
  system: StorageSystem | undefined,
): Inches | undefined => {
  const pitch = system === undefined ? undefined : GRID_PITCH_MM[system];
  return pitch === undefined ? undefined : inches(pitch / 25.4);
};
