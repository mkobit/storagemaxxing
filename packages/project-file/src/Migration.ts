import type { JsonRecord } from "./Json";

/**
 * Pure change of one saved document from version `n` to version `n + 1`.
 * A share link has no `events` or `cursor`, so a step must accept that.
 */
export type SaveMigration = (document: JsonRecord) => JsonRecord;

/** The step at index `i` migrates version `i + 1`. Append; do not reorder. */
const SAVE_MIGRATIONS: readonly SaveMigration[] = [];

export const CURRENT_SCHEMA_VERSION = SAVE_MIGRATIONS.length + 1;

/** Run the steps that follow `fromVersion` and set the new `schemaVersion`. */
export const migrateDocument = (
  document: JsonRecord,
  fromVersion: number,
  migrations: readonly SaveMigration[] = SAVE_MIGRATIONS,
): JsonRecord => ({
  ...migrations
    .slice(fromVersion - 1)
    .reduce((current, step) => step(current), document),
  schemaVersion: migrations.length + 1,
});
