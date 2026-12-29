import {
  findPartById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { Rule } from "@storagemaxxing/domain/Rules";
import { ruleId as toRuleId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { hasScopeTarget } from "@storagemaxxing/domain/ProjectValidation";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

const refuseRule = (
  project: Project,
  { scope, content }: Rule,
  { parts, systems }: FillCatalog,
): PlanFailure | null => {
  if (!hasScopeTarget(project, scope)) {
    return failure({ reason: "unknown-scope", scope });
  }
  if (content.kind === "keepAtLeast") {
    const { partId } = content;
    return findPartById(parts, partId) === undefined
      ? failure({ reason: "unknown-part", partId })
      : null;
  }
  const systemId = content.systemIds.find(
    (id) => findSystemById(systems, id) === undefined,
  );
  return systemId === undefined
    ? null
    : failure({ reason: "unknown-system", systemId });
};

/** `undefined` keeps the label, and `null` removes it. */
const withLabel = (
  { label: old, ...rest }: Rule,
  label: string | null | undefined,
): Rule => {
  const next = label === undefined ? old : label;
  return next === undefined || next === null ? rest : { ...rest, label: next };
};

export const ruleHandlers: Pick<
  CommandHandlers,
  "addRule" | "changeRule" | "removeRule"
> = {
  addRule: (project, command, { catalog, newIds }) => {
    const { scope, strength, content, label } = command;
    const added = withLabel(
      { id: toRuleId(newIds(1)[0]), scope, strength, content },
      label,
    );
    return (
      refuseRule(project, added, catalog) ??
      draftOf({ ...project, rules: [...project.rules, added] })
    );
  },

  changeRule: (project, command, { catalog }) => {
    const { ruleId } = command;
    const old = project.rules.find((item) => item.id === ruleId);
    if (old === undefined) return unknownTarget("rule", ruleId);
    const next = withLabel(
      {
        ...old,
        scope: command.scope ?? old.scope,
        strength: command.strength ?? old.strength,
        content: command.content ?? old.content,
      },
      command.label,
    );
    return (
      refuseRule(project, next, catalog) ??
      draftOf({
        ...project,
        rules: project.rules.map((item) => (item.id === ruleId ? next : item)),
      })
    );
  },

  removeRule: (project, { ruleId }) =>
    project.rules.some((item) => item.id === ruleId)
      ? draftOf({
          ...project,
          rules: project.rules.filter((item) => item.id !== ruleId),
        })
      : unknownTarget("rule", ruleId),
};
