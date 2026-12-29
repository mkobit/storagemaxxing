import type { ParamValue } from "@storagemaxxing/domain/PlacedPart";
import type { ParamSpec, ParamSpecs } from "@storagemaxxing/domain/ParamSpec";

export type ParamErrorReason =
  | "unknownKey"
  | "wrongType"
  | "notInteger"
  | "belowMin"
  | "aboveMax"
  | "offStep"
  | "notAChoice";

export type ParamError = {
  readonly key: string;
  readonly reason: ParamErrorReason;
};

/** All parameters with defaults applied, or every reason for rejection. */
export type ParamValidation =
  | { readonly ok: true; readonly params: Readonly<Record<string, ParamValue>> }
  | { readonly ok: false; readonly errors: readonly ParamError[] };

type NumericSpec = Exclude<ParamSpec, { readonly kind: "choice" }>;

const numericRejection = (
  spec: NumericSpec,
  value: number,
): ParamErrorReason | null => {
  if (!Number.isSafeInteger(value)) return "notInteger";
  if (value < spec.min) return "belowMin";
  if (value > spec.max) return "aboveMax";
  return spec.step === undefined || (value - spec.min) % spec.step === 0
    ? null
    : "offStep";
};

const rejectionOf = (
  spec: ParamSpec,
  value: ParamValue,
): ParamErrorReason | null => {
  if (spec.kind === "choice") {
    if (typeof value !== "string") return "wrongType";
    return spec.options.includes(value) ? null : "notAChoice";
  }
  return typeof value === "number"
    ? numericRejection(spec, value)
    : "wrongType";
};

/**
 * Validate `PlacedPart.params` against the parameter specs of its part.
 * Returns a result value and does not throw.
 */
export const validateParams = (
  specs: ParamSpecs,
  params: Readonly<Record<string, ParamValue>> | undefined,
): ParamValidation => {
  const supplied = Object.entries(params ?? {});
  const errors = supplied.flatMap(([key, value]): readonly ParamError[] => {
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined;
    const reason = spec === undefined ? "unknownKey" : rejectionOf(spec, value);
    return reason === null ? [] : [{ key, reason }];
  });
  if (errors.length > 0) return { ok: false, errors };

  const defaults = Object.entries(specs).map(
    ([key, spec]): readonly [string, ParamValue] => [key, spec.default],
  );
  return { ok: true, params: Object.fromEntries([...defaults, ...supplied]) };
};
