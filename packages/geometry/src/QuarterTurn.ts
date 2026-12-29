import { micrometres, type Micrometres } from "./Micrometres";
import { createRect, type Rect } from "./Outline";

/** A rotation about an axis away from the face, in degrees. */
export type QuarterTurn = 0 | 90 | 180 | 270;

const TURNS = [0, 90, 180, 270] as const satisfies readonly QuarterTurn[];

/** One rotation after the other. */
export const addTurns = (a: QuarterTurn, b: QuarterTurn): QuarterTurn =>
  TURNS[((a + b) / 90) % 4];

/** The rotation that goes back. */
export const oppositeTurn = (turn: QuarterTurn): QuarterTurn =>
  TURNS[((360 - turn) / 90) % 4];

type Size = Pick<Rect, "width" | "height">;

/** The size of a box after a rotation. */
export const turnSize = ({ width, height }: Size, turn: QuarterTurn): Size =>
  turn === 90 || turn === 270
    ? { width: height, height: width }
    : { width, height };

const at = (value: number): Micrometres => micrometres(value);

/**
 * `rect` after the box around it turns. The corner with the lowest coordinates
 * of the box is at 0, 0 before and after the rotation. A turn of 90 degrees
 * moves the x axis to the y axis.
 */
export const turnRect = (rect: Rect, box: Size, turn: QuarterTurn): Rect => {
  const { x, y } = rect;
  const { width, height } = turnSize(rect, turn);
  const right = box.width - x - rect.width;
  const back = box.height - y - rect.height;
  switch (turn) {
    case 0:
      return rect;
    case 90:
      return createRect(at(back), x, width, height);
    case 180:
      return createRect(at(right), at(back), width, height);
    case 270:
      return createRect(y, at(right), width, height);
  }
};
