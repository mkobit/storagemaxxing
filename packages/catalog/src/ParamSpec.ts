import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";

type Range = {
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
};

/** True when the default is inside the bounds and on the step from `min`. */
const isConsistentRange = (range: Range): boolean =>
  range.min <= range.default &&
  range.default <= range.max &&
  (range.step === undefined || (range.default - range.min) % range.step === 0);

const rangeError = { message: "Default must be inside the bounds and on step" };

const LengthParamSpecSchema = z
  .object({
    kind: z.literal("length"),
    default: MicrometresSchema,
    min: MicrometresSchema,
    max: MicrometresSchema,
    step: MicrometresSchema.refine((v) => v > 0).optional(),
  })
  .refine(isConsistentRange, rangeError)
  .readonly();

const IntegerParamSpecSchema = z
  .object({
    kind: z.literal("integer"),
    default: z.number().int(),
    min: z.number().int(),
    max: z.number().int(),
    step: z.number().int().positive().optional(),
  })
  .refine(isConsistentRange, rangeError)
  .readonly();

const ChoiceParamSpecSchema = z
  .object({
    kind: z.literal("choice"),
    default: z.string().min(1),
    options: z.array(z.string().min(1)).min(1).readonly(),
  })
  .refine((spec) => spec.options.includes(spec.default), {
    message: "Default must be one of the options",
  })
  .readonly();

/** One parameter of a parametric part: its type, default, and bounds. */
export const ParamSpecSchema = z.discriminatedUnion("kind", [
  LengthParamSpecSchema,
  IntegerParamSpecSchema,
  ChoiceParamSpecSchema,
]);

export type ParamSpec = z.infer<typeof ParamSpecSchema>;

/** Parameters of a part by key. A part that is not parametric has none. */
export const ParamSpecsSchema = z
  .record(z.string().min(1), ParamSpecSchema)
  .readonly();

export type ParamSpecs = z.infer<typeof ParamSpecsSchema>;
