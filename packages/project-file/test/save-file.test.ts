import { describe, expect, test } from "bun:test";
import { groupId, partId } from "@storagemaxxing/domain/Ids";
import { diffProjects } from "@storagemaxxing/domain/ProjectSlice";
import {
  parseSaveFile,
  serializeSaveFile,
  type HistoryDropReason,
  type HistoryStatus,
  type SaveFileWriteError,
} from "../src/SaveFile";
import type { PlanHistory } from "@storagemaxxing/domain/History";
import { chestProject, renameEvent, renameEvents } from "./fixtures";

const plan = chestProject();

const save = (eventCount: number, cursor: number): string => {
  const result = serializeSaveFile(plan, {
    events: renameEvents(eventCount),
    cursor,
  });
  if (!result.ok) throw new Error(result.error);
  return result.json;
};

const documentWith = (changes: Readonly<Record<string, unknown>>): string =>
  JSON.stringify({ ...JSON.parse(save(3, 2)), ...changes });

describe("save and load", () => {
  test("writes schemaVersion, plan, events, and cursor", () => {
    expect(JSON.parse(save(3, 2))).toEqual({
      schemaVersion: 1,
      plan,
      events: renameEvents(3),
      cursor: 2,
    });
  });

  test("loads the plan and the history", () => {
    expect(parseSaveFile(save(3, 2))).toEqual({
      ok: true,
      plan,
      history: { events: renameEvents(3), cursor: 2 },
      historyStatus: { kind: "complete" },
      issues: [],
    });
  });

  test("keeps a surface that has no group", () => {
    const ungrouped = {
      ...chestProject(),
      surfaces: chestProject().surfaces.map(
        ({ groupId: group, ...surface }, index) =>
          index === 0 ? surface : { ...surface, groupId: group },
      ),
    };
    const saved = serializeSaveFile(ungrouped, { events: [], cursor: 0 });
    const loaded = saved.ok && parseSaveFile(saved.json);
    expect(loaded).toMatchObject({ ok: true, plan: ungrouped, issues: [] });
    expect(loaded && loaded.ok && loaded.plan.surfaces[0]).not.toHaveProperty(
      "groupId",
    );
  });

  test("reads the plan as saved and does not replay events", () => {
    // The events rename the project, but the plan keeps its saved name.
    const loaded = parseSaveFile(save(3, 3));
    expect(loaded.ok && loaded.plan.name).toBe("Home");
  });

  test("caps the saved history at 200 events and moves the cursor", () => {
    const saved = JSON.parse(save(203, 203));
    expect(saved.events).toHaveLength(200);
    expect(saved.events[0].id).toBe("event-3");
    expect(saved.cursor).toBe(200);
  });

  test("trims an over-long file on load and says so", () => {
    const loaded = parseSaveFile(
      documentWith({ events: renameEvents(201), cursor: 201 }),
    );
    expect(loaded.ok && loaded.history.events).toHaveLength(200);
    expect(loaded.ok && loaded.historyStatus).toEqual({
      kind: "trimmed",
      droppedCount: 1,
    });
  });
});

describe("unusable history", () => {
  const cases: readonly (readonly [string, object, HistoryDropReason])[] = [
    [
      "an unknown event shape",
      { events: [{ type: "from-the-future" }], cursor: 1 },
      "unreadable-events",
    ],
    [
      "an unknown key inside a delta",
      {
        events: [
          {
            ...renameEvent(0),
            delta: { before: { bins: [] }, after: { bins: [] } },
          },
        ],
        cursor: 1,
      },
      "unreadable-events",
    ],
    ["events that are not a list", { events: "none" }, "unreadable-events"],
    ["no events", { events: undefined }, "unreadable-events"],
    ["a cursor past the end", { cursor: 4 }, "invalid-cursor"],
    ["a negative cursor", { cursor: -1 }, "invalid-cursor"],
    ["no cursor", { cursor: undefined }, "invalid-cursor"],
    [
      "two events with one ID",
      { events: [renameEvent(0), renameEvent(0)], cursor: 2 },
      "duplicate-event-id",
    ],
  ];

  test.each(cases)("keeps the plan with %s", (_label, changes, reason) => {
    const historyStatus: HistoryStatus = { kind: "dropped", reason };
    expect(parseSaveFile(documentWith({ ...changes }))).toEqual({
      ok: true,
      plan,
      history: { events: [], cursor: 0 },
      historyStatus,
      issues: [],
    });
  });
});

