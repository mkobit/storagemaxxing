import type { ProjectId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { projectScope } from "@storagemaxxing/domain/Scope";
import { canonicalJson } from "./Json";

export type ImportMatch = "same-id" | "same-name" | "none";

/** One choice to show to the user for an incoming plan. */
export type ImportOption =
  | { readonly kind: "create" }
  | {
      readonly kind: "update";
      readonly targetId: ProjectId;
      readonly targetName: string;
      readonly match: ImportMatch;
      readonly identical: boolean;
    };

/** The choice of the user. A new project needs an ID from the caller. */
export type ImportChoice =
  | { readonly kind: "create"; readonly newId: ProjectId }
  | { readonly kind: "update"; readonly targetId: ProjectId };

export type ImportResult =
  | {
      readonly ok: true;
      readonly projects: readonly Project[];
      readonly projectId: ProjectId;
    }
  | {
      readonly ok: false;
      readonly error: "id-in-use" | "unknown-target" | "ambiguous-target";
    };

const MATCH_ORDER: readonly ImportMatch[] = ["same-id", "same-name", "none"];

/** Give a project another ID, and move its project-scope rules with it. */
const withProjectId = (project: Project, id: ProjectId): Project => ({
  ...project,
  id,
  constraints: project.constraints.map((constraint) =>
    constraint.scope.kind === "project" &&
    constraint.scope.projectId === project.id
      ? { ...constraint, scope: projectScope(id) }
      : constraint,
  ),
});

const matchOf = (saved: Project, incoming: Project): ImportMatch => {
  if (saved.id === incoming.id) return "same-id";
  return saved.name === incoming.name ? "same-name" : "none";
};

/**
 * A new project first, then one update for each saved project, with the most
 * probable targets first.
 */
export const listImportOptions = (
  saved: readonly Project[],
  incoming: Project,
): readonly ImportOption[] => [
  { kind: "create" },
  ...saved
    .map((project): Extract<ImportOption, { readonly kind: "update" }> => ({
      kind: "update",
      targetId: project.id,
      targetName: project.name,
      match: matchOf(project, incoming),
      identical:
        canonicalJson(project) ===
        canonicalJson(withProjectId(incoming, project.id)),
    }))
    .toSorted(
      (a, b) => MATCH_ORDER.indexOf(a.match) - MATCH_ORDER.indexOf(b.match),
    ),
];

const createProject = (
  saved: readonly Project[],
  incoming: Project,
  newId: ProjectId,
): ImportResult =>
  saved.some((project) => project.id === newId)
    ? { ok: false, error: "id-in-use" }
    : {
        ok: true,
        projects: [...saved, withProjectId(incoming, newId)],
        projectId: newId,
      };

const updateProject = (
  saved: readonly Project[],
  incoming: Project,
  targetId: ProjectId,
): ImportResult => {
  const count = saved.filter((project) => project.id === targetId).length;
  if (count === 0) return { ok: false, error: "unknown-target" };
  if (count > 1) return { ok: false, error: "ambiguous-target" };
  return {
    ok: true,
    projects: saved.map((project) =>
      project.id === targetId ? withProjectId(incoming, targetId) : project,
    ),
    projectId: targetId,
  };
};

/** Return a new collection. Other projects stay as they are. */
export const applyImport = (
  saved: readonly Project[],
  incoming: Project,
  choice: ImportChoice,
): ImportResult =>
  choice.kind === "create"
    ? createProject(saved, incoming, choice.newId)
    : updateProject(saved, incoming, choice.targetId);
