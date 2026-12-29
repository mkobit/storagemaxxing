import { describe, expect, test } from "bun:test";
import { ruleId, partId, spaceId, zoneId } from "@storagemaxxing/domain/Ids";
import { spaceScope, zoneScope } from "@storagemaxxing/domain/Scope";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  atLeast,
  autoParts,
  B,
  placed,
  partsOf,
  chest,
  CHEST,
  context,
  drawer,
  filled,
  HOME,
  part,
  planOf,
  rule,
  run,
  size,
  spaceOf,
  systems,
} from "./fixtures";

const start = filled();

const refusal = (command: PlanCommand, plan = start) =>
  applyCommand(plan, command, context(70));

const systemsOn = (plan: typeof start, id: string) => [
  ...new Set(
    partsOf(plan, id).map((item) =>
      item.kind === "catalog" ? item.partId.split("-")[0] : "custom",
    ),
  ),
];

describe("rules", () => {
  const added = run(start, {
    kind: "addRule",
    scope: spaceScope(A),
    strength: "hard",
    content: systems("schaller"),
    label: "Small parts",
  });
  const mine = added.plan.project.rules[1];

  test("a new rule refills the spaces of its scope", () => {
    expect(mine).toMatchObject({
      scope: spaceScope(A),
      strength: "hard",
      content: systems("schaller"),
      label: "Small parts",
    });
    expect(systemsOn(added.plan, "a")).toEqual(["schaller"]);
    expect(spaceOf(added.plan, "b")).toEqual(spaceOf(start, "b"));
    expect(added.effects.spaceEffects.map((e) => e.spaceId)).toEqual([A]);
    // The rule of the drawer wins, so the project rule does not apply here.
    expect(added.effects.constraintEffects).toEqual([
      {
        status: "satisfied",
        target: { kind: "rule", ruleId: mine.id },
        placedPartIds: [],
      },
    ]);
  });

  test("a changed scope refills the spaces before and after", () => {
    const { plan, effects } = run(added.plan, {
      kind: "changeRule",
      ruleId: mine.id,
      scope: spaceScope(B),
    });
    expect(plan.project.rules[1]).toEqual({
      ...mine,
      scope: spaceScope(B),
    });
    expect(systemsOn(plan, "a")).toEqual(["gridfinity"]);
    expect(systemsOn(plan, "b")).toEqual(["schaller"]);
    expect(effects.spaceEffects).toHaveLength(2);
  });

  test("a changed label does not refill", () => {
    const { plan, effects } = run(added.plan, {
      kind: "changeRule",
      ruleId: mine.id,
      label: null,
    });
    expect(plan.project.rules[1]).not.toHaveProperty("label");
    expect(effects).toEqual({ spaceEffects: [], constraintEffects: [] });
  });

  test("a removed rule refills its scope", () => {
    const { plan } = run(added.plan, {
      kind: "removeRule",
      ruleId: mine.id,
    });
    expect(plan.project.rules).toEqual(start.project.rules);
    expect(systemsOn(plan, "a")).toEqual(["gridfinity"]);
  });

  test("a part of the user that breaks a rule stays and is reported", () => {
    const from = filled(
      chest([
        drawer("a", [placed("mine", "gridfinity-1x1x1", 0, 0)]),
        drawer("b"),
      ]),
    );
    const { plan, effects } = run(from, {
      kind: "addRule",
      scope: HOME,
      strength: "hard",
      content: systems("schaller"),
    });
    expect(partsOf(plan, "a")[0]).toEqual(partsOf(from, "a")[0]);
    const rule = plan.project.rules[1].id;
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({
        status: "violated",
        reason: "system-not-allowed",
        target: { kind: "rule", ruleId: rule },
      }),
    );
    expect(effects.constraintEffects).not.toContainEqual(
      expect.objectContaining({
        status: "satisfied",
        target: { kind: "rule", ruleId: rule },
      }),
    );
    // Drawer B obeys the rule, but drawer A does not, so it is not "satisfied".
    const other = run(plan, {
      kind: "addPart",
      spaceId: B,
      part: part("schaller-1x1x2"),
      position: at(0, 0),
    });
    expect(other.effects.constraintEffects).toEqual([]);
  });

  test("a count is a total, so a change moves it between the spaces", () => {
    const name = "gridfinity-3x1x2";
    const from = filled(
      chest(
        [drawer("a"), drawer("b")],
        [
          rule("systems", systems("gridfinity")),
          rule("keep", atLeast(2, name)),
        ],
      ),
    );
    const count = (plan: typeof start, id: string) =>
      autoParts(plan, id).filter(
        (item) => item.kind === "catalog" && item.partId === name,
      ).length;
    expect([count(from, "a"), count(from, "b")]).toEqual([2, 0]);
    // Drawer A now has space for only one of the two.
    const { plan, effects } = run(from, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(126, 42),
    });
    expect([count(plan, "a"), count(plan, "b")]).toEqual([1, 1]);
    expect(effects.spaceEffects.map((e) => e.spaceId)).toEqual([A, B]);
    expect(effects.constraintEffects.map((e) => e.status)).toEqual([
      "satisfied",
      "satisfied",
    ]);
  });

  test("a count in each drawer does not affect the other drawers", () => {
    const name = "gridfinity-1x1x1";
    const from = filled(
      chest(
        [drawer("a"), drawer("b")],
        [
          rule("systems", systems("gridfinity")),
          rule("keep", atLeast(2, name, "space")),
        ],
      ),
    );
    const { plan, effects } = run(from, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(42, 42),
    });
    expect(spaceOf(plan, "b")).toEqual(spaceOf(from, "b"));
    expect(effects.constraintEffects).toMatchObject([
      { status: "violated", reason: "count-not-met", spaceId: A },
      { status: "satisfied", target: { ruleId: "systems" } },
    ]);
  });

  test("refuses a count in each drawer for one drawer", () => {
    const scope = { kind: "space", spaceId: A } as const;
    const content = atLeast(1, "gridfinity-1x1x1", "space");
    const refused = { reason: "per-space-not-allowed", scope };
    expect(
      refusal({ kind: "addRule", scope, strength: "hard", content }),
    ).toMatchObject(refused);
    const { plan } = run(start, {
      kind: "addRule",
      scope: HOME,
      strength: "hard",
      content,
    });
    const added = plan.project.rules.at(-1)!;
    expect(
      refusal({ kind: "changeRule", ruleId: added.id, scope }, plan),
    ).toMatchObject(refused);
  });

  test("refuses unknown references", () => {
    const base = {
      kind: "addRule",
      scope: HOME,
      strength: "hard",
      content: systems("schaller"),
    } as const;
    const scope = zoneScope(A, zoneId("gone"));
    expect(refusal({ ...base, scope })).toEqual({
      ok: false,
      reason: "unknown-scope",
      scope,
    });
    expect(refusal({ ...base, content: systems("gone") })).toMatchObject({
      reason: "unknown-system",
      systemId: "gone",
    });
    expect(refusal({ ...base, content: atLeast(1, "gone") })).toMatchObject({
      reason: "unknown-part",
      partId: "gone",
    });
    expect(
      refusal({ kind: "removeRule", ruleId: ruleId("gone") }),
    ).toMatchObject({ reason: "unknown-target", entity: "rule" });
  });
});

