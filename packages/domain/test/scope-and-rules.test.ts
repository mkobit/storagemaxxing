import { describe, expect, test } from "bun:test";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import {
  areaId,
  ruleId,
  groupId,
  partId,
  projectId,
  spaceId,
  spaceTypeId,
  systemId,
} from "../src/Ids";
import {
  areaScope,
  AreaScopeSchema,
  groupScope,
  GroupScopeSchema,
  projectScope,
  ProjectScopeSchema,
  resolveNearestScoped,
  SCOPE_PRECEDENCE,
  scopeMatchesContext,
  scopeRank,
  spaceScope,
  SpaceScopeSchema,
  type ScopeContext,
  type ScopeKind,
} from "../src/Scope";
import {
  AllowedSystemsContentSchema,
  RuleContentSchema,
  RuleSchema,
  RuleStrengthSchema,
  isSystemAllowed,
  KeepAtLeastContentSchema,
  resolveAllowedSystems,
  resolveEffectiveRules,
  type Rule,
  type RuleContent,
  type RuleStrength,
} from "../src/Rules";
import {
  AreaSchema,
  createEmptyLayout,
  LayoutSchema,
  SpaceSchema,
  SpaceTypeSchema,
  type Area,
  type Space,
  type SpaceKind,
  type SpaceType,
} from "../src/Planning";
import {
  createEmptyProject,
  findSpaceScopeContext,
  ProjectSchema,
} from "../src/Project";

const proj = projectId("proj-home");
const grp = groupId("grp-chest");
const otherGrp = groupId("grp-kitchen");
const surf = spaceId("surf-drawer-1");
const otherSurf = spaceId("surf-drawer-2");
const areaFront = areaId("area-front");
const areaBack = areaId("area-back");

const sysGridfinity = systemId("gridfinity");
const sysOpenGrid = systemId("opengrid");
const sysSchaller = systemId("schaller");
const sysAkro = systemId("akro-mils");

const fullContext: ScopeContext = {
  projectId: proj,
  groupId: grp,
  spaceId: surf,
  areaId: areaFront,
};

describe("Scope precedence and matching", () => {
  test("precedence order is area > space > group > project", () => {
    const expected: readonly ScopeKind[] = [
      "area",
      "space",
      "group",
      "project",
    ];
    expect([...SCOPE_PRECEDENCE]).toEqual([...expected]);
    expect(ProjectScopeSchema.parse(projectScope(proj)).kind).toBe("project");
    expect(GroupScopeSchema.parse(groupScope(grp)).kind).toBe("group");
    expect(SpaceScopeSchema.parse(spaceScope(surf)).kind).toBe("space");
    expect(AreaScopeSchema.parse(areaScope(surf, areaFront)).kind).toBe("area");
    expect(scopeRank(areaScope(surf, areaFront))).toBeLessThan(
      scopeRank(spaceScope(surf)),
    );
    expect(scopeRank(spaceScope(surf))).toBeLessThan(
      scopeRank(groupScope(grp)),
    );
    expect(scopeRank(groupScope(grp))).toBeLessThan(
      scopeRank(projectScope(proj)),
    );
  });

  test("scopeMatchesContext rejects mismatched or missing ancestor fields", () => {
    expect(scopeMatchesContext(projectScope(proj), fullContext)).toBe(true);
    expect(scopeMatchesContext(groupScope(grp), fullContext)).toBe(true);
    expect(scopeMatchesContext(groupScope(otherGrp), fullContext)).toBe(false);
    expect(scopeMatchesContext(spaceScope(otherSurf), fullContext)).toBe(false);
    expect(scopeMatchesContext(areaScope(surf, areaBack), fullContext)).toBe(
      false,
    );
    expect(
      scopeMatchesContext(areaScope(surf, areaFront), { projectId: proj }),
    ).toBe(false);
  });

  test("resolveNearestScoped returns highest-precedence match or null", () => {
    const items = [
      { id: "p", scope: projectScope(proj) },
      { id: "g", scope: groupScope(grp) },
      { id: "s", scope: spaceScope(surf) },
      { id: "a", scope: areaScope(surf, areaFront) },
      { id: "other", scope: areaScope(otherSurf, areaFront) },
    ];
    expect(resolveNearestScoped(items, fullContext)?.id).toBe("a");
    expect(
      resolveNearestScoped(items, {
        projectId: proj,
        groupId: grp,
        spaceId: surf,
      })?.id,
    ).toBe("s");
    expect(
      resolveNearestScoped(items, { projectId: proj, groupId: grp })?.id,
    ).toBe("g");
    expect(resolveNearestScoped(items, { projectId: proj })?.id).toBe("p");
    expect(
      resolveNearestScoped(items, { projectId: projectId("unknown") }),
    ).toBeNull();
  });
});

