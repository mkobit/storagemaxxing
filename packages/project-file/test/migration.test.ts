import { describe, expect, test } from "bun:test";
import {
  CURRENT_SCHEMA_VERSION,
  migrateDocument,
  type SaveMigration,
} from "../src/Migration";

const append =
  (step: string): SaveMigration =>
  (document) => ({
    ...document,
    steps: [...(Array.isArray(document.steps) ? document.steps : []), step],
  });

// Test-only steps. Production code has only version 1.
const steps = [append("first"), append("second")];

describe("migrations", () => {
  test("the current version is 1", () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
  });

  test.each([
    [1, ["first", "second"]],
    [2, ["second"]],
    [3, undefined],
  ])("from version %d runs the later steps in order", (from, expected) => {
    const migrated = migrateDocument({ schemaVersion: from }, from, steps);
    expect(migrated.steps).toEqual(expected);
    expect(migrated.schemaVersion).toBe(3);
  });

  test("does not change the input", () => {
    const input = Object.freeze({ schemaVersion: 1 });
    migrateDocument(input, 1, steps);
    expect(input).toEqual({ schemaVersion: 1 });
  });
});
