import type { Event } from "@storagemaxxing/domain/Event";
import { appendEvent } from "@storagemaxxing/domain/History";
import type { Project } from "@storagemaxxing/domain/Project";
import { diffProjects } from "@storagemaxxing/domain/ProjectSlice";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import { isSameData } from "@storagemaxxing/domain/SameData";
import { areaHandlers } from "./areaHandlers";
import { boxHandlers } from "./boxHandlers";
import type {
  CommandByKind,
  CommandHandlers,
  CommandTools,
  Draft,
} from "./CommandHandler";
import { copyLayoutHandler } from "./copyLayoutHandler";
import { gridHandlers } from "./gridHandlers";
import { groupHandlers } from "./groupHandlers";
import { keepTogetherHandlers } from "./keepTogetherHandlers";
import { obstructionHandlers } from "./obstructionHandlers";
import type { CommandContext, CommandResult, Plan } from "./Plan";
import { PlanCommandSchema, type PlanCommand } from "./PlanCommand";
import { planEffects } from "./planEffects";
import { failure } from "./PlanFailure";
import { projectHandlers } from "./projectHandlers";
import { newProjectIds } from "./projectIds";
import { refillDraft } from "./refillDraft";
import { ruleHandlers } from "./ruleHandlers";
import { surfaceHandlers } from "./surfaceHandlers";

const HANDLERS: CommandHandlers = {
  ...surfaceHandlers,
  ...copyLayoutHandler,
  ...areaHandlers,
  ...groupHandlers,
  ...obstructionHandlers,
  ...gridHandlers,
  ...boxHandlers,
  ...keepTogetherHandlers,
  ...ruleHandlers,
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

const isUsedEventId = (
  { history }: Plan,
  { eventId }: CommandContext,
): boolean =>
  history.events.slice(0, history.cursor).some((event) => event.id === eventId);

/**
 * Change a plan. This is the only way to change one: it refills the affected
 * surfaces and records one event. A failure has a reason and changes nothing.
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
    catalog: context.catalog,
    newIds: newProjectIds(plan.project, context.idSeed),
  });
  if (!draft.ok) return draft;
  const project = refillDraft(plan.project, draft, context);
  if (isSameData(plan.project, project)) {
    return failure({ reason: "no-change" });
  }
  const issues = validateProject(project);
  return issues.length > 0
    ? failure({ reason: "inconsistent-project", issues })
    : record(plan, kind, project, context);
};