describe("Rules resolution", () => {
  const rules: readonly Rule[] = [
    RuleSchema.parse({
      id: ruleId("c-proj-sys"),
      scope: projectScope(proj),
      strength: "hard",
      content: {
        kind: "allowedSystems",
        systemIds: [sysGridfinity, sysOpenGrid],
      },
    }),
    RuleSchema.parse({
      id: ruleId("c-grp-sys"),
      scope: groupScope(grp),
      strength: "hard",
      content: {
        kind: "allowedSystems",
        systemIds: [sysGridfinity, sysSchaller],
      },
    }),
    RuleSchema.parse({
      id: ruleId("c-surf-sys"),
      scope: spaceScope(surf),
      strength: "soft",
      content: { kind: "allowedSystems", systemIds: [sysSchaller] },
    }),
    RuleSchema.parse({
      id: ruleId("c-area-sys"),
      scope: areaScope(surf, areaFront),
      strength: "hard",
      content: { kind: "allowedSystems", systemIds: [sysAkro] },
    }),
    RuleSchema.parse({
      id: ruleId("c-keep-proj"),
      scope: projectScope(proj),
      strength: "soft",
      content: { kind: "keepAtLeast", partId: partId("bin-1x2"), count: 2 },
    }),
    RuleSchema.parse({
      id: ruleId("c-keep-surf"),
      scope: spaceScope(surf),
      strength: "hard",
      content: { kind: "keepAtLeast", partId: partId("bin-1x2"), count: 5 },
    }),
  ];

  test("hard allowedSystems resolves by nearest scope: area > space > group > project", () => {
    expect(resolveAllowedSystems(rules, fullContext)).toEqual([sysAkro]);
    expect(
      resolveAllowedSystems(rules, {
        projectId: proj,
        groupId: grp,
        spaceId: surf,
      }),
    ).toEqual([sysGridfinity, sysSchaller]);
    expect(
      resolveAllowedSystems(rules, { projectId: proj, groupId: grp }),
    ).toEqual([sysGridfinity, sysSchaller]);
    expect(resolveAllowedSystems(rules, { projectId: proj })).toEqual([
      sysGridfinity,
      sysOpenGrid,
    ]);
  });

  test("isSystemAllowed permits everything when unrestricted", () => {
    expect(isSystemAllowed([], fullContext, sysGridfinity)).toBe(true);
    expect(isSystemAllowed(rules, fullContext, sysAkro)).toBe(true);
    expect(isSystemAllowed(rules, fullContext, sysGridfinity)).toBe(false);
  });

  test("resolveEffectiveRules filters strictly to matching scopes", () => {
    const atGroup = resolveEffectiveRules(rules, {
      projectId: proj,
      groupId: grp,
    });
    expect(atGroup.map((c) => c.id)).toEqual([
      ruleId("c-proj-sys"),
      ruleId("c-grp-sys"),
      ruleId("c-keep-proj"),
    ]);
  });
});

describe("Project scope context lookup", () => {
  test("findSpaceScopeContext returns full context or null when missing", () => {
    const strength: RuleStrength = RuleStrengthSchema.parse("hard");
    const allowedRule: RuleContent = AllowedSystemsContentSchema.parse({
      kind: "allowedSystems",
      systemIds: [sysGridfinity],
    });
    const keepRule = KeepAtLeastContentSchema.parse({
      kind: "keepAtLeast",
      partId: partId("bin-1x1"),
      count: 1,
    });
    expect(RuleContentSchema.parse(allowedRule).kind).toBe("allowedSystems");
    expect(RuleContentSchema.parse(keepRule).kind).toBe("keepAtLeast");
    expect(strength).toBe("hard");

    const spaceType: SpaceType = SpaceTypeSchema.parse({
      id: spaceTypeId("spaceType-1"),
      name: "Standard drawer",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(600), mmToUm(400)),
      usableHeight: mmToUm(150),
    });
    const area: Area = AreaSchema.parse({
      id: areaFront,
      name: "Front",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(600), mmToUm(200)),
    });
    const kind: SpaceKind = "drawer";
    const space: Space = SpaceSchema.parse({
      id: surf,
      groupId: grp,
      name: "Drawer 1",
      kind,
      spaceTypeId: spaceType.id,
      areas: [area],
      obstructions: [],
      layout: LayoutSchema.parse(createEmptyLayout()),
    });
    const project = ProjectSchema.parse({
      ...createEmptyProject(proj, "Home"),
      spaceTypes: [spaceType],
      spaces: [space],
    });

    expect(findSpaceScopeContext(project, surf)).toEqual({
      projectId: proj,
      groupId: grp,
      spaceId: surf,
    });
    expect(findSpaceScopeContext(project, surf, areaFront)).toEqual(
      fullContext,
    );
    expect(findSpaceScopeContext(project, otherSurf)).toBeNull();
  });
});
