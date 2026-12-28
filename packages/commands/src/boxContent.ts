import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { validateParams } from "@storagemaxxing/catalog/validateParams";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import type { BoxPart } from "./PlanCommand";
import { failure, type PlanFailure } from "./PlanFailure";

/** Return the reason why a box cannot be this part, or `null`. */
export const refuseBoxPart = (
  boxPart: BoxPart,
  { parts }: FillCatalog,
): PlanFailure | null => {
  if (boxPart.kind === "custom") return null;
  const { partId } = boxPart;
  const part = findPartById(parts, partId);
  if (part === undefined) return failure({ reason: "unknown-part", partId });
  if (part.kind !== "container") {
    return failure({ reason: "not-a-container", partId });
  }
  const params = validateParams(part.params, boxPart.params);
  return params.ok
    ? null
    : failure({ reason: "invalid-params", errors: params.errors });
};

const bodySize = (
  box: BoxPart | Placement,
  { parts }: FillCatalog,
): readonly number[] | null => {
  if (box.kind === "custom") return [box.width, box.depth, box.height];
  const part = findPartById(parts, box.partId);
  return part?.kind === "container"
    ? [part.size.width, part.size.depth, part.size.height]
    : null;
};

/** True when both bodies are known and have the same width, depth, and height. */
export const hasSameSize = (
  placement: Placement,
  boxPart: BoxPart,
  catalog: FillCatalog,
): boolean => {
  const next = bodySize(boxPart, catalog);
  return (
    bodySize(placement, catalog)?.every(
      (length, index) => length === next?.[index],
    ) ?? false
  );
};

/** The fields that a box keeps when it gets another part. */
export const sharedFields = (placement: Placement) => {
  if (placement.kind === "custom") {
    const {
      kind: _kind,
      width: _w,
      depth: _d,
      height: _h,
      ...shared
    } = placement;
    return shared;
  }
  const {
    kind: _kind,
    partId: _partId,
    params: _params,
    plugClearance: _plugClearance,
    ...shared
  } = placement;
  return shared;
};
