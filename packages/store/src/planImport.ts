import type { Plan } from "@storagemaxxing/commands/Plan";
import {
  EMPTY_HISTORY,
  type PlanHistory,
} from "@storagemaxxing/domain/History";
import type { ProjectId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import type { PlanReadError } from "@storagemaxxing/project-file/PlanDocument";
import {
  applyImport,
  listImportOptions,
  type ImportOption,
  type ImportResult,
} from "@storagemaxxing/project-file/ProjectImport";
import {
  parseSaveFile,
  type HistoryStatus,
} from "@storagemaxxing/project-file/SaveFile";
import {
  decodeSharePayload,
  type ShareDecodeError,
} from "@storagemaxxing/project-file/ShareLink";
import type { ListedProject } from "./PlanStorage";

export type ImportSource =
  | { readonly kind: "save-file"; readonly json: string }
  | { readonly kind: "share"; readonly payload: string };

export type IncomingPlan = {
  readonly project: Project;
  readonly history: PlanHistory;
  readonly historyStatus: HistoryStatus;
  /** Empty when the project is consistent. */
  readonly issues: readonly ProjectIssue[];
};

/** An import that waits for the choice of the user. */
export type PreparedImport = {
  readonly incoming: IncomingPlan;
  readonly options: readonly ImportOption[];
  /** The saves that the options describe. A later save is a conflict. */
  readonly revisions: ReadonlyMap<ProjectId, number>;
};

export type ImportTarget =
  | { readonly kind: "create" }
  | { readonly kind: "update"; readonly targetId: ProjectId };

export type ImportReadFailure =
  | {
      readonly ok: false;
      readonly reason: "unreadable-import";
      readonly error: PlanReadError | ShareDecodeError;
    }
  | {
      readonly ok: false;
      readonly reason: "inconsistent-import";
      readonly issues: readonly ProjectIssue[];
    };

type ImportRead =
  { readonly ok: true; readonly incoming: IncomingPlan } | ImportReadFailure;

const readShare = (payload: string): ImportRead => {
  const read = decodeSharePayload(payload);
  if (read.ok) {
    return {
      ok: true,
      incoming: {
        project: read.plan,
        history: EMPTY_HISTORY,
        historyStatus: { kind: "complete" },
        issues: [],
      },
    };
  }
  return read.error === "inconsistent-plan"
    ? { ok: false, reason: "inconsistent-import", issues: read.issues }
    : { ok: false, reason: "unreadable-import", error: read.error };
};

const readFile = (json: string): ImportRead => {
  const read = parseSaveFile(json);
  if (!read.ok) {
    return { ok: false, reason: "unreadable-import", error: read.error };
  }
  const { plan: project, history, historyStatus, issues } = read;
  return { ok: true, incoming: { project, history, historyStatus, issues } };
};

export const readImport = (source: ImportSource): ImportRead =>
  source.kind === "share" ? readShare(source.payload) : readFile(source.json);

const readableProjects = (
  listed: readonly ListedProject[],
): readonly Project[] =>
  listed.flatMap((item) => (item.status === "readable" ? [item.project] : []));

export const describeImport = (
  incoming: IncomingPlan,
  listed: readonly ListedProject[],
): PreparedImport => ({
  incoming,
  options: listImportOptions(readableProjects(listed), incoming.project),
  revisions: new Map(
    listed.flatMap((item) =>
      item.status === "readable" ? [[item.project.id, item.revision]] : [],
    ),
  ),
});

const idOf = (item: ListedProject): ProjectId =>
  item.status === "readable" ? item.project.id : item.id;

/** The history of an import, or why it is empty. */
export type ImportHistoryStatus =
  | HistoryStatus
  | { readonly kind: "dropped"; readonly reason: "project-id-changed" };

type ResolvedImport =
  | {
      readonly ok: true;
      readonly plan: Plan;
      readonly historyStatus: ImportHistoryStatus;
    }
  | Extract<ImportResult, { readonly ok: false }>;

/**
 * The plan to save for a choice. A new project keeps its ID when no saved
 * project has it, so that a file that goes back to its source finds it again.
 * The events name the project in the scope of its rules. Thus the history is
 * correct only for the same ID.
 */
export const resolveImport = (
  { project, history, historyStatus }: IncomingPlan,
  listed: readonly ListedProject[],
  target: ImportTarget,
  newProjectId: () => ProjectId,
): ResolvedImport => {
  const isUsed = listed.some((item) => idOf(item) === project.id);
  const result = applyImport(
    readableProjects(listed),
    project,
    target.kind === "update"
      ? target
      : { kind: "create", newId: isUsed ? newProjectId() : project.id },
  );
  if (!result.ok) return result;
  const imported = result.projects.find((item) => item.id === result.projectId);
  if (imported === undefined) return { ok: false, error: "unknown-target" };
  return imported.id === project.id || history.events.length === 0
    ? { ok: true, plan: { project: imported, history }, historyStatus }
    : {
        ok: true,
        plan: { project: imported, history: EMPTY_HISTORY },
        historyStatus: { kind: "dropped", reason: "project-id-changed" },
      };
};
