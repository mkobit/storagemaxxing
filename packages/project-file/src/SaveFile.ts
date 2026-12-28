import { EventSchema, type Event } from "@storagemaxxing/domain/Event";
import {
  capHistory,
  EMPTY_HISTORY,
  hasUniqueEventIds,
  isCursorInRange,
  type PlanHistory,
} from "@storagemaxxing/domain/History";
import { ProjectSchema, type Project } from "@storagemaxxing/domain/Project";
import {
  validateProject,
  type ProjectIssue,
} from "@storagemaxxing/domain/ProjectValidation";
import { z } from "zod";
import type { JsonRecord } from "./Json";
import { CURRENT_SCHEMA_VERSION } from "./Migration";
import { readPlanDocument, type PlanReadError } from "./PlanDocument";
import { readStrict } from "./StrictRead";

export type HistoryDropReason =
  "unreadable-events" | "invalid-cursor" | "duplicate-event-id";

/** What happened to the saved history during a load. */
export type HistoryStatus =
  | { readonly kind: "complete" }
  | { readonly kind: "trimmed"; readonly droppedCount: number }
  | { readonly kind: "dropped"; readonly reason: HistoryDropReason };

export type SaveFileLoadResult =
  | {
      readonly ok: true;
      readonly plan: Project;
      readonly history: PlanHistory;
      readonly historyStatus: HistoryStatus;
      /** Empty when the plan is consistent. */
      readonly issues: readonly ProjectIssue[];
    }
  | { readonly ok: false; readonly error: PlanReadError };

export type SaveFileWriteError =
  "invalid-plan" | "invalid-events" | "invalid-cursor" | "duplicate-event-id";

export type SaveFileWriteResult =
  | { readonly ok: true; readonly json: string }
  | { readonly ok: false; readonly error: SaveFileWriteError };

const EventListSchema = z.array(EventSchema).readonly();

const historyError = (
  events: readonly Event[],
  cursor: number,
): "invalid-cursor" | "duplicate-event-id" | null => {
  if (!isCursorInRange(events, cursor)) return "invalid-cursor";
  return hasUniqueEventIds(events) ? null : "duplicate-event-id";
};

/**
 * Encode `{ schemaVersion, plan, events, cursor }`. The history is capped with
 * {@link capHistory}. Data that a load cannot read back is refused.
 */
export const serializeSaveFile = (
  plan: Project,
  history: PlanHistory,
): SaveFileWriteResult => {
  const parsedPlan = ProjectSchema.safeParse(plan);
  if (!parsedPlan.success) return { ok: false, error: "invalid-plan" };
  const events = EventListSchema.safeParse(history.events);
  if (!events.success) return { ok: false, error: "invalid-events" };
  const error = historyError(events.data, history.cursor);
  if (error !== null) return { ok: false, error };
  const capped = capHistory({ events: events.data, cursor: history.cursor });
  return {
    ok: true,
    json: JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      plan: parsedPlan.data,
      events: capped.events,
      cursor: capped.cursor,
    }),
  };
};

type HistoryRead = {
  readonly history: PlanHistory;
  readonly historyStatus: HistoryStatus;
};

const dropped = (reason: HistoryDropReason): HistoryRead => ({
  history: EMPTY_HISTORY,
  historyStatus: { kind: "dropped", reason },
});

const keep = (history: PlanHistory): HistoryRead => {
  const capped = capHistory(history);
  const droppedCount = history.events.length - capped.events.length;
  return {
    history: capped,
    historyStatus:
      droppedCount === 0
        ? { kind: "complete" }
        : { kind: "trimmed", droppedCount },
  };
};

const readHistory = ({ events, cursor }: JsonRecord): HistoryRead => {
  const read = readStrict(EventListSchema, events);
  if (read === null) return dropped("unreadable-events");
  if (typeof cursor !== "number") return dropped("invalid-cursor");
  const error = historyError(read, cursor);
  return error === null ? keep({ events: read, cursor }) : dropped(error);
};

/**
 * Load a save file. `plan` is read as saved; events are never replayed. A bad
 * history does not block the plan: `historyStatus` reports the loss. An
 * inconsistent plan also loads, so that the user can reach it: `issues` lists
 * the problems, and the caller must check them before it relies on a reference.
 */
export const parseSaveFile = (json: string): SaveFileLoadResult => {
  const read = readPlanDocument(json);
  return read.ok
    ? {
        ok: true,
        plan: read.plan,
        issues: validateProject(read.plan),
        ...readHistory(read.document),
      }
    : read;
};
