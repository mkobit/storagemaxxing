import { describe, expect, test } from "bun:test";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import {
  areaId,
  constraintId,
  groupId,
  partId,
  projectId,
  surfaceId,
  surfaceShapeId,
  systemId,
} from "../src/Ids";
import {
  areaScope,
  AreaScopeSchema,
  compareScopesByPrecedence,
  groupScope,
  GroupScopeSchema,
  projectScope,
  ProjectScopeSchema,
  resolveNearestScoped,
  resolveRulesByKey,
  SCOPE_PRECEDENCE,
  scopeMatchesContext,
  scopeRank,
  surfaceScope,
  SurfaceScopeSchema,
  type Scope,
  type ScopeContext,
  type ScopeKind,
} from "../src/Scope";
import {
  AllowedSystemsRuleSchema,
  ConstraintRuleSchema,
  ConstraintSchema,
  ConstraintStrengthSchema,
  isSystemAllowed,
  KeepAtLeastRuleSchema,
  resolveAllowedSystems,
  resolveEffectiveConstraints,
  resolveKeepAtLeastRules,
  type Constraint,
  type ConstraintRule,
  type ConstraintStrength,
} from "../src/Constraints";
import {
  AreaSchema,
  createEmptyLayout,
  LayoutSchema,
  SurfaceSchema,
  SurfaceShapeSchema,
  type Area,
  type Surface,
  type SurfaceKind,
  type SurfaceShape,
} from "../src/Planning";
import {
  createEmptyProject,
  findSurfaceScopeContext,
  ProjectSchema,
} from "../src/Project";

const proj = projectId("proj-home");
const grp = groupId("grp-chest");
const otherGrp = groupId("grp-kitchen");
const surf = surfaceId("surf-drawer-1");
const otherSurf = surfaceId("surf-drawer-2");
const areaFront = areaId("area-front");
const areaBack = areaId("area-back");

const sysGridfinity = systemId("gridfinity");
const sysOpenGrid = systemId("opengrid");
const sysSchaller = systemId("schaller");
const sysAkro = systemId("akro-mils");

const fullContext: ScopeContext = {
  projectId: proj,
  groupId: grp,
  surfaceId: surf,
  areaId: areaFront,
};

