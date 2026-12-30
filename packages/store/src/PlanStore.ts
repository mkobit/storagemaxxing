import { applyCommand } from "@storagemaxxing/commands/applyCommand";
import {
  jumpToEvent,
  redo,
  undo,
} from "@storagemaxxing/commands/navigateHistory";
import type { NavigationResult, Plan } from "@storagemaxxing/commands/Plan";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { PlanFailure } from "@storagemaxxing/commands/PlanFailure";
import { EMPTY_HISTORY } from "@storagemaxxing/domain/History";
import type { EventId, ProjectId } from "@storagemaxxing/domain/Ids";
import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
  ProjectSchema,
} from "@storagemaxxing/domain/Project";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import { serializeSaveFile } from "@storagemaxxing/project-file/SaveFile";
import type { ImportSource, ImportTarget, PreparedImport } from "./planImport";
import { importNow, prepareNow } from "./importActions";
import { openPlanOf, type PlanParts, type PlanStoreParts } from "./planParts";
import { createPlanSession, type PlanSession } from "./planSession";
import {
  UNSAVED,
  type CloseResult,
  type CommandOutcome,
  type CreateResult,
  type ExportResult,
  type ImportOutcome,
  type NavigationOutcome,
  type OpenResult,
  type PrepareResult,
  type SaveStatus,
} from "./PlanState";
import type { ListResult, RemoveResult } from "./PlanStorage";
import { createTaskQueue } from "./taskQueue";

type NewProject = {
  readonly name: string;
  /** Absent: millimetres. */
  readonly displayUnit?: DisplayUnit;
};

/**
 * No action throws or rejects. The actions that give a promise run one after
 * the other, in the order of the calls.
 */
type PlanActions = {
  readonly listProjects: () => Promise<ListResult>;
  /** Open a new, empty project. It opens also when the save of it fails. */
  readonly createProject: (project: NewProject) => Promise<CreateResult>;
  readonly openProject: (id: ProjectId) => Promise<OpenResult>;
  readonly closeProject: (options?: {
    readonly discardUnsaved?: boolean;
  }) => Promise<CloseResult>;
  /** Delete a project and its history. The user cannot undo this. */
  readonly deleteProject: (id: ProjectId) => Promise<RemoveResult>;
  /** Change the open plan now, and save it in the background. */
  readonly runCommand: (command: PlanCommand) => CommandOutcome;
  /**
   * The project as `runCommand` would make it now, for example during a drag.
   * It changes and saves nothing. `null`: the command would change nothing.
   */
  readonly previewCommand: (command: PlanCommand) => Project | null;
  readonly undo: () => NavigationOutcome;
  readonly redo: () => NavigationOutcome;
  readonly jumpToEvent: (id: EventId) => NavigationOutcome;
  /** Save all changes, also after a failure. `null` without an open project. */
  readonly saveNow: () => Promise<SaveStatus | null>;
  readonly exportSaveFile: () => ExportResult;
  /** Read an import and find what the user can do with it. It saves nothing. */
  readonly prepareImport: (source: ImportSource) => Promise<PrepareResult>;
  /** Save an import. It does not open a new project. */
  readonly importPlan: (
    prepared: PreparedImport,
    target: ImportTarget,
  ) => Promise<ImportOutcome>;
};

export type PlanStore = {
  /** A zustand store that only the actions can change. */
  readonly state: PlanSession["state"];
  readonly actions: PlanActions;
};

const notChanged = (
  failure: PlanFailure,
): Extract<NavigationOutcome, { readonly kind: "unchanged" | "refused" }> => {
  const { reason } = failure;
  return reason === "no-change" ||
    reason === "nothing-to-undo" ||
    reason === "nothing-to-redo"
    ? { kind: "unchanged", reason }
    : { kind: "refused", failure };
};

const historyActions = (
  parts: PlanParts,
): Pick<
  PlanActions,
  "runCommand" | "previewCommand" | "undo" | "redo" | "jumpToEvent"
> => {
  const { session, environment, view } = parts;
  const navigate = (
    move: (plan: Plan) => NavigationResult,
  ): NavigationOutcome => {
    const plan = openPlanOf(parts);
    if (plan === null) return { kind: "no-open-project" };
    const result = move(plan);
    if (!result.ok) return notChanged(result);
    session.change(result.plan, validateProject(result.plan.project));
    return { kind: "changed", effects: result.effects };
  };
  const apply = (plan: Plan, command: PlanCommand) =>
    applyCommand(plan, command, {
      ...view,
      eventId: environment.newEventId(),
      timestamp: environment.now(),
      idSeed: environment.newIdSeed(),
    });
  return {
    previewCommand: (command) => {
      const plan = openPlanOf(parts);
      const result = plan && apply(plan, command);
      return result?.ok ? result.plan.project : null;
    },
    runCommand: (command): CommandOutcome => {
      const plan = openPlanOf(parts);
      if (plan === null) return { kind: "no-open-project" };
      const result = apply(plan, command);
      if (!result.ok) return notChanged(result);
      // A command that succeeds gives a consistent project.
      session.change(result.plan, []);
      return { kind: "changed", event: result.event, effects: result.effects };
    },
    undo: () => navigate((plan) => undo(plan, view)),
    redo: () => navigate((plan) => redo(plan, view)),
    jumpToEvent: (id) => navigate((plan) => jumpToEvent(plan, id, view)),
  };
};

