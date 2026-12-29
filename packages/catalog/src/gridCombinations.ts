/**
 * Grid footprints and heights of the Gridfinity and openGrid bins, with the long
 * side first. A placed part can rotate a bin, so 1 x 2 is not a different part.
 */
const FOOTPRINTS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [2, 1],
  [2, 2],
  [3, 1],
  [3, 2],
  [3, 3],
];

const HEIGHTS: readonly number[] = [1, 2, 3, 4];

export type GridCombination = {
  readonly cellsX: number;
  readonly cellsY: number;
  readonly heightUnits: number;
};

export const GRID_COMBINATIONS: readonly GridCombination[] = FOOTPRINTS.flatMap(
  ([cellsX, cellsY]) =>
    HEIGHTS.map((heightUnits) => ({ cellsX, cellsY, heightUnits })),
);
