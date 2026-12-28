/** Grid footprints and heights of the legacy Gridfinity and openGrid bins. */
const FOOTPRINTS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [1, 2],
  [2, 1],
  [2, 2],
  [1, 3],
  [3, 1],
  [2, 3],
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
