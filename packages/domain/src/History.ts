import type { Event } from "./Event";

/** Largest number of events that a saved history keeps. */
export const MAX_HISTORY_EVENTS = 200;

/**
 * Linear history. `cursor` is the number of events that are applied to the plan.
 * `events[0..cursor)` can be undone. `events[cursor..]` can be redone.
 * `cursor = 0` means that the history is empty or that all events are undone.
 * `cursor = events.length` means that nothing is undone.
 */
export type PlanHistory = {
  readonly events: readonly Event[];
  readonly cursor: number;
};

export const EMPTY_HISTORY: PlanHistory = { events: [], cursor: 0 };

export const isCursorInRange = (
  events: readonly unknown[],
  cursor: number,
): boolean =>
  Number.isInteger(cursor) && cursor >= 0 && cursor <= events.length;

export const hasUniqueEventIds = (events: readonly Event[]): boolean =>
  new Set(events.map((event) => event.id)).size === events.length;

/**
 * Cap a history that has a cursor in range. The oldest applied events go first,
 * and the cursor moves down with them. If there are not sufficient applied
 * events, the rest goes from the far end of the redo tail. Thus the events that
 * stay are contiguous and still agree with the plan.
 */
export const capHistory = (history: PlanHistory): PlanHistory => {
  const excess = Math.max(0, history.events.length - MAX_HISTORY_EVENTS);
  const dropped = Math.min(excess, history.cursor);
  return {
    events: history.events.slice(dropped, dropped + MAX_HISTORY_EVENTS),
    cursor: history.cursor - dropped,
  };
};

/**
 * Add a new change: drop the undone tail, add the event, and apply the cap.
 */
export const appendEvent = (history: PlanHistory, event: Event): PlanHistory =>
  capHistory({
    events: [...history.events.slice(0, history.cursor), event],
    cursor: history.cursor + 1,
  });