describe("Scope precedence and matching", () => {
  test("precedence order is area > surface > group > project", () => {
    const expected: readonly ScopeKind[] = [
      "area",
      "surface",
      "group",
      "project",
    ];
    expect([...SCOPE_PRECEDENCE]).toEqual([...expected]);
    expect(ProjectScopeSchema.parse(projectScope(proj)).kind).toBe("project");
    expect(GroupScopeSchema.parse(groupScope(grp)).kind).toBe("group");
    expect(SurfaceScopeSchema.parse(surfaceScope(surf)).kind).toBe("surface");
    expect(AreaScopeSchema.parse(areaScope(surf, areaFront)).kind).toBe("area");
    expect(scopeRank(areaScope(surf, areaFront))).toBeLessThan(
      scopeRank(surfaceScope(surf)),
    );
    expect(scopeRank(surfaceScope(surf))).toBeLessThan(
      scopeRank(groupScope(grp)),
    );
    expect(scopeRank(groupScope(grp))).toBeLessThan(
      scopeRank(projectScope(proj)),
    );
  });

  test("compareScopesByPrecedence sorts nearest scope first", () => {
    const scopes: readonly Scope[] = [
      projectScope(proj),
      groupScope(grp),
      areaScope(surf, areaFront),
      surfaceScope(surf),
    ];
    const sorted = scopes.toSorted(compareScopesByPrecedence);
    expect(sorted.map((s) => s.kind)).toEqual([
      "area",
      "surface",
      "group",
      "project",
    ]);
  });

  test("scopeMatchesContext rejects mismatched or missing ancestor fields", () => {
    expect(scopeMatchesContext(projectScope(proj), fullContext)).toBe(true);
    expect(scopeMatchesContext(groupScope(grp), fullContext)).toBe(true);
    expect(scopeMatchesContext(groupScope(otherGrp), fullContext)).toBe(false);
    expect(scopeMatchesContext(surfaceScope(otherSurf), fullContext)).toBe(
      false,
    );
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
      { id: "s", scope: surfaceScope(surf) },
      { id: "a", scope: areaScope(surf, areaFront) },
      { id: "other", scope: areaScope(otherSurf, areaFront) },
    ];
    expect(resolveNearestScoped(items, fullContext)?.id).toBe("a");
    expect(
      resolveNearestScoped(items, {
        projectId: proj,
        groupId: grp,
        surfaceId: surf,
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

  test("resolveRulesByKey picks nearest scope independently per key", () => {
    const items = [
      { key: "k1", value: "project", scope: projectScope(proj) },
      { key: "k2", value: "project", scope: projectScope(proj) },
      { key: "k1", value: "surface", scope: surfaceScope(surf) },
      { key: "k2", value: "group", scope: groupScope(grp) },
      { key: "k1", value: "area", scope: areaScope(surf, areaFront) },
    ];
    const resolved = resolveRulesByKey(items, fullContext, (i) => i.key);
    expect(resolved.get("k1")?.value).toBe("area");
    expect(resolved.get("k2")?.value).toBe("group");
  });
});

describe("Constraints resolution", () => {
  const constraints: readonly Constraint[] = [
    ConstraintSchema.parse({
      id: constraintId("c-proj-sys"),
      scope: projectScope(proj),
      strength: "hard",
      rule: { kind: "allowedSystems", systemIds: [sysGridfinity, sysOpenGrid] },
    }),
    ConstraintSchema.parse({
      id: constraintId("c-grp-sys"),
      scope: groupScope(grp),
      strength: "hard",
      rule: { kind: "allowedSystems", systemIds: [sysGridfinity, sysSchaller] },
    }),
    ConstraintSchema.parse({
      id: constraintId("c-surf-sys"),
      scope: surfaceScope(surf),
      strength: "soft",
      rule: { kind: "allowedSystems", systemIds: [sysSchaller] },
    }),
    ConstraintSchema.parse({
      id: constraintId("c-area-sys"),
      scope: areaScope(surf, areaFront),
      strength: "hard",
      rule: { kind: "allowedSystems", systemIds: [sysAkro] },
    }),
    ConstraintSchema.parse({
      id: constraintId("c-keep-proj"),
      scope: projectScope(proj),
      strength: "soft",
      rule: { kind: "keepAtLeast", partId: partId("bin-1x2"), count: 2 },
    }),
    ConstraintSchema.parse({
      id: constraintId("c-keep-surf"),
      scope: surfaceScope(surf),
      strength: "hard",
      rule: { kind: "keepAtLeast", partId: partId("bin-1x2"), count: 5 },
    }),
  ];

  test("allowedSystems resolves by nearest scope: area > surface > group > project", () => {
    expect(resolveAllowedSystems(constraints, fullContext)).toEqual([sysAkro]);
    expect(
      resolveAllowedSystems(constraints, {
        projectId: proj,
        groupId: grp,
        surfaceId: surf,
      }),
    ).toEqual([sysSchaller]);
    expect(
      resolveAllowedSystems(constraints, { projectId: proj, groupId: grp }),
    ).toEqual([sysGridfinity, sysSchaller]);
    expect(resolveAllowedSystems(constraints, { projectId: proj })).toEqual([
      sysGridfinity,
      sysOpenGrid,
    ]);
  });

  test("isSystemAllowed permits everything when unrestricted", () => {
    expect(isSystemAllowed([], fullContext, sysGridfinity)).toBe(true);
    expect(isSystemAllowed(constraints, fullContext, sysAkro)).toBe(true);
    expect(isSystemAllowed(constraints, fullContext, sysGridfinity)).toBe(
      false,
    );
  });

  test("resolveKeepAtLeastRules uses nearest scope per partId", () => {
    const keepRules = resolveKeepAtLeastRules(constraints, fullContext);
    expect(keepRules).toHaveLength(1);
    expect(keepRules[0]?.id).toBe(constraintId("c-keep-surf"));
    expect(keepRules[0]?.strength).toBe("hard");
  });

  test("resolveEffectiveConstraints filters strictly to matching scopes", () => {
    const atGroup = resolveEffectiveConstraints(constraints, {
      projectId: proj,
      groupId: grp,
    });
    expect(atGroup.map((c) => c.id)).toEqual([
      constraintId("c-proj-sys"),
      constraintId("c-grp-sys"),
      constraintId("c-keep-proj"),
    ]);
  });
});

describe("Project scope context lookup", () => {
  test("findSurfaceScopeContext returns full context or null when missing", () => {
    const strength: ConstraintStrength = ConstraintStrengthSchema.parse("hard");
    const allowedRule: ConstraintRule = AllowedSystemsRuleSchema.parse({
      kind: "allowedSystems",
      systemIds: [sysGridfinity],
    });
    const keepRule = KeepAtLeastRuleSchema.parse({
      kind: "keepAtLeast",
      partId: partId("bin-1x1"),
      count: 1,
    });
    expect(ConstraintRuleSchema.parse(allowedRule).kind).toBe("allowedSystems");
    expect(ConstraintRuleSchema.parse(keepRule).kind).toBe("keepAtLeast");
    expect(strength).toBe("hard");

    const shape: SurfaceShape = SurfaceShapeSchema.parse({
      id: surfaceShapeId("shape-1"),
      name: "Standard drawer",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(600), mmToUm(400)),
      usableHeight: mmToUm(150),
    });
    const area: Area = AreaSchema.parse({
      id: areaFront,
      name: "Front",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(600), mmToUm(200)),
    });
    const kind: SurfaceKind = "drawer";
    const surface: Surface = SurfaceSchema.parse({
      id: surf,
      groupId: grp,
      name: "Drawer 1",
      kind,
      shapeId: shape.id,
      areas: [area],
      obstructions: [],
      layout: LayoutSchema.parse(createEmptyLayout()),
    });
    const project = ProjectSchema.parse({
      ...createEmptyProject(proj, "Home"),
      surfaceShapes: [shape],
      surfaces: [surface],
    });

    expect(findSurfaceScopeContext(project, surf)).toEqual({
      projectId: proj,
      groupId: grp,
      surfaceId: surf,
    });
    expect(findSurfaceScopeContext(project, surf, areaFront)).toEqual(
      fullContext,
    );
    expect(findSurfaceScopeContext(project, otherSurf)).toBeNull();
  });
});
