import type { Plan, PlanEffects } from "@storagemaxxing/commands/Plan";
import type { PlanFailure } from "@storagemaxxing/commands/PlanFailure";
import type { Event } from "@storagemaxxing/domain/Event";
import type { ProjectId } from "@storagemaxxing/domain/Ids";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import type {
  HistoryStatus,
  SaveFileWriteError,
} from "@storagemaxxing/project-file/SaveFile";
import type { ImportResult } from "@storagemaxxing/project-file/ProjectImport";
import type {
  ImportHistoryStatus,
  ImportReadFailure,
  PreparedImport,
} from "./planImport";
import type { LoadResult, SaveFailure, StorageFailure } from "./PlanStorage";

export type SaveStatus =
  | { readonly kind: "saving" }
  /** The database has the plan that is open. */
  | { readonly kind: "saved"; readonly savedAt: string }
  /** The plan is only in memory. The next change tries to save it again. */
  | { readonly kind: "failed"; readonly failure: SaveFailure };

export type OpenProject = {
  readonly plan: Plan;
  /** When this is not empty, each command fails with `inconsistent-project`. */
  readonly issues: readonly ProjectIssue[];
  /** What happened to the history at the last open or import. */
  readonly historyStatus: ImportHistoryStatus;
  readonly save: SaveStatus;
};

export type PlanState = { readonly open: OpenProject | null };

type NoOpenProject = { readonly kind: "no-open-project" };

type NotChanged =
  /** A normal result, and not an error for the user. */
  | {
      readonly kind: "unchanged";
      readonly reason: "no-change" | "nothing-to-undo" | "nothing-to-redo";
    }
  | { readonly kind: "refused"; readonly failure: PlanFailure }
  | NoOpenProject;

export type CommandOutcome =
  | {
      readonly kind: "changed";
      readonly event: Event;
      readonly effects: PlanEffects;
    }
  | NotChanged;

export type NavigationOutcome =
  { readonly kind: "changed"; readonly effects: PlanEffects } | NotChanged;

/** The open project has changes that are only in memory. It stays open. */
type UnsavedChanges = {
  readonly ok: false;
  readonly reason: "unsaved-changes";
};

export const UNSAVED: UnsavedChanges = { ok: false, reason: "unsaved-changes" };

export type CloseResult = { readonly ok: true } | UnsavedChanges;

export type OpenResult =
  | {
      readonly ok: true;
      readonly projectId: ProjectId;
      readonly issues: readonly ProjectIssue[];
      readonly historyStatus: HistoryStatus;
    }
  | Extract<LoadResult, { readonly ok: false }>
  | UnsavedChanges;

export type CreateResult =
  | { readonly ok: true; readonly projectId: ProjectId }
  | {
      readonly ok: false;
      readonly reason: "invalid-name" | "id-in-use";
    }
  | UnsavedChanges;

export type ExportResult =
  | { readonly ok: true; readonly json: string }
  | { readonly ok: false; readonly reason: "no-open-project" }
  | {
      readonly ok: false;
      readonly reason: "not-serializable";
      readonly error: SaveFileWriteError;
    };

export type PrepareResult =
  | { readonly ok: true; readonly prepared: PreparedImport }
  | ImportReadFailure
  | StorageFailure;

export type ImportOutcome =
  | {
      readonly ok: true;
      readonly projectId: ProjectId;
      readonly historyStatus: ImportHistoryStatus;
    }
  | {
      readonly ok: false;
      readonly reason: Extract<ImportResult, { readonly ok: false }>["error"];
    }
  | SaveFailure
  | UnsavedChanges;