const createNow = async (
  { session, environment }: PlanParts,
  { name, displayUnit }: NewProject,
): Promise<CreateResult> => {
  const project = createEmptyProject(
    environment.newProjectId(),
    name,
    displayUnit,
  );
  if (!ProjectSchema.safeParse(project).success) {
    return { ok: false, reason: "invalid-name" };
  }
  await session.settle();
  if (session.hasUnsavedChanges()) return UNSAVED;
  session.show({
    plan: { project, history: EMPTY_HISTORY },
    issues: [],
    historyStatus: { kind: "complete" },
    stored: null,
  });
  await session.settle();
  const save = session.state.getState().open?.save;
  if (save?.kind === "failed" && save.failure.reason === "id-in-use") {
    session.show(null);
    return { ok: false, reason: "id-in-use" };
  }
  return { ok: true, projectId: project.id };
};

const openNow = async (
  parts: PlanParts,
  id: ProjectId,
): Promise<OpenResult> => {
  const { session, storage } = parts;
  await session.settle();
  if (session.hasUnsavedChanges()) return UNSAVED;
  const before = session.lastSaved();
  const loaded = await storage.load(id);
  if (!loaded.ok) return loaded;
  // A command during the load made `loaded` old, if it is the same project.
  if (session.hasUnsavedChanges() || session.lastSaved() !== before) {
    return openNow(parts, id);
  }
  const { plan, saved, savedAt, issues, historyStatus } = loaded;
  session.show({ plan, issues, historyStatus, stored: { saved, savedAt } });
  return { ok: true, projectId: id, issues, historyStatus };
};

const closeNow = async (
  { session }: PlanParts,
  discardUnsaved: boolean,
): Promise<CloseResult> => {
  if (discardUnsaved) await session.waitForSave();
  else await session.settle();
  if (!discardUnsaved && session.hasUnsavedChanges()) return UNSAVED;
  session.show(null);
  return { ok: true };
};

const deleteNow = async (
  parts: PlanParts,
  id: ProjectId,
): Promise<RemoveResult> => {
  const { session, storage } = parts;
  await session.waitForSave();
  const result = await storage.remove(id);
  if (result.ok && openPlanOf(parts)?.project.id === id) session.show(null);
  return result;
};

const projectActions = (
  parts: PlanParts,
  inOrder: ReturnType<typeof createTaskQueue>,
): Pick<
  PlanActions,
  | "listProjects"
  | "createProject"
  | "openProject"
  | "closeProject"
  | "deleteProject"
  | "saveNow"
> => {
  const { session, storage } = parts;
  return {
    listProjects: () =>
      inOrder(async () => {
        await session.settle();
        return storage.list();
      }),
    createProject: (project) => inOrder(() => createNow(parts, project)),
    openProject: (id) => inOrder(() => openNow(parts, id)),
    closeProject: ({ discardUnsaved = false } = {}) =>
      inOrder(() => closeNow(parts, discardUnsaved)),
    deleteProject: (id) => inOrder(() => deleteNow(parts, id)),
    saveNow: () =>
      inOrder(async () => {
        await session.settle();
        return session.state.getState().open?.save ?? null;
      }),
  };
};

const exportPlan = (plan: Plan | null): ExportResult => {
  if (plan === null) return { ok: false, reason: "no-open-project" };
  const file = serializeSaveFile(plan.project, plan.history);
  return file.ok
    ? file
    : { ok: false, reason: "not-serializable", error: file.error };
};

/**
 * The open plan, its saves, and all that the UI can do with a project. Make
 * one for the app. It has no React; `useStore(store.state, selector)` works.
 */
export const createPlanStore = (options: PlanStoreParts): PlanStore => {
  const { storage, environment } = options;
  const session = createPlanSession(storage, environment.now);
  const parts: PlanParts = { ...options, session };
  const inOrder = createTaskQueue();
  return {
    state: session.state,
    actions: {
      ...historyActions(parts),
      ...projectActions(parts, inOrder),
      exportSaveFile: () => exportPlan(openPlanOf(parts)),
      prepareImport: (source) => inOrder(() => prepareNow(parts, source)),
      importPlan: (prepared, target) =>
        inOrder(() => importNow(parts, prepared, target)),
    },
  };
};
