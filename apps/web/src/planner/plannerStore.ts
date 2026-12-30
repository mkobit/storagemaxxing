import {
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import { readImportDocument } from "@storagemaxxing/project-file/ImportDocument";
import { createIndexedDbPlanStorage } from "@storagemaxxing/store/IndexedDbPlanStorage";
import { browserPlanEnvironment } from "@storagemaxxing/store/planEnvironment";
import { createPlanStore } from "@storagemaxxing/store/PlanStore";
import { createPlanViews } from "@storagemaxxing/store/planViews";
import { EXAMPLE_DRAWERS } from "./exampleDrawers";

export const CATALOG = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
};

export const planStore = createPlanStore({
  storage: createIndexedDbPlanStorage(),
  environment: browserPlanEnvironment(),
  view: { catalog: CATALOG },
});

export const planViews = createPlanViews({ catalog: CATALOG });

const createExample = async (): Promise<void> => {
  const example = readImportDocument(EXAMPLE_DRAWERS);
  const created = await planStore.actions.createProject({
    name: "My drawers",
    displayUnit: "in",
  });
  if (!created.ok || !example.ok) return;
  planStore.actions.runCommand({
    kind: "importDocument",
    contents: example.contents,
  });
};

const openNewestPlan = async (): Promise<void> => {
  const listed = await planStore.actions.listProjects();
  const newest = listed.ok
    ? listed.projects.find((item) => item.status === "readable")
    : undefined;
  const opened =
    newest?.status === "readable" &&
    (await planStore.actions.openProject(newest.project.id)).ok;
  if (!opened) await createExample();
};

/** Starts one time, when the planner loads. After it, a plan is open. */
export const planReady: Promise<void> = openNewestPlan();
