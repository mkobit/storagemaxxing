import { describe, expect, test } from "bun:test";
import {
  capHistory,
  isCursorInRange,
  MAX_HISTORY_EVENTS,
} from "../src/History";
import { renameEvents } from "./fixtures";

describe("cursor", () => {
  test.each([
    [0, 0, true],
    [3, 0, true],
    [3, 3, true],
    [3, 4, false],
    [3, -1, false],
    [3, 1.5, false],
    [0, 1, false],
    [3, Number.NaN, false],
  ])("with %d events, cursor %d is in range: %p", (count, cursor, valid) => {
    expect(isCursorInRange(renameEvents(count), cursor)).toBe(valid);
  });
});

describe("cap", () => {
  test("the cap is 200", () => {
    expect(MAX_HISTORY_EVENTS).toBe(200);
  });

  test("a history at the cap is unchanged", () => {
    const history = { events: renameEvents(200), cursor: 7 };
    expect(capHistory(history)).toEqual(history);
  });

  // events, cursor -> first kept event, last kept event, new cursor
  const rows: readonly (readonly [number, number, readonly unknown[]])[] = [
    [250, 250, ["event-50", "event-249", 200]],
    [250, 120, ["event-50", "event-249", 70]],
    [250, 50, ["event-50", "event-249", 0]],
    // Undone past the drop boundary: keep the events next to the cursor.
    [250, 10, ["event-10", "event-209", 0]],
    [250, 0, ["event-0", "event-199", 0]],
  ];

  test.each(rows)("%d events at cursor %d", (count, cursor, expected) => {
    const capped = capHistory({ events: renameEvents(count), cursor });
    expect(capped.events).toHaveLength(200);
    const { events } = capped;
    expect<unknown>([events[0].id, events[199].id, capped.cursor]).toEqual([
      ...expected,
    ]);
  });
});
