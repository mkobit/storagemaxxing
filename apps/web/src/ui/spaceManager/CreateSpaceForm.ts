import { z } from "zod";
import { parseDim } from "@storagemaxxing/geometry/Inches";

export const SUPPORTED_STORAGE_SYSTEMS = [
  "schaller",
  "gridfinity",
  "akromils",
  "opengrid",
] as const;

const parseInches = (
  val: string,
  label: string,
  allowZero: boolean,
  ctx: z.RefinementCtx,
) => {
  const parsed = parseDim(val);
  const minOk = allowZero
    ? parsed !== null && parsed >= 0
    : parsed !== null && parsed > 0;
  if (parsed === null || !Number.isFinite(parsed) || !minOk) {
    ctx.addIssue({
      code: "custom",
      message: allowZero
        ? `${label} must be a non-negative dimension in inches`
        : `${label} must be a positive dimension in inches`,
    });
    return z.NEVER;
  }
  return parsed;
};

const positiveInchesSchema = (label: string) =>
  z.string().transform((val, ctx) => parseInches(val, label, false, ctx));

const optionalNonNegativeInchesSchema = (label: string) =>
  z
    .string()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val.trim() === "") {
        return undefined;
      }
      return parseInches(val, label, true, ctx);
    });

// An empty system means that the user wants to compare all systems first.
export const CreateSpaceInputSchema = z.object({
  name: z.string().trim().min(1, "Space name is required"),
  system: z
    .union([z.enum(SUPPORTED_STORAGE_SYSTEMS), z.literal("")])
    .transform((system) => system || undefined),
  width: positiveInchesSchema("Width"),
  depth: positiveInchesSchema("Depth"),
  height: positiveInchesSchema("Height"),
  backClearance: optionalNonNegativeInchesSchema("Back clearance"),
});

export const EditSpaceInputSchema = z.object({
  name: z.string().trim().min(1, "Space name is required"),
  count: z.coerce
    .number()
    .int("Drawer count must be a whole number")
    .min(1, "Drawer count must be at least 1"),
  backClearance: optionalNonNegativeInchesSchema("Back clearance"),
});
