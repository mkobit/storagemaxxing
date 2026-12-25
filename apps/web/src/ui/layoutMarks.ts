import type { BinSpec } from "@storagemaxxing/catalog/bin";
import { findGridPitch } from "@storagemaxxing/catalog/gridPitch";

export type MarkRect = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly l: number;
};

const UNFILLED_DOT_PX = 2;
const UNFILLED_STEP_PX = 10;

/** A bin size in grid units, or in inches for a system without a grid. */
export const formatBinSize = (spec: BinSpec): string => {
  const pitch = findGridPitch(spec.system);
  const side = (value: number): string =>
    String(
      pitch === undefined
        ? Number(value.toFixed(2))
        : Math.round(value / pitch),
    );
  const size = `${side(spec.nominal.w)}×${side(spec.nominal.l)}`;
  return pitch === undefined ? `${size} in` : size;
};

const offsets = (length: number, step: number): readonly number[] =>
  step > 0
    ? Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step)
    : [];

/** Dots over the whole area. Bins drawn afterwards cover them. */
export const drawUnfilledDots = (
  ctx: CanvasRenderingContext2D,
  area: MarkRect,
  color: string,
): void => {
  ctx.save();
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.strokeStyle = color;
  ctx.lineWidth = UNFILLED_DOT_PX;
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.setLineDash([UNFILLED_DOT_PX, UNFILLED_STEP_PX - UNFILLED_DOT_PX]);
  offsets(area.l, UNFILLED_STEP_PX).forEach((dy) => {
    ctx.beginPath();
    ctx.moveTo(area.x, area.y + dy);
    ctx.lineTo(area.x + area.w, area.y + dy);
    ctx.stroke();
  });
  ctx.restore();
};

export const drawPitchGrid = (
  ctx: CanvasRenderingContext2D,
  area: MarkRect,
  grid: { readonly stepPx: number; readonly color: string },
): void => {
  ctx.save();
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.strokeStyle = grid.color;
  ctx.lineWidth = 1;
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  offsets(area.w, grid.stepPx).forEach((dx) => {
    ctx.moveTo(area.x + dx, area.y);
    ctx.lineTo(area.x + dx, area.y + area.l);
  });
  offsets(area.l, grid.stepPx).forEach((dy) => {
    ctx.moveTo(area.x, area.y + dy);
    ctx.lineTo(area.x + area.w, area.y + dy);
  });
  ctx.stroke();
  ctx.restore();
};

// Canvas text does not follow the user's text size unless it is derived from it.
const labelFontPx = (): number =>
  0.6875 *
  (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
    16);

/** Draws the size in the middle of a bin, if the bin is large enough for it. */
export const drawBinSizeLabel = (
  ctx: CanvasRenderingContext2D,
  footprint: MarkRect,
  label: {
    readonly text: string;
    readonly textColor: string;
    readonly bgColor: string;
  },
): void => {
  const fontPx = labelFontPx();
  ctx.save();
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.font = `${fontPx}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textWidth =
    typeof ctx.measureText === "function"
      ? ctx.measureText(label.text).width
      : label.text.length * fontPx * 0.6;
  const width = textWidth + fontPx / 2;
  const height = fontPx * 1.3;
  if (width < footprint.w && height < footprint.l) {
    const x = footprint.x + footprint.w / 2;
    const y = footprint.y + footprint.l / 2;
    ctx.fillStyle = label.bgColor;
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    ctx.fillStyle = label.textColor;
    ctx.fillText(label.text, x, y);
  }
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.restore();
};
