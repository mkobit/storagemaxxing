import type React from "react";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { Size } from "./plannerScene";
import styles from "./InventoryList.module.css";

export type InventoryBin = {
  readonly partId: PartId;
  readonly name: string;
  readonly size: Size;
  readonly left: number;
  readonly tone: number;
};

type InventoryListProps = {
  readonly items: readonly InventoryBin[];
  /** A drag moves a bin out of the inventory. */
  readonly onPress: (
    event: React.PointerEvent<HTMLButtonElement>,
    item: InventoryBin,
  ) => void;
  /** A tap puts a bin in the first free place. */
  readonly onAdd: (item: InventoryBin) => void;
};

/** Pixels for the longest side of the largest bin. */
const PICTURE_SIZE = 64;

export const InventoryList: React.FC<InventoryListProps> = ({
  items,
  onPress,
  onAdd,
}) => {
  const longest = Math.max(
    1,
    ...items.map(({ size }) => Math.max(size.width, size.depth)),
  );
  const scale = PICTURE_SIZE / longest;
  return (
    <aside className={styles.inventory} aria-label="Your bins">
      <h2>Your bins</h2>
      <ul>
        {items.map((item) => (
          <li key={item.partId}>
            <button
              type="button"
              disabled={item.left === 0}
              onPointerDown={(event) => onPress(event, item)}
              onClick={() => onAdd(item)}
            >
              <span className={styles.picture} aria-hidden="true">
                <span
                  data-tone={item.tone}
                  style={{
                    width: item.size.width * scale,
                    height: item.size.depth * scale,
                  }}
                />
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.left === 0 ? "All placed" : `${item.left} left`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
};