describe("entity deltas", () => {
  test("an event with added, removed, and linked entities survives a load", () => {
    const next = {
      ...plan,
      surfaces: plan.surfaces.slice(1),
      partLinks: { [partId("schaller-1x2")]: "https://example.com/bin" },
    };
    const events = [{ ...renameEvent(0), delta: diffProjects(plan, next) }];
    const saved = serializeSaveFile(next, { events, cursor: 1 });
    const loaded = saved.ok && parseSaveFile(saved.json);
    expect(loaded && loaded.ok && loaded.history.events).toEqual(events);
  });
});

describe("part links", () => {
  test("a replaced link survives save and load", () => {
    const linked = {
      ...plan,
      partLinks: { [partId("schaller-1x2")]: "https://example.com/bin" },
    };
    const saved = serializeSaveFile(linked, { events: [], cursor: 0 });
    const loaded = saved.ok && parseSaveFile(saved.json);
    expect(loaded && loaded.ok && loaded.plan.partLinks).toEqual(
      linked.partLinks,
    );
  });

  test("a link that is not http is not read", () => {
    const json = documentWith({
      plan: { ...plan, partLinks: { bin: "javascript:alert(1)" } },
    });
    expect(parseSaveFile(json)).toEqual({ ok: false, error: "invalid-plan" });
  });
});

describe("inconsistent plans", () => {
  test("a saved plan with a missing reference still loads and says so", () => {
    const broken = { ...plan, groups: [] };
    const saved = serializeSaveFile(broken, { events: [], cursor: 0 });
    const loaded = saved.ok && parseSaveFile(saved.json);
    expect(loaded && loaded.ok && loaded.plan).toEqual(broken);
    expect(loaded && loaded.ok && loaded.issues).toEqual(
      broken.surfaces.map((surface) => ({
        kind: "missing-group",
        surfaceId: surface.id,
        groupId: groupId("chest"),
      })),
    );
  });
});

describe("unreadable files", () => {
  test.each([
    ["text that is not JSON", "{nope", "invalid-json"],
    ["an empty string", "", "invalid-json"],
    ["a JSON list", "[]", "invalid-document"],
    ["no version", "{}", "invalid-document"],
    ["a text version", '{"schemaVersion":"1"}', "invalid-document"],
    ["version zero", '{"schemaVersion":0}', "invalid-document"],
    ["a newer version", '{"schemaVersion":2}', "newer-version"],
    ["no plan", '{"schemaVersion":1}', "invalid-plan"],
    [
      "a plan with a bad field",
      documentWith({ plan: { ...plan, displayUnit: "cubit" } }),
      "invalid-plan",
    ],
    [
      // A silent strip would lose this data at the next save.
      "a plan with an unknown field",
      documentWith({ plan: { ...plan, futureField: 1 } }),
      "invalid-plan",
    ],
  ])("returns an error for %s", (_label, json, error) => {
    const loaded = parseSaveFile(json);
    expect(loaded.ok).toBe(false);
    expect<unknown>(!loaded.ok && loaded.error).toBe(error);
  });
});

describe("refused saves", () => {
  const cases: readonly (readonly [
    string,
    typeof plan,
    PlanHistory,
    SaveFileWriteError,
  ])[] = [
    [
      "a cursor that does not fit",
      plan,
      { events: renameEvents(1), cursor: 2 },
      "invalid-cursor",
    ],
    [
      "duplicate event IDs",
      plan,
      { events: [renameEvent(0), renameEvent(0)], cursor: 0 },
      "duplicate-event-id",
    ],
    [
      "a plan that could not be loaded again",
      { ...plan, name: "" },
      { events: [], cursor: 0 },
      "invalid-plan",
    ],
    [
      "an event that could not be loaded again",
      plan,
      { events: [{ ...renameEvent(0), command: "" }], cursor: 0 },
      "invalid-events",
    ],
  ];

  test.each(cases)("refuses %s", (_label, badPlan, history, error) => {
    expect(serializeSaveFile(badPlan, history)).toEqual({
      ok: false,
      error,
    });
  });

  test("does not write extra properties that would block a load", () => {
    const result = serializeSaveFile(
      { ...plan, ...{ scratch: true } },
      { events: [], cursor: 0 },
    );
    expect(result.ok && parseSaveFile(result.json).ok).toBe(true);
  });
});
