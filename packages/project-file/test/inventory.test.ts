import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import type { Event } from "@storagemaxxing/domain/Event";
import {
  eventId,
  inventoryItemId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import {
  importedPackId,
  importedPartId,
} from "@storagemaxxing/domain/ImportedSystem";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  applyProjectSlice,
  diffProjects,
} from "@storagemaxxing/domain/ProjectSlice";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { parseSaveFile, serializeSaveFile } from "../src/SaveFile";
import { decodeSharePayload, encodeSharePayload } from "../src/ShareLink";
import { chestProject } from "./fixtures";

const kitchen = importedSystemOf({
  key: "kitchen",
  parts: { box: [4, 4, 2], lid: [4, 4, 0.5] },
  packs: { set: { box: 6, lid: 6 } },
});
const BOX = importedPartId(kitchen.id, "box");

/**
 * Two different packs, one of them with a count of 2, and a container that the
 * user has six of.
 */
const withInventory = (project: Project): Project => ({
  ...project,
  importedSystems: [drawerBins, kitchen],
  inventory: [
    {
      id: inventoryItemId("bins"),
      type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
      count: 2,
      owned: false,
    },
    {
      id: inventoryItemId("set"),
      type: { kind: "pack", packId: importedPackId(kitchen.id, "set") },
      count: 1,
      owned: false,
    },
    {
      id: inventoryItemId("boxes"),
      type: { kind: "part", partId: BOX },
      count: 6,
      owned: true,
    },
  ],
  partLooks: {
    [BOX]: { label: "Tea", partColor: createPartColor("#000", "Clear") },
  },
  spaces: project.spaces.map((space, index) => ({
    ...space,
    layout: {
      ...space.layout,
      placedParts: space.layout.placedParts.map((item) =>
        index === 0 && item.id === placedPartId("placedPart-1-0")
          ? { ...item, kind: "catalog" as const, partId: BOX }
          : item,
      ),
    },
  })),
});

const before = chestProject();
const plan = withInventory(before);

const event: Event = {
  id: eventId("import"),
  parentId: null,
  command: "addImportedSystem",
  timestamp: "2026-12-28T00:00:00.000Z",
  delta: diffProjects(before, plan),
  spaceEffects: [],
  constraintEffects: [],
};

const save = (project: Project): string => {
  const saved = serializeSaveFile(project, { events: [event], cursor: 1 });
  if (!saved.ok) throw new Error(saved.error);
  return saved.json;
};

describe("a plan with an inventory and imported systems", () => {
  test("is the same after a save and a load, with its counts", () => {
    const loaded = parseSaveFile(save(plan));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded).toMatchObject({
      issues: [],
      historyStatus: { kind: "complete" },
    });
    expect(loaded.plan).toStrictEqual(plan);
    expect(
      listPartCounts(loaded.plan, []).map(({ count, used }) => [count, used]),
    ).toEqual([
      [6, 0],
      [12, 0],
      [16, 0],
      [16, 0],
      [12, 1],
      [6, 0],
    ]);
  });

  test("goes back and forward with the events of a loaded file", () => {
    const loaded = parseSaveFile(save(plan));
    if (!loaded.ok) throw new Error(loaded.error);
    const { delta } = loaded.history.events[0];
    const undone = applyProjectSlice(loaded.plan, delta.before);
    expect(undone).toStrictEqual(before);
    expect(applyProjectSlice(undone, delta.after)).toStrictEqual(plan);
  });

  test("is the same after a shared link", () => {
    const encoded = encodeSharePayload(plan);
    if (!encoded.ok) throw new Error(encoded.error);
    expect(decodeSharePayload(encoded.payload)).toEqual({ ok: true, plan });
  });

  test("is not shared without the system that it uses", () => {
    expect(
      encodeSharePayload({ ...plan, importedSystems: [drawerBins] }),
    ).toMatchObject({
      ok: false,
      error: "inconsistent-plan",
      issues: [
        { kind: "missing-import", entity: "placedPart", importedId: BOX },
        { kind: "missing-import", entity: "inventoryItem", id: "set" },
        { kind: "missing-import", entity: "inventoryItem", id: "boxes" },
      ],
    });
  });

  test.each([
    ["a built-in ID", { id: "gridfinity" }],
    [
      "a verified size",
      { evidence: { footprint: "verified", height: "listing" } },
    ],
    [
      "a script as a link",
      { links: [{ kind: "store", label: "Shop", url: "javascript:alert(1)" }] },
    ],
  ])("is not read when a part has %s", (_name, change) => {
    const document = JSON.parse(save(plan));
    const [system] = document.plan.importedSystems;
    system.parts[0] = { ...system.parts[0], ...change }; // eslint-disable-line functional/immutable-data -- the test damages a copy of the file
    expect(parseSaveFile(JSON.stringify(document))).toEqual({
      ok: false,
      error: "invalid-plan",
    });
  });
});
