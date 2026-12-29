import { describe, expect, test } from "bun:test";
import { calculateBom } from "@storagemaxxing/bom/Bom";
import { summarizeBomCost } from "@storagemaxxing/bom/bomCost";
import { formatBomCsv } from "@storagemaxxing/bom/bomCsv";
import { listBomExportRows } from "@storagemaxxing/bom/bomExport";
import {
  groupScope,
  projectScope,
  spaceScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import { groupId, partId, spaceId, systemId } from "@storagemaxxing/domain/Ids";
import { compareSystems } from "@storagemaxxing/fill/Compare";
import { layoutEffects, spaceGaps } from "@storagemaxxing/fill/Fill";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createPlanViews, type ViewScope } from "../src/planViews";
import type { PlanStore } from "../src/PlanStore";
import {
  addDrawer,
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "./plan-fixtures";

const projectOf = (tab: PlanStore) => {
  const plan = openPlan(tab);
  if (plan === null) throw new Error("no plan");
  return plan.project;
};

/** Three drawers. The first two are a group, and the first has a conflict. */
const chest = async () => {
  const tab = openTab(newBrowser());
  await createNamed(tab, "Chest");
  const ids = ["A", "B", "C"].map((name) => {
    tab.actions.runCommand(addDrawer(name));
    return projectOf(tab).spaces.at(-1)!.id;
  });
  tab.actions.runCommand({ kind: "addGroup", name: "Pair" });
  const pair = projectOf(tab).groups[0].id;
  ids.slice(0, 2).forEach((id) =>
    tab.actions.runCommand({
      kind: "setSpaceGroup",
      spaceId: id,
      groupId: pair,
    }),
  );
  [0, 5].forEach((x) =>
    tab.actions.runCommand({
      kind: "addPart",
      spaceId: ids[0],
      part: {
        kind: "custom",
        width: mmToUm(40),
        depth: mmToUm(40),
        height: mmToUm(30),
      },
      position: { x: mmToUm(x), y: mmToUm(0) },
    }),
  );
  return { tab, project: projectOf(tab), ids, pair };
};

const { tab, project, ids, pair } = await chest();

const scopes: readonly (readonly [
  string,
  ViewScope,
  readonly (typeof ids)[number][],
])[] = [
  ["space", { kind: "space", spaceId: ids[0] }, [ids[0]]],
  ["group", { kind: "group", groupId: pair }, ids.slice(0, 2)],
  ["project", { kind: "project", projectId: project.id }, ids],
];

describe.each(scopes)("the views of a %s", (_name, scope, spaces) => {
  const views = createPlanViews({ catalog: CATALOG });

  test("equal the pure functions", () => {
    const bom = calculateBom(project, CATALOG, scope);
    expect(bom.items).not.toEqual([]);
    expect(views.bom(project, scope)).toEqual(bom);
    expect(views.bomCost(project, scope)).toEqual(summarizeBomCost(bom));
    expect(views.bomCsv(project, scope)).toBe(
      formatBomCsv(listBomExportRows(bom)),
    );

    const gaps = spaces.map((id) => ({
      spaceId: id,
      gaps: spaceGaps(project, id, CATALOG, {}),
    }));
    expect(gaps[0].gaps).not.toEqual([]);
    expect(views.gaps(project, scope)).toEqual(gaps);

    const conflicts = layoutEffects(project, spaces, CATALOG);
    expect(conflicts).toMatchObject([{ reason: "overlap" }]);
    expect(views.conflicts(project, scope)).toEqual(conflicts);

    expect(views.quantities(project, scope)).toEqual([]);

    const comparison = compareSystems(project, scope, CATALOG, {
      idSeed: "compare",
    });
    expect(comparison).toHaveLength(CATALOG.systems.length);
    expect(views.comparison(project, scope)).toEqual(comparison);
    const systemIds = [systemId("schaller")];
    expect(views.comparison(project, scope, systemIds)).toEqual(
      compareSystems(project, scope, CATALOG, {
        idSeed: "compare",
        systemIds,
      }),
    );
  });
});

describe("illustrative parts", () => {
  test("are in the gaps and the comparison only when they are included", () => {
    const scope = projectScope(project.id) as ViewScope;
    const included = createPlanViews({
      catalog: CATALOG,
      includeIllustrative: true,
    });
    const plain = createPlanViews({ catalog: CATALOG });
    expect(included.comparison(project, scope)).toEqual(
      compareSystems(project, scope, CATALOG, {
        idSeed: "compare",
        includeIllustrative: true,
      }),
    );
    expect(included.comparison(project, scope)).not.toEqual(
      plain.comparison(project, scope),
    );
    expect(included.gaps(project, scope)).toEqual(
      ids.map((id) => ({
        spaceId: id,
        gaps: spaceGaps(project, id, CATALOG, { includeIllustrative: true }),
      })),
    );
  });
});

describe("a repeated view", () => {
  const views = createPlanViews({ catalog: CATALOG });
  const at = (id: (typeof ids)[number]): ViewScope => ({
    kind: "space",
    spaceId: id,
  });

  test("is the same object for the same project and an equal scope", () => {
    const names = [
      "bom",
      "bomCost",
      "gaps",
      "conflicts",
      "comparison",
    ] as const;
    names.forEach((name) => {
      const first = views[name](project, at(ids[0]));
      expect(views[name](project, at(ids[1]))).not.toBe(first);
      expect(views[name](project, at(ids[0]))).toBe(first);
    });
  });

  test("is correct after a change, an undo, and many projects", () => {
    const before = views.bom(project, at(ids[0]));
    tab.actions.runCommand({
      kind: "replacePartLink",
      partId: partId("a"),
      link: "https://example.com/a",
    });
    tab.actions.runCommand({ kind: "removeSpace", spaceId: ids[0] });
    expect(views.bom(projectOf(tab), at(ids[0])).items).toEqual([]);
    tab.actions.undo();
    expect(views.bom(projectOf(tab), at(ids[0]))).toEqual(before);
    Array.from({ length: 5 }, (_, i) => ({ ...project, name: `${i}` })).forEach(
      (other) => views.bom(other, at(ids[0])),
    );
    expect(views.bom(project, at(ids[0]))).toEqual(before);
  });

  test("does not mix scopes that have the same ID", () => {
    const same = "x";
    const list: readonly Scope[] = [
      spaceScope(spaceId(same)),
      groupScope(groupId(same)),
    ];
    const boms = list.map((scope) => views.bom(project, scope as ViewScope));
    expect(boms.map((bom) => bom.scope.kind)).toEqual(["space", "group"]);
  });
});
