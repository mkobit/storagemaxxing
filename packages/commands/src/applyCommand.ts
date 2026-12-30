import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { Event } from "@storagemaxxing/domain/Event";
import { appendEvent } from "@storagemaxxing/domain/History";
import type { Project } from "@storagemaxxing/domain/Project";
import { diffProjects } from "@storagemaxxing/domain/ProjectSlice";
import {
  validateProject,
  type ProjectIssue,
} from "@storagemaxxing/domain/ProjectValidation";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { partHandlers } from "./partHandlers";
import type {
  CommandByKind,
  CommandHandlers,
  CommandTools,
  Draft,
} from "./CommandHandler";
import { copyLayoutHandler } from "./copyLayoutHandler";
import { gridHandlers } from "./gridHandlers";
import { groupHandlers } from "./groupHandlers";
import { importDocumentHandler } from "./importDocumentHandler";
import { importHandlers } from "./importHandlers";
import { inventoryHandlers } from "./inventoryHandlers";
import { refuseAboveInventory } from "./inventoryLimit";
import { keepTogetherHandlers } from "./keepTogetherHandlers";
import type { CommandContext, CommandResult, Plan } from "./Plan";
import { PlanCommandSchema, type PlanCommand } from "./PlanCommand";
import { planEffects } from "./planEffects";
import { failure, type PlanFailure } from "./PlanFailure";
import { projectHandlers } from "./projectHandlers";
import { newProjectIds } from "./projectIds";
import { refillDraft, withHeld } from "./refillDraft";
import { ruleHandlers } from "./ruleHandlers";
import { spaceHandlers } from "./spaceHandlers";
import { zoneEdgeHandlers } from "./zoneEdgeHandlers";
import { zoneHandlers } from "./zoneHandlers";

const HANDLERS: CommandHandlers = {
  ...spaceHandlers,
  ...copyLayoutHandler,
  ...zoneHandlers,
  ...zoneEdgeHandlers,
  ...groupHandlers,
  ...gridHandlers,
  ...partHandlers,
  ...keepTogetherHandlers,
  ...ruleHandlers,
  ...inventoryHandlers,
  ...importHandlers,
  ...importDocumentHandler,
  ...projectHandlers,
};

const draftFor = <K extends keyof CommandByKind>(
  kind: K,
  project: Project,
  command: CommandByKind[K],
  tools: CommandTools,
): Draft => HANDLERS[kind](project, command, tools);

const record = (
  plan: Plan,
  kind: PlanCommand["kind"],
  project: Project,
  context: CommandContext,
): CommandResult => {
  const { history } = plan;
  const effects = planEffects(plan.project, project, context);
  const event: Event = {
    id: context.eventId,
    parentId: history.events[history.cursor - 1]?.id ?? null,
    command: kind,
    timestamp: context.timestamp,
    delta: diffProjects(plan.project, project),
    ...effects,
  };
  return {
    ok: true,
    plan: { project, history: appendEvent(history, event) },
    event,
    effects,
  };
};

const refuseIssues = (issues: readonly ProjectIssue[]): PlanFailure | null => {
  const conflicts = issues.flatMap((issue) =>
    issue.kind === "zones-conflict"
      ? [{ spaceId: issue.spaceId, zoneIds: issue.zoneIds }]
      : [],
  );
  if (conflicts.length > 0) {
    return failure({ reason: "zones-conflict", conflicts });
  }
  return issues.length > 0
    ? failure({ reason: "inconsistent-project", issues })
    : null;
};

const isUsedEventId = (
  { history }: Plan,
  { eventId }: CommandContext,
): boolean =>
  history.events.slice(0, history.cursor).some((event) => event.id === eventId);

/**
 * Change a plan. This is the only way to change one: it refills the affected
 * spaces and records one event. A failure has a reason and changes nothing.
 */
export const applyCommand = (
  plan: Plan,
  command: PlanCommand,
  context: CommandContext,
): CommandResult => {
  const parsed = PlanCommandSchema.safeParse(command);
  if (!parsed.success) {
    return failure({
      reason: "invalid-command",
      issues: parsed.error.issues.map(({ path, message }) => ({
        path: path.join("."),
        message,
      })),
    });
  }
  if (isUsedEventId(plan, context)) {
    return failure({ reason: "duplicate-event-id" });
  }
  const { kind } = parsed.data;
  const draft = draftFor(kind, plan.project, parsed.data, {
    catalog: projectCatalog(plan.project, context.catalog),
    newIds: newProjectIds(plan.project, context.idSeed),
  });
  if (!draft.ok) return draft;
  const refusal = refuseAboveInventory(
    withHeld({ project: plan.project, hold: draft.hold }),
    withHeld(draft),
    { systems: context.catalog.systems, refills: draft.refill !== "none" },
  );
  if (refusal !== null) return refusal;
  const project = refillDraft(plan.project, draft, context);
  if (isSameData(plan.project, project)) {
    return failure({ reason: "no-change" });
  }
  return (
    refuseIssues(validateProject(project)) ??
    record(plan, kind, project, context)
  );
};
