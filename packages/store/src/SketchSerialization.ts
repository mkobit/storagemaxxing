import { z } from "zod";
import {
  SpaceInstanceSchema,
  SpaceInstanceIdSchema,
} from "@storagemaxxing/assembly/SpaceInstance";
import {
  SpaceTemplateSchema,
  SpaceTemplateIdSchema,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { SpaceConstraintSchema } from "@storagemaxxing/assembly/SpaceConstraint";
import { AppState } from "./StoreTypes";

const SketchSchema = z
  .object({
    spaces: z.array(SpaceInstanceSchema).readonly(),
    activeSpaceId: SpaceInstanceIdSchema.nullable(),
    templatesById: z
      .record(SpaceTemplateIdSchema, SpaceTemplateSchema)
      .readonly(),
    constraintsBySpace: z
      .record(SpaceTemplateIdSchema, z.array(SpaceConstraintSchema).readonly())
      .readonly(),
  })
  .readonly();

export type Sketch = z.infer<typeof SketchSchema>;

const toSketch = (
  state: Pick<
    AppState,
    "spaces" | "activeSpaceId" | "templatesById" | "constraintsBySpace"
  >,
): Sketch => ({
  spaces: state.spaces,
  activeSpaceId: state.activeSpaceId,
  templatesById: state.templatesById,
  constraintsBySpace: state.constraintsBySpace,
});

const SHARE_PARAM_KEY = "sketch";

export const extractActiveSpaceSketch = (
  state: Pick<
    AppState,
    "spaces" | "activeSpaceId" | "templatesById" | "constraintsBySpace"
  >,
): Sketch | null => {
  if (!state.activeSpaceId) return null;
  const activeSpace = state.spaces.find((s) => s.id === state.activeSpaceId);
  if (!activeSpace) return null;
  const template = state.templatesById[activeSpace.templateId];
  if (!template) return null;
  const constraints = state.constraintsBySpace[activeSpace.templateId];
  return {
    spaces: [activeSpace],
    activeSpaceId: activeSpace.id,
    templatesById: { [template.id]: template },
    constraintsBySpace: constraints ? { [template.id]: constraints } : {},
  };
};

const bytesToBase64Url = (bytes: Uint8Array): string => {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join(
    "",
  );
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
};

const base64UrlToBytes = (encoded: string): Uint8Array => {
  const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
  const padding = (4 - (base64.length % 4)) % 4;
  const padded = `${base64}${"=".repeat(padding)}`;
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

export const encodeSketchToParam = (sketch: Sketch): string => {
  const json = JSON.stringify(sketch);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
};

export const decodeSketchFromParam = (encoded: string): Sketch => {
  const bytes = base64UrlToBytes(encoded);
  const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return parseSketch(json);
};

export const buildShareableUrl = (
  baseUrl: string,
  state: Pick<
    AppState,
    "spaces" | "activeSpaceId" | "templatesById" | "constraintsBySpace"
  >,
): string | null => {
  const activeSketch = extractActiveSpaceSketch(state);
  if (!activeSketch) return null;
  const url = new URL(baseUrl, "https://storagemaxxing.local");
  const params = new URLSearchParams({
    [SHARE_PARAM_KEY]: encodeSketchToParam(activeSketch),
  });
  const baseWithoutHash = url.href.split("#")[0];
  return `${baseWithoutHash}#${params.toString()}`;
};

export const parseSketchFromUrl = (rawUrl: string): Sketch | null => {
  try {
    const url = new URL(rawUrl, "https://storagemaxxing.local");
    const hashQuery = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
    const hashParams = new URLSearchParams(hashQuery);
    const encoded =
      hashParams.get(SHARE_PARAM_KEY) ?? url.searchParams.get(SHARE_PARAM_KEY);
    if (!encoded) return null;
    return decodeSketchFromParam(encoded);
  } catch {
    return null;
  }
};

export const serializeSketch = (
  state: Pick<
    AppState,
    "spaces" | "activeSpaceId" | "templatesById" | "constraintsBySpace"
  >,
): string => JSON.stringify(toSketch(state), null, 2);

export const parseSketch = (json: string): Sketch =>
  SketchSchema.parse(JSON.parse(json));
