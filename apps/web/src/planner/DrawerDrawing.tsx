import type React from "react";
import type { PlacedPartId } from "@storagemaxxing/domain/Ids";
import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import {
  contains,
  formatLength,
  type Box,
  type Scene,
  type SceneBin,
} from "./plannerScene";
import styles from "./DrawerDrawing.module.css";

export type DrawingLayout = {
  /** The size of the picture and the corner of the drawer in it, in pixels. */
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  /** Pixels for each micrometre. */
  readonly scale: number;
};

const MARGIN = { left: 36, right: 16, top: 12, bottom: 68 } as const;

export const drawingLayout = (
  { width: roomWidth, height: roomHeight }: DOMRectReadOnly,
  { width, depth }: Scene,
): DrawingLayout => {
  const scale = Math.max(
    0,
    Math.min(
      (roomWidth - MARGIN.left - MARGIN.right) / width,
      (roomHeight - MARGIN.top - MARGIN.bottom) / depth,
    ),
  );
  return {
    width: roomWidth,
    height: roomHeight,
    scale,
    left:
      MARGIN.left +
      (roomWidth - MARGIN.left - MARGIN.right - width * scale) / 2,
    top:
      MARGIN.top +
      (roomHeight - MARGIN.top - MARGIN.bottom - depth * scale) / 2,
  };
};

type DrawnBin = { readonly bin: SceneBin; readonly shift: number };

const HIDDEN_SHIFT = 12;

/**
 * Small bins and the selected bin on top. A bin that hides another one fully
 * is drawn a little to the side, so that the user sees and can hold both.
 */
const inDrawOrder = (
  bins: readonly SceneBin[],
  topId: PlacedPartId | undefined,
): readonly DrawnBin[] => {
  const area = ({ width, depth }: Box) => width * depth;
  const ordered = bins.toSorted(
    (a, b) =>
      Number(a.id === topId) - Number(b.id === topId) || area(b) - area(a),
  );
  return ordered.map((bin, index) => ({
    bin,
    shift: ordered.slice(0, index).some((below) => contains(bin, below))
      ? HIDDEN_SHIFT
      : 0,
  }));
};

type DrawerDrawingProps = {
  readonly scene: Scene;
  readonly layout: DrawingLayout;
  readonly unit: DisplayUnit;
  readonly selectedId: PlacedPartId | undefined;
  /** The bin that the user drags now, at the place of a drop. */
  readonly draggedId: PlacedPartId | undefined;
  readonly toneOf: (bin: SceneBin) => number;
  readonly onPress: (
    event: React.PointerEvent<SVGGElement>,
    bin: SceneBin,
  ) => void;
  readonly onSelect: (bin: SceneBin | null) => void;
  readonly onKeyDown: (event: React.KeyboardEvent, bin: SceneBin) => void;
};

const CHARACTER = 7.4;

/** The text that has room in a bin. */
const fitText = (text: string, width: number): string => {
  const count = Math.floor((width - 14) / CHARACTER);
  if (text.length <= count) return text;
  return count < 3 ? "" : `${text.slice(0, count - 1)}…`;
};

/** "9 × 6 bin" is "9 × 6" in the drawing, where all parts are bins. */
const shortName = (name: string): string => name.replace(/ bin$/, "");

const PIN_PATH = "M-2.5-4.5h5l-1 3 1.5 1.5v1h-2.5v3.5h-1V1h-2.5V0l1.5-1.5z";

const BinText: React.FC<{
  readonly bin: SceneBin;
  readonly width: number;
  readonly height: number;
}> = ({ bin, width, height }) => {
  const second = bin.label !== "" && height > 44 ? shortName(bin.partName) : "";
  return (
    <>
      <text x={9} y={21} className={styles.name}>
        {fitText(shortName(bin.name), width - (bin.isPinned ? 20 : 0))}
      </text>
      <text x={9} y={38} className={styles.detail}>
        {fitText(second, width)}
      </text>
      {bin.isPinned && (
        <g transform={`translate(${width - 14} 15)`} className={styles.pin}>
          <circle r={9} />
          <path d={PIN_PATH} />
        </g>
      )}
    </>
  );
};

