import type { EventId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { applyProjectSlice } from "@storagemaxxing/domain/ProjectSlice";
import type { LayoutView, NavigationResult, Plan } from "./Plan";
import { planEffects } from "./planEffects";
import { failure } from "./PlanFailure";

const projectAt = (
  { project, history: { events, cursor } }: Plan,
  target: number,
): Project =>
  target < cursor
    ? events
        .slice(target, cursor)
        .toReversed()
        .reduce(
          (current, event) => applyProjectSlice(current, event.delta.before),
          project,
        )
    : events
        .slice(cursor, target)
        .reduce(
          (current, event) => applyProjectSlice(current, event.delta.after),
          project,
        );

const moveTo = (
  plan: Plan,
  cursor: number,
  view: LayoutView,
): NavigationResult => {
  const project = projectAt(plan, cursor);
  return {
    ok: true,
    plan: { project, history: { events: plan.history.events, cursor } },
    effects: planEffects(plan.project, project, view),
  };
};

/** Go to the state before the last event. The event stays, for a redo. */
export const undo = (plan: Plan, view: LayoutView): NavigationResult =>
  plan.history.cursor === 0
    ? failure({ reason: "nothing-to-undo" })
    : moveTo(plan, plan.history.cursor - 1, view);

/** Apply the event that the last undo removed. */
export const redo = (plan: Plan, view: LayoutView): NavigationResult =>
  plan.history.cursor === plan.history.events.length
    ? failure({ reason: "nothing-to-redo" })
    : moveTo(plan, plan.history.cursor + 1, view);

/** Go to the state directly after an event, before or after the current one. */
export const jumpToEvent = (
  plan: Plan,
  eventId: EventId,
  view: LayoutView,
): NavigationResult => {
  const { events, cursor } = plan.history;
  const index = events.findIndex((event) => event.id === eventId);
  if (index === -1) return failure({ reason: "unknown-event" });
  return index + 1 === cursor
    ? failure({ reason: "no-change" })
    : moveTo(plan, index + 1, view);
};
