import { ProjectSchema, type Project } from "@storagemaxxing/domain/Project";
import { isJsonRecord, parseJson, type JsonRecord } from "./Json";
import { CURRENT_SCHEMA_VERSION, migrateDocument } from "./Migration";
import { readStrict } from "./StrictRead";

/**
 * Why a saved or shared plan cannot be read. A caller must not write over the
 * source of a plan that returned one of these.
 */
export type PlanReadError =
  "invalid-json" | "invalid-document" | "newer-version" | "invalid-plan";

export type PlanDocumentResult =
  | {
      readonly ok: true;
      readonly plan: Project;
      readonly document: JsonRecord;
    }
  | { readonly ok: false; readonly error: PlanReadError };

const versionError = (version: unknown): PlanReadError | null => {
  if (
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return "invalid-document";
  }
  return version > CURRENT_SCHEMA_VERSION ? "newer-version" : null;
};

const readVersioned = (document: JsonRecord): PlanDocumentResult => {
  const version = document.schemaVersion;
  const error = versionError(version);
  if (error !== null) return { ok: false, error };
  const migrated = migrateDocument(document, Number(version));
  const plan = readStrict(ProjectSchema, migrated.plan);
  return plan === null
    ? { ok: false, error: "invalid-plan" }
    : { ok: true, plan, document: migrated };
};

/** Read the parts that a save file and a share link have in common. */
export const readPlanDocument = (text: string): PlanDocumentResult => {
  const json = parseJson(text);
  if (!json.ok) return { ok: false, error: "invalid-json" };
  return isJsonRecord(json.value)
    ? readVersioned(json.value)
    : { ok: false, error: "invalid-document" };
};