describe("settings", () => {
  test("replaces a link and brings the catalog link back", () => {
    const id = partId("gridfinity-1x1x1");
    const link = "https://example.com/bin";
    const { plan, effects } = run(start, {
      kind: "replacePartLink",
      partId: id,
      link,
    });
    expect(plan.project).toEqual({
      ...start.project,
      partLinks: { [id]: link },
    });
    expect(effects).toEqual({ spaceEffects: [], constraintEffects: [] });
    const back = run(plan, { kind: "replacePartLink", partId: id, link: null });
    expect(back.plan.project).toEqual(start.project);
  });

  test("changes only the name of the project", () => {
    const { plan, effects } = run(planOf(chest()), {
      kind: "renameProject",
      name: "Workshop",
    });
    expect(plan.project).toEqual({ ...chest(), name: "Workshop" });
    expect(effects).toEqual({ spaceEffects: [], constraintEffects: [] });
  });

  test("changes only the units", () => {
    const { plan } = run(planOf(chest()), {
      kind: "changeUnits",
      displayUnit: "in",
    });
    expect(plan.project).toEqual({ ...chest(), displayUnit: "in" });
  });
});

describe("refill", () => {
  test("fills the spaces of the scope in one event", () => {
    const { plan, event } = run(planOf(chest()), {
      kind: "refill",
      scope: { kind: "group", groupId: CHEST },
    });
    expect(partsOf(plan, "a").length).toBeGreaterThan(0);
    expect(partsOf(plan, "b").length).toBeGreaterThan(0);
    expect(plan.history).toEqual({ events: [event], cursor: 1 });
    expect(event).toMatchObject({ command: "refill", parentId: null });
  });

  test("is not a change when the layout is already full", () => {
    expect(refusal({ kind: "refill", scope: HOME })).toEqual({
      ok: false,
      reason: "no-change",
    });
  });

  test("refuses an unknown scope", () => {
    const scope = {
      kind: "space",
      spaceId: spaceId("gone"),
    } as const;
    expect(refusal({ kind: "refill", scope })).toEqual({
      ok: false,
      reason: "unknown-scope",
      scope,
    });
  });

  test("uses illustrative parts only when the caller asks", () => {
    const project = chest(undefined, [rule("s", systems("opengrid"))]);
    const command = { kind: "refill", scope: HOME } as const;
    expect(applyCommand(planOf(project), command, context(0)).ok).toBe(false);
    const result = applyCommand(planOf(project), command, {
      ...context(0),
      includeIllustrative: true,
    });
    expect(result.ok && systemsOn(result.plan, "a")).toEqual(["opengrid"]);
  });
});

describe("incorrect input", () => {
  test.each<readonly [string, PlanCommand]>([
    ["size.width", { kind: "resizeSpace", spaceId: A, size: size(0, 10) }],
    [
      "size.depth",
      {
        kind: "resizeSpace",
        spaceId: A,
        size: { ...size(10, 10), depth: micrometres(9_000_000_000_000_000) },
      },
    ],
    ["name", { kind: "renameSpace", spaceId: A, name: "" }],
    [
      "placedPartIds",
      { kind: "keepPartsTogether", placedPartIds: [partsOf(start, "a")[0].id] },
    ],
    [
      "link",
      {
        kind: "replacePartLink",
        partId: partId("x"),
        link: "javascript:alert(1)",
      },
    ],
  ])("names the field %s", (path, command) => {
    const result = refusal(command);
    expect(result).toMatchObject({ ok: false, reason: "invalid-command" });
    expect(
      !result.ok &&
        result.reason === "invalid-command" &&
        result.issues.map((issue) => issue.path),
    ).toContain(path);
  });

  test("does not add to a project that stays inconsistent", () => {
    const broken = planOf({ ...chest(), groups: [] });
    const result = refusal(
      { kind: "renameSpace", spaceId: A, name: "X" },
      broken,
    );
    expect(result).toMatchObject({
      ok: false,
      reason: "inconsistent-project",
      issues: [{ kind: "missing-group" }, { kind: "missing-group" }],
    });
  });
});
