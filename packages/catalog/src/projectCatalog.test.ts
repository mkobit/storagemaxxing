import { describe, expect, test } from "bun:test";
import { packId, partId, projectId } from "@storagemaxxing/domain/Ids";
import {
  importedPackId,
  importedPartId,
  isImportedId,
} from "@storagemaxxing/domain/ImportedSystem";
import { createEmptyProject } from "@storagemaxxing/domain/Project";
import { drawerBins } from "@storagemaxxing/domain/testing";
import {
  BUILTIN_GRID_TILES,
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "./builtinCatalog";
import { findPackById, findPartById, findSystemById } from "./catalogLookup";
import { projectCatalog } from "./projectCatalog";

const BUILTIN = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
  gridTiles: BUILTIN_GRID_TILES,
};

const empty = createEmptyProject(projectId("home"), "Home");
const project = { ...empty, importedSystems: [drawerBins] };
const NINE = importedPartId(drawerBins.id, "9x6");
const PACK = importedPackId(drawerBins.id, "25");

describe("the catalog of a project", () => {
  test("finds the built-in and the imported data with the same functions", () => {
    const { systems, parts, grids } = projectCatalog(project, BUILTIN);
    expect(findSystemById(systems, drawerBins.id)).toEqual(drawerBins);
    expect(findPartById(parts, NINE)).toEqual(drawerBins.parts[0]);
    expect(findPackById(systems, PACK)).toEqual(drawerBins.packs[0]);
    expect(findPackById(systems, packId("nope"))).toBeUndefined();
    expect(findPartById(parts, BUILTIN_PARTS[0].id)).toBe(BUILTIN_PARTS[0]);
    expect(grids).toBe(BUILTIN_GRIDS);
  });

  test("does not change the built-in catalog or another project", () => {
    void projectCatalog(project, BUILTIN);
    expect(
      findPartById(projectCatalog(empty, BUILTIN).parts, NINE),
    ).toBeUndefined();
    expect(BUILTIN.parts).toBe(BUILTIN_PARTS);
  });

  test("has no built-in ID that an imported ID can be equal to", () => {
    const ids = [
      ...BUILTIN_SYSTEMS.flatMap(({ id, packs }) => [
        id,
        ...packs.map((pack) => pack.id),
      ]),
      ...BUILTIN_GRIDS.map(({ id }) => id),
      ...BUILTIN_PARTS.map(({ id }) => id),
      ...BUILTIN_GRID_TILES.map(({ id }) => id),
    ].map(String);
    expect(ids.filter(isImportedId)).toEqual([]);
    expect(isImportedId(partId("import:x/y"))).toBe(true);
  });
});
