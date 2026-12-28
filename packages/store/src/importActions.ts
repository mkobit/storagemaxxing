import type { Plan } from "@storagemaxxing/commands/Plan";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import {
  describeImport,
  readImport,
  resolveImport,
  type ImportHistoryStatus,
  type ImportSource,
  type ImportTarget,
  type PreparedImport,
} from "./planImport";
import { openPlanOf, type PlanParts } from "./planParts";
import { UNSAVED, type ImportOutcome, type PrepareResult } from "./PlanState";
import type { SavedPlan, SaveFailure } from "./PlanStorage";

/** Read an import and find what the user can do with it. It saves nothing. */
export const prepareNow = async (
  { session, storage }: PlanParts,
  source: ImportSource,
): Promise<PrepareResult> => {
  const read = readImport(source);
  if (!read.ok) return read;
  await session.settle();
  const listed = await storage.list();
  return listed.ok
    ? { ok: true, prepared: describeImport(read.incoming, listed.projects) }
    : listed;
};

type ImportBase =
  { readonly ok: true; readonly saved: SavedPlan | null } | SaveFailure;

/** What the import replaces. The user saw the save with this revision. */
const importBase = async (
  { storage }: PlanParts,
  { revisions }: PreparedImport,
  target: ImportTarget,
): Promise<ImportBase> => {
  if (target.kind === "create") return { ok: true, saved: null };
  const loaded = await storage.load(target.targetId);
  if (!loaded.ok) return loaded;
  return loaded.saved.revision === revisions.get(target.targetId)
    ? { ok: true, saved: loaded.saved }
    : { ok: false, reason: "conflict" };
};

type SavedImport = {
  readonly plan: Plan;
  readonly historyStatus: ImportHistoryStatus;
  readonly saved: SavedPlan;
  readonly savedAt: string;
};

/**
 * Show the import if it replaced the open project. A command during the import
 * keeps the old plan open, and its save reports a conflict.
 */
const showIfOpen = (
  parts: PlanParts,
  { plan, historyStatus, saved, savedAt }: SavedImport,
): void => {
  const { session } = parts;
  if (
    openPlanOf(parts)?.project.id === plan.project.id &&
    !session.hasUnsavedChanges()
  ) {
    session.show({
      plan,
      issues: validateProject(plan.project),
      historyStatus,
      stored: { saved, savedAt },
    });
  }
};

const saveImport = async (
  parts: PlanParts,
  { plan, historyStatus }: Pick<SavedImport, "plan" | "historyStatus">,
  base: ImportBase,
): Promise<ImportOutcome> => {
  if (!base.ok) return base;
  const savedAt = parts.environment.now();
  const result = await parts.storage.save({ plan, saved: base.saved, savedAt });
  if (!result.ok) return result;
  showIfOpen(parts, { plan, historyStatus, saved: result.saved, savedAt });
  return { ok: true, projectId: plan.project.id, historyStatus };
};

/** Save an import: one new project, or one replaced project. */
export const importNow = async (
  parts: PlanParts,
  prepared: PreparedImport,
  target: ImportTarget,
): Promise<ImportOutcome> => {
  const { session, storage, environment } = parts;
  const openId = openPlanOf(parts)?.project.id;
  await session.settle();
  if (
    target.kind === "update" &&
    target.targetId === openId &&
    session.hasUnsavedChanges()
  ) {
    return UNSAVED;
  }
  const listed = await storage.list();
  if (!listed.ok) return listed;
  const resolved = resolveImport(
    prepared.incoming,
    listed.projects,
    target,
    environment.newProjectId,
  );
  if (!resolved.ok) return { ok: false, reason: resolved.error };
  return saveImport(parts, resolved, await importBase(parts, prepared, target));
};
