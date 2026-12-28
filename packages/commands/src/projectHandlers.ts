import { hasScopeTarget } from "@storagemaxxing/domain/ProjectValidation";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { failure } from "./PlanFailure";

export const projectHandlers: Pick<
  CommandHandlers,
  "renameProject" | "replacePartLink" | "changeUnits" | "refill"
> = {
  renameProject: (project, { name }) => draftOf({ ...project, name }),

  replacePartLink: (project, { partId, link }) => {
    const { [partId]: _old, ...others } = project.partLinks;
    return draftOf({
      ...project,
      partLinks: link === null ? others : { ...others, [partId]: link },
    });
  },

  changeUnits: (project, { displayUnit }) =>
    draftOf({ ...project, displayUnit }),

  refill: (project, { scope }) =>
    hasScopeTarget(project, scope)
      ? { ok: true, project, refill: scope }
      : failure({ reason: "unknown-scope", scope }),
};
