import {
  findPartById,
  findSystemById,
} from "@storagemaxxing/catalog/catalogLookup";
import type { Project } from "@storagemaxxing/domain/Project";
import { hasScopeTarget } from "@storagemaxxing/domain/ProjectValidation";
import {
  canBeSoft,
  canCountHere,
  type Rule,
} from "@storagemaxxing/domain/Rules";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { failure, type PlanFailure } from "./PlanFailure";

const refuseContent = (
  { content }: Rule,
  { parts, systems }: FillCatalog,
): PlanFailure | null => {
  switch (content.kind) {
    case "keepAtLeast": {
      const { partId } = content;
      return findPartById(parts, partId) === undefined
        ? failure({ reason: "unknown-part", partId })
        : null;
    }
    case "allowedSystems": {
      const systemId = content.systemIds.find(
        (id) => findSystemById(systems, id) === undefined,
      );
      return systemId === undefined
        ? null
        : failure({ reason: "unknown-system", systemId });
    }
    case "maxHeight":
    case "leaveOpen":
      return null;
  }
};

/** The reason why the project cannot have this rule, or `null`. */
export const refuseRule = (
  project: Project,
  rule: Rule,
  catalog: FillCatalog,
): PlanFailure | null => {
  const { scope, strength, content } = rule;
  if (!hasScopeTarget(project, scope)) {
    return failure({ reason: "unknown-scope", scope });
  }
  if (!canCountHere(rule)) {
    return failure({ reason: "per-space-not-allowed", scope });
  }
  return strength === "soft" && !canBeSoft(content)
    ? failure({ reason: "always-hard", ruleKind: content.kind })
    : refuseContent(rule, catalog);
};
