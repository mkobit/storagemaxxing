import {
  addUm,
  micrometres,
  mulUm,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";

/**
 * The catalog has one tolerance convention: a part body plus `clearancePerSide`
 * on each of two opposite sides is the space that the part occupies.
 * The convention is horizontal (width and depth); it does not apply to height.
 *
 * Convert a total per-axis tolerance. An odd total rounds up by `0.5 µm`.
 */
export const clearanceFromTotal = (total: Micrometres): Micrometres =>
  micrometres(Math.ceil(total / 2));

/** Space that one axis of a body occupies with its clearance. */
export const occupiedLength = (
  body: Micrometres,
  clearancePerSide: Micrometres,
): Micrometres => addUm(body, mulUm(clearancePerSide, 2));
