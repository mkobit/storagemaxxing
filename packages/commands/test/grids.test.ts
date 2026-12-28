import { describe, expect, test } from "bun:test";
import { gridInstallationId, partId } from "@storagemaxxing/domain/Ids";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  chest,
  context,
  drawer,
  filled,
  HOME,
  rule,
  run,
  surfaceOf,
  systems,
  VIEW,
} from "./fixtures";

const gridOf = (plan: Plan) => surfaceOf(plan, "a").layout.gridInstallations[0];

const start = filled();
const installationId = gridOf(start).id;

const SPLIT = {
  kind: "uniformGrid",
  maxTileCellsX: 2,
  maxTileCellsY: 1,
} as const;

const split: PlanCommand = {
  kind: "setGridSplit",
  surfaceId: A,
  installationId,
  split: SPLIT,
};

const setTile = (id: string): PlanCommand => ({
  kind: "setGridTile",
  surfaceId: A,
  installationId,
  tilePartId: partId(id),
});

const illustrative = {
  ...context(1),
  includeIllustrative: true,
};

describe("the tile and the split of a grid", () => {
  test("a split changes only the grid, and survives a refill and an undo", () => {
    const { plan, event } = run(start, split);
    expect(gridOf(plan)).toEqual({ ...gridOf(start), splitStrategy: SPLIT });
    expect(surfaceOf(plan, "a").layout.placements).toEqual(
      surfaceOf(start, "a").layout.placements,
    );
    expect(event.command).toBe("setGridSplit");
    expect(
      applyCommand(plan, { kind: "refill", scope: HOME }, context(8)),
    ).toEqual({ ok: false, reason: "no-change" });
    const back = undo(plan, VIEW);
    expect(back.ok && back.plan.project).toEqual(start.project);
  });

  test("the user selects one of two boards", () => {
    const opengrid = applyCommand(
      {
        ...start,
        project: chest([drawer("a")], [rule("systems", systems("opengrid"))]),
      },
      { kind: "refill", scope: HOME },
      illustrative,
    );
    if (!opengrid.ok) throw new Error(opengrid.reason);
    const done = applyCommand(
      opengrid.plan,
      {
        kind: "setGridTile",
        surfaceId: A,
        installationId: gridOf(opengrid.plan).id,
        tilePartId: partId("opengrid-board-lite"),
      },
      { ...illustrative, ...context(2) },
    );
    expect(done.ok && gridOf(done.plan).tilePartId).toBe(
      partId("opengrid-board-lite"),
    );
  });

  test.each([
    [setTile("nope"), { reason: "unknown-part", partId: "nope" }],
    [
      setTile("opengrid-board-lite"),
      { reason: "tile-of-other-grid", partId: "opengrid-board-lite" },
    ],
    [setTile("gridfinity-baseplate-thin"), { reason: "no-change" }],
    [
      { ...split, installationId: gridInstallationId("gone") } as PlanCommand,
      { reason: "unknown-target", entity: "gridInstallation", id: "gone" },
    ],
  ])("refuses %j", (command, expected) => {
    const result: unknown = applyCommand(start, command, context(1));
    expect(result).toEqual({ ok: false, ...expected });
  });
});
