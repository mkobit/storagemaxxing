import { EventSchema, type Event } from "@storagemaxxing/domain/Event";
import { capHistory, isCursorInRange } from "@storagemaxxing/domain/History";
import type { ProjectId } from "@storagemaxxing/domain/Ids";
import { ProjectSchema } from "@storagemaxxing/domain/Project";
import { isJsonRecord, parseJson } from "@storagemaxxing/project-file/Json";
import { CURRENT_SCHEMA_VERSION } from "@storagemaxxing/project-file/Migration";
import type { PlanReadError } from "@storagemaxxing/project-file/PlanDocument";
import { parseSaveFile } from "@storagemaxxing/project-file/SaveFile";
import { z } from "zod";
import type {
  ListedProject,
  LoadedPlan,
  SavedPlan,
  SaveRequest,
  UnreadablePlan,
} from "./PlanStorage";

const HistoryRecordSchema = z
  .object({
    cursor: z.number(),
    /** The event records are `firstSequence` to `+ eventCount - 1`. */
    firstSequence: z.number().int().nonnegative(),
    eventCount: z.number().int().nonnegative(),
  })
  .readonly();

/**
 * One project in the database. The plan is JSON text, and each event is a
 * separate record of JSON text. Together they are the parts of a save file, so
 * `project-file` decides if they are valid and migrates them.
 */
const PlanRecordSchema = z
  .object({
    revision: z.number().int().positive(),
    savedAt: z.string(),
    schemaVersion: z.number(),
    plan: z.string(),
    /** `null` when it is damaged. The plan can still be good. */
    history: HistoryRecordSchema.nullable().catch(null),
  })
  .readonly();

export type PlanRecord = z.infer<typeof PlanRecordSchema>;

const EventTextsSchema = z.array(z.string()).readonly();

/** The text also shows damage, and a project that was deleted and made again. */
export const isSameSave = (
  record: PlanRecord | null,
  saved: SavedPlan,
): boolean =>
  record !== null &&
  record.revision === saved.revision &&
  record.schemaVersion === saved.schemaVersion &&
  record.plan === saved.planText;

export const parsePlanRecord = (raw: unknown): PlanRecord | null =>
  PlanRecordSchema.safeParse(raw).data ?? null;

/** Save-file text. `events` is JSON text, and `null` is not a valid list. */
const saveFileText = (
  { schemaVersion, plan }: PlanRecord,
  events: string,
  cursor: number,
): string =>
  `{"schemaVersion":${schemaVersion},"plan":${plan},"events":${events},"cursor":${cursor}}`;

const historyText = (
  { history }: PlanRecord,
  rawEvents: readonly unknown[],
): string => {
  const texts = EventTextsSchema.safeParse(rawEvents);
  return texts.success && texts.data.length === history?.eventCount
    ? `[${texts.data.join(",")}]`
    : "null";
};

const readSaveFile = (record: PlanRecord, rawEvents: readonly unknown[]) => {
  const cursor = record.history?.cursor ?? 0;
  const read = parseSaveFile(
    saveFileText(record, historyText(record, rawEvents), cursor),
  );
  // Event text that is not JSON damages all of the text, but not the plan.
  return read.ok || read.error !== "invalid-json"
    ? read
    : parseSaveFile(saveFileText(record, "null", cursor));
};

const unreadable = (error: PlanReadError): UnreadablePlan => ({
  ok: false,
  reason: "unreadable",
  error,
});

/** Read a project from its record and its event records. */
export const readSavedPlan = (
  id: ProjectId,
  record: PlanRecord | null,
  rawEvents: readonly unknown[],
): LoadedPlan | UnreadablePlan => {
  if (record === null) return unreadable("invalid-document");
  const read = readSaveFile(record, rawEvents);
  if (!read.ok) return unreadable(read.error);
  // The next save would write the plan under the ID that is in the plan.
  if (read.plan.id !== id) return unreadable("invalid-document");
  const { history, historyStatus, issues } = read;
  const isAsSaved =
    record.schemaVersion === CURRENT_SCHEMA_VERSION &&
    historyStatus.kind === "complete";
  return {
    ok: true,
    plan: { project: read.plan, history },
    saved: {
      revision: record.revision,
      schemaVersion: record.schemaVersion,
      planText: record.plan,
      // Without events here, the next save writes all event records again.
      events: isAsSaved ? history.events : [],
      firstSequence: record.history?.firstSequence ?? 0,
    },
    savedAt: record.savedAt,
    historyStatus,
    issues,
  };
};

/** The name for a list, from a plan that is not valid. It is only for display. */
const nameIn = (record: PlanRecord | null): string | null => {
  const json = parseJson(record?.plan ?? "");
  return json.ok &&
    isJsonRecord(json.value) &&
    typeof json.value.name === "string"
    ? json.value.name
    : null;
};

export const readListedProject = (
  id: ProjectId,
  raw: unknown,
): ListedProject => {
  const record = parsePlanRecord(raw);
  const read = readSavedPlan(id, record, []);
  return read.ok
    ? {
        status: "readable",
        project: read.plan.project,
        issues: read.issues,
        revision: read.saved.revision,
        savedAt: read.savedAt,
      }
    : {
        status: "unreadable",
        id,
        name: nameIn(record),
        savedAt: record?.savedAt ?? null,
        error: read.error,
      };
};

/** What one save writes. */
export type PlanWrite = {
  readonly record: PlanRecord;
  readonly saved: SavedPlan;
  /**
   * The saved event records that stay: `keptCount` from `firstSequence`. All
   * other event records of the project go away.
   */
  readonly firstSequence: number;
  readonly keptCount: number;
  /** The text of the new event records, which follow the kept ones. */
  readonly added: readonly string[];
};

/**
 * An event object is immutable, so the same object has the data that is saved.
 * The history changes only at its two ends, so the kept events are one run.
 */
const keptEvents = (saved: SavedPlan | null, next: readonly Event[]) => {
  const old = saved?.events ?? [];
  const offset = Math.max(0, next.length === 0 ? 0 : old.indexOf(next[0]));
  const change = next.findIndex((event, i) => event !== old[offset + i]);
  const keptCount = change === -1 ? next.length : change;
  return {
    keptCount,
    firstSequence: keptCount === 0 ? 0 : (saved?.firstSequence ?? 0) + offset,
  };
};

/**
 * Prepare a save, or return `null` for data that a load cannot read back. It
 * checks the plan and the new events. The kept events passed this check before.
 */
export const preparePlanWrite = ({
  plan,
  saved,
  savedAt,
}: SaveRequest): PlanWrite | null => {
  if (!isCursorInRange(plan.history.events, plan.history.cursor)) return null;
  const { events, cursor } = capHistory(plan.history);
  const { keptCount, firstSequence } = keptEvents(saved, events);
  const project = ProjectSchema.safeParse(plan.project);
  const added = z.array(EventSchema).safeParse(events.slice(keptCount));
  if (!project.success || !added.success) return null;
  const revision = (saved?.revision ?? 0) + 1;
  const planText = JSON.stringify(project.data);
  return {
    record: {
      revision,
      savedAt,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      plan: planText,
      history: { cursor, firstSequence, eventCount: events.length },
    },
    saved: {
      revision,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      planText,
      events,
      firstSequence,
    },
    firstSequence,
    keptCount,
    added: added.data.map((event) => JSON.stringify(event)),
  };
};