export const DrawerDrawing: React.FC<DrawerDrawingProps> = ({
  scene,
  layout,
  unit,
  selectedId,
  draggedId,
  toneOf,
  onPress,
  onSelect,
  onKeyDown,
}) => {
  const { left, top, scale } = layout;
  const width = scene.width * scale;
  const height = scene.depth * scale;
  /** The front of the drawer is at the bottom of the picture. */
  const place = (box: Box) => ({
    x: left + box.x * scale,
    y: top + (scene.depth - box.y - box.depth) * scale,
    width: box.width * scale,
    height: box.depth * scale,
  });
  const problemIds = new Set(scene.problems.flatMap(({ binIds }) => binIds));
  const classesOf = (bin: SceneBin): string =>
    [
      styles.bin,
      problemIds.has(bin.id) && styles.wrong,
      bin.id === selectedId && styles.selected,
      bin.id === draggedId && styles.dragged,
    ]
      .filter(Boolean)
      .join(" ");
  const middle = left + width / 2;
  const line = top + height + 56;

  return (
    <svg
      className={styles.drawing}
      width={layout.width}
      height={layout.height}
      role="group"
      aria-label="Drawer from above"
    >
      <defs>
        <pattern
          id="overlap"
          width={10}
          height={10}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={10} height={10} className={styles.overlapBack} />
          <path d="M0 0V10" className={styles.overlapLine} />
        </pattern>
      </defs>
      {/* The keyboard clears the selection with Escape. */}
      <rect
        x={left}
        y={top}
        width={width}
        height={height}
        className={styles.drawer}
        onClick={() => onSelect(null)}
      />
      {inDrawOrder(scene.bins, draggedId ?? selectedId).map(
        ({ bin, shift }) => {
          const box = place(bin);
          return (
            <g
              key={bin.id}
              transform={`translate(${box.x + shift} ${box.y + shift})`}
              className={classesOf(bin)}
              data-tone={toneOf(bin)}
              role="button"
              tabIndex={0}
              aria-pressed={bin.id === selectedId}
              aria-label={[
                bin.name,
                bin.label !== "" && bin.partName,
                bin.isPinned && "pinned",
                problemIds.has(bin.id) && "has a problem",
              ]
                .filter(Boolean)
                .join(", ")}
              onPointerDown={(event) => onPress(event, bin)}
              onClick={() => onSelect(bin)}
              onKeyDown={(event) => onKeyDown(event, bin)}
            >
              <rect
                x={1.5}
                y={1.5}
                width={Math.max(0, box.width - 3)}
                height={Math.max(0, box.height - 3)}
                rx={4}
              />
              <BinText bin={bin} width={box.width} height={box.height} />
            </g>
          );
        },
      )}
      {scene.problems.map(
        ({ box, text }, index) =>
          box && (
            <rect
              key={`${text}-${index}`}
              {...place(box)}
              className={styles.overlap}
            />
          ),
      )}
      <g className={styles.measures}>
        <path
          d={`M${left} ${line}H${left + width}M${left} ${line - 4}v8M${left + width} ${line - 4}v8M${left - 18} ${top}V${top + height}M${left - 22} ${top}h8M${left - 22} ${top + height}h8`}
        />
        <text x={middle} y={line - 6} textAnchor="middle">
          {formatLength(scene.width, unit)}
        </text>
        <text
          textAnchor="middle"
          transform={`translate(${left - 23} ${top + height / 2}) rotate(-90)`}
        >
          {formatLength(scene.depth, unit)}
        </text>
      </g>
      <g
        transform={`translate(${middle} ${top + height + 18})`}
        className={styles.front}
      >
        <rect x={-34} y={-12} width={68} height={24} rx={12} />
        <path d="M-24-2v4h11v-4" />
        <text x={-7} y={4.5}>
          Front
        </text>
      </g>
    </svg>
  );
};
