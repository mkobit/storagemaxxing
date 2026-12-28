import { describe, expect, test } from "bun:test";
import { EventSchema } from "@storagemaxxing/domain/Event";
import { MAX_HISTORY_EVENTS } from "@storagemaxxing/domain/History";
import { eventId } from "@storagemaxxing/domain/Ids";
import { applyCommand } from "../src/applyCommand";
import { jumpToEvent, redo, undo } from "../src/navigateHistory";
import type { NavigationResult, Plan } from "../src/Plan";
import { A, context, filled, HOME, run, size, systems, VIEW } from "./fixtures";

const start = filled();

const rename = (plan: Plan, name: string, step?: number) =>
  run(plan, { kind: "renameSurface", surfaceId: A, name }, step);

const moved = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const first = run(start, {
  kind: "resizeSurface",
  surfaceId: A,
  size: size(210, 84),
});
const second = run(first.plan, {
  kind: "addRule",
  scope: HOME,
  strength: "hard",
  rule: systems("schaller"),
});
const third = rename(second.plan, "Last");

describe("events", () => {
  test("form a chain and agree with the event schema", () => {
    const { events, cursor } = third.plan.history;
    expect(events).toEqual([first.event, second.event, third.event]);
    expect(cursor).toBe(3);
    expect(events.map((event) => event.parentId)).toEqual([
      null,
      first.event.id,
      second.event.id,
    ]);
    expect(events.map((event) => EventSchema.parse(event))).toEqual([
      ...events,
    ]);
    expect(second.event).toMatchObject({
      command: "addRule",
      ...second.effects,
    });
  });

  test("refuses an event ID that the history has", () => {
    expect(
      applyCommand(
        first.plan,
        { kind: "renameSurface", surfaceId: A, name: "X" },
        { ...context(5), eventId: first.event.id },
      ),
    ).toEqual({ ok: false, reason: "duplicate-event-id" });
  });
});

describe("undo and redo", () => {
  test("apply the saved changes and add no event", () => {
    const undone = undo(third.plan, VIEW);
    expect(moved(undone)).toEqual({
      project: second.plan.project,
      history: { events: third.plan.history.events, cursor: 2 },
    });
    expect(moved(undo(moved(undone), VIEW)).project).toEqual(
      first.plan.project,
    );
    expect(moved(redo(moved(undone), VIEW))).toEqual(third.plan);
  });

  test("return the effects on the surfaces", () => {
    const redone = redo(moved(undo(second.plan, VIEW)), VIEW);
    expect(redone.ok && redone.effects).toEqual(second.effects);
    const undone = undo(second.plan, VIEW);
    expect(
      undone.ok &&
        undone.effects.surfaceEffects.map((effect) => ({
          ...effect,
          placementsAdded: effect.placementsRemoved,
          placementsRemoved: effect.placementsAdded,
        })),
    ).toEqual([...second.effects.surfaceEffects]);
  });

  test("have a reason when there is nothing to do", () => {
    expect(undo(start, VIEW)).toEqual({ ok: false, reason: "nothing-to-undo" });
    expect(redo(third.plan, VIEW)).toEqual({
      ok: false,
      reason: "nothing-to-redo",
    });
  });

  test("a new change drops the undone tail", () => {
    const back = moved(undo(moved(undo(third.plan, VIEW)), VIEW));
    const next = rename(back, "Other", 9);
    expect(next.plan.history).toEqual({
      events: [first.event, next.event],
      cursor: 2,
    });
    expect(next.event.parentId).toBe(first.event.id);
    expect(redo(next.plan, VIEW).ok).toBe(false);
  });
});

describe("jump to an event", () => {
  test("goes back and forward to the state after the event", () => {
    const back = moved(jumpToEvent(third.plan, first.event.id, VIEW));
    expect(back).toEqual({
      project: first.plan.project,
      history: { events: third.plan.history.events, cursor: 1 },
    });
    expect(moved(jumpToEvent(back, third.event.id, VIEW))).toEqual(third.plan);
  });

  test("refuses an unknown event and the current event", () => {
    expect(jumpToEvent(third.plan, eventId("gone"), VIEW)).toEqual({
      ok: false,
      reason: "unknown-event",
    });
    expect(jumpToEvent(third.plan, third.event.id, VIEW)).toEqual({
      ok: false,
      reason: "no-change",
    });
  });
});

test("the history keeps the last 200 events, and each can be undone", () => {
  const steps = MAX_HISTORY_EVENTS + 5;
  const plans = Array.from({ length: steps }).reduce<readonly Plan[]>(
    (list, _, step) => [
      ...list,
      rename(list[list.length - 1], `Name ${step}`, step).plan,
    ],
    [start],
  );
  const last = plans[steps];
  expect(last.history.events).toHaveLength(MAX_HISTORY_EVENTS);
  expect(last.history.cursor).toBe(MAX_HISTORY_EVENTS);
  expect(last.history.events[0].id).toBe(eventId("event-5"));
  const oldest = Array.from({ length: MAX_HISTORY_EVENTS }).reduce<Plan>(
    (plan) => moved(undo(plan, VIEW)),
    last,
  );
  expect(oldest.project).toEqual(plans[5].project);
  expect(undo(oldest, VIEW).ok).toBe(false);
});
