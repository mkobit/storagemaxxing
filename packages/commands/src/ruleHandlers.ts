import {
  findPartById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { Constraint } from "@storagemaxxing/domain/Constraints";
import { constraintId as toConstraintId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { hasScopeTarget } from "@storagemaxxing/domain/ProjectValidation";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

const refuseRule = (
  project: Project,
  { scope, rule }: Constraint,
  { parts, systems }: FillCatalog,
): PlanFailure | null => {
  if (!hasScopeTarget(project, scope)) {
    return failure({ reason: "unknown-scope", scope });
  }
  if (rule.kind === "keepAtLeast") {
    const { partId } = rule;
    return findPartById(parts, partId) === undefined
      ? failure({ reason: "unknown-part", partId })
      : null;
  }
  const systemId = rule.systemIds.find(
    (id) => findSystemById(systems, id) === undefined,
  );
  return systemId === undefined
    ? null
    : failure({ reason: "unknown-system", systemId });
};

/** `undefined` keeps the label, and `null` removes it. */
const withLabel = (
  { label: old, ...rest }: Constraint,
  label: string | null | undefined,
): Constraint => {
  const next = label === undefined ? old : label;
  return next === undefined || next === null ? rest : { ...rest, label: next };
};

export const ruleHandlers: Pick<
  CommandHandlers,
  "addRule" | "changeRule" | "removeRule"
> = {
  addRule: (project, command, { catalog, newIds }) => {
    const { scope, strength, rule, label } = command;
    const added = withLabel(
      { id: toConstraintId(newIds(1)[0]), scope, strength, rule },
      label,
    );
    return (
      refuseRule(project, added, catalog) ??
      draftOf({ ...project, constraints: [...project.constraints, added] })
    );
  },

  changeRule: (project, command, { catalog }) => {
    const { constraintId } = command;
    const old = project.constraints.find((item) => item.id === constraintId);
    if (old === undefined) return unknownTarget("rule", constraintId);
    const next = withLabel(
      {
        ...old,
        scope: command.scope ?? old.scope,
        strength: command.strength ?? old.strength,
        rule: command.rule ?? old.rule,
      },
      command.label,
    );
    return (
      refuseRule(project, next, catalog) ??
      draftOf({
        ...project,
        constraints: project.constraints.map((item) =>
          item.id === constraintId ? next : item,
        ),
      })
    );
  },

  removeRule: (project, { constraintId }) =>
    project.constraints.some((item) => item.id === constraintId)
      ? draftOf({
          ...project,
          constraints: project.constraints.filter(
            (item) => item.id !== constraintId,
          ),
        })
      : unknownTarget("rule", constraintId),
};
