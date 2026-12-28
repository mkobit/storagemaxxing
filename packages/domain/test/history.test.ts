import { describe, expect, test } from "bun:test";
import {
  appendEvent,
  capHistory,
  isCursorInRange,
  MAX_HISTORY_EVENTS,
  type PlanHistory,
} from "../src/History";
import { renameEvent, renameEvents } from "./fixtures";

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

describe("append", () => {
  const ids = (history: PlanHistory) => history.events.map((event) => event.id);

  test.each([
    ["at the end", 3, ["event-0", "event-1", "event-2", "event-9"], 4],
    ["after an undo, drops the undone tail", 1, ["event-0", "event-9"], 2],
    ["after all events are undone", 0, ["event-9"], 1],
  ])("%s", (_label, cursor, expected, newCursor) => {
    const history = { events: renameEvents(3), cursor };
    const next = appendEvent(history, renameEvent(9));
    expect<unknown>(ids(next)).toEqual(expected);
    expect(next.cursor).toBe(newCursor);
    expect(history.events).toHaveLength(3);
  });

  test("drops the oldest event at the cap", () => {
    const next = appendEvent(
      { events: renameEvents(200), cursor: 200 },
      renameEvent(200),
    );
    expect(next.events).toHaveLength(200);
    expect<unknown>([next.events[0].id, next.events[199].id]).toEqual([
      "event-1",
      "event-200",
    ]);
    expect(next.cursor).toBe(200);
  });
});
