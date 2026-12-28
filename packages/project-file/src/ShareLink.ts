import { ProjectSchema, type Project } from "@storagemaxxing/domain/Project";
import {
  validateProject,
  type ProjectIssue,
} from "@storagemaxxing/domain/ProjectValidation";
import { deflateSync, inflateSync } from "fflate";
import { base64UrlToBytes, bytesToBase64Url } from "./Base64Url";
import { canonicalJson } from "./Json";
import { CURRENT_SCHEMA_VERSION } from "./Migration";
import { readPlanDocument, type PlanReadError } from "./PlanDocument";

/** Version of the payload encoding. The plan has its own `schemaVersion`. */
const SHARE_FORMAT_VERSION = 1;
/** Longest payload, in characters, that is written or read. */
const MAX_SHARE_PAYLOAD_LENGTH = 65_536;
/** Largest decompressed document that is written or read. */
const MAX_SHARE_DOCUMENT_BYTES = 1_048_576;

const PAYLOAD = /^([1-9]\d*)\.(.*)$/s;

type InconsistentPlan = {
  readonly ok: false;
  readonly error: "inconsistent-plan";
  readonly issues: readonly ProjectIssue[];
};

export type ShareEncodeResult =
  | { readonly ok: true; readonly payload: string }
  | { readonly ok: false; readonly error: "invalid-plan" | "too-large" }
  | InconsistentPlan;

export type ShareDecodeError = PlanReadError | "invalid-encoding" | "too-large";

export type ShareDecodeResult =
  | { readonly ok: true; readonly plan: Project }
  | { readonly ok: false; readonly error: ShareDecodeError }
  | InconsistentPlan;

/** A link carries only a consistent plan, in both directions. */
const checkPlan = (plan: Project): InconsistentPlan | null => {
  const issues = validateProject(plan);
  return issues.length === 0
    ? null
    : { ok: false, error: "inconsistent-plan", issues };
};

const compress = (plan: Project): ShareEncodeResult => {
  const bytes = new TextEncoder().encode(
    canonicalJson({ schemaVersion: CURRENT_SCHEMA_VERSION, plan }),
  );
  if (bytes.length > MAX_SHARE_DOCUMENT_BYTES) {
    return { ok: false, error: "too-large" };
  }
  const data = bytesToBase64Url(deflateSync(bytes, { level: 9 }));
  const payload = `${SHARE_FORMAT_VERSION}.${data}`;
  return payload.length > MAX_SHARE_PAYLOAD_LENGTH
    ? { ok: false, error: "too-large" }
    : { ok: true, payload };
};

/**
 * Encode the current plan, without history, as `<version>.<base64url>` of
 * deflated canonical JSON. The caller puts the payload in a URL.
 */
export const encodeSharePayload = (plan: Project): ShareEncodeResult => {
  const parsed = ProjectSchema.safeParse(plan);
  if (!parsed.success) return { ok: false, error: "invalid-plan" };
  return checkPlan(parsed.data) ?? compress(parsed.data);
};

type InflateResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: "invalid-encoding" | "too-large" };

/**
 * The fixed output buffer bounds the memory. fflate stops at the end of the
 * buffer, so one spare byte shows that the data did not fit.
 */
const inflateText = (data: Uint8Array): InflateResult => {
  try {
    const out = new Uint8Array(MAX_SHARE_DOCUMENT_BYTES + 1);
    const bytes = inflateSync(data, { out });
    return bytes.length > MAX_SHARE_DOCUMENT_BYTES
      ? { ok: false, error: "too-large" }
      : {
          ok: true,
          text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
        };
  } catch {
    return { ok: false, error: "invalid-encoding" };
  }
};

const decodeData = (encoded: string): ShareDecodeResult => {
  const data = base64UrlToBytes(encoded);
  if (data === null) return { ok: false, error: "invalid-encoding" };
  const inflated = inflateText(data);
  if (!inflated.ok) return inflated;
  const read = readPlanDocument(inflated.text);
  if (!read.ok) return read;
  return checkPlan(read.plan) ?? { ok: true, plan: read.plan };
};

/** Decode a payload from an untrusted link. */
export const decodeSharePayload = (payload: string): ShareDecodeResult => {
  if (payload.length > MAX_SHARE_PAYLOAD_LENGTH) {
    return { ok: false, error: "too-large" };
  }
  const match = PAYLOAD.exec(payload);
  if (match === null) return { ok: false, error: "invalid-encoding" };
  return Number(match[1]) > SHARE_FORMAT_VERSION
    ? { ok: false, error: "newer-version" }
    : decodeData(match[2]);
};
