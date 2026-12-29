import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { validateParams } from "@storagemaxxing/catalog/validateParams";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import type { PartChoice } from "./PlanCommand";
import { failure, type PlanFailure } from "./PlanFailure";

/** Return the reason why a placed part cannot be this part, or `null`. */
export const refusePartChoice = (
  partChoice: PartChoice,
  { parts }: FillCatalog,
): PlanFailure | null => {
  if (partChoice.kind === "custom") return null;
  const { partId } = partChoice;
  const part = findPartById(parts, partId);
  if (part === undefined) return failure({ reason: "unknown-part", partId });
  if (part.kind !== "container") {
    return failure({ reason: "not-a-container", partId });
  }
  const params = validateParams(part.params, partChoice.params);
  return params.ok
    ? null
    : failure({ reason: "invalid-params", errors: params.errors });
};

const bodySize = (
  item: PartChoice | PlacedPart,
  { parts }: FillCatalog,
): readonly number[] | null => {
  if (item.kind === "custom") return [item.width, item.depth, item.height];
  const part = findPartById(parts, item.partId);
  return part?.kind === "container"
    ? [part.size.width, part.size.depth, part.size.height]
    : null;
};

/** True when both bodies are known and have the same width, depth, and height. */
export const hasSameSize = (
  placedPart: PlacedPart,
  partChoice: PartChoice,
  catalog: FillCatalog,
): boolean => {
  const next = bodySize(partChoice, catalog);
  return (
    bodySize(placedPart, catalog)?.every(
      (length, index) => length === next?.[index],
    ) ?? false
  );
};

/** The fields that a placed part keeps when it becomes another part. */
export const sharedFields = (placedPart: PlacedPart) => {
  if (placedPart.kind === "custom") {
    const {
      kind: _kind,
      width: _w,
      depth: _d,
      height: _h,
      clearancePerSide: _clearance,
      cells: _cells,
      ...shared
    } = placedPart;
    return shared;
  }
  const {
    kind: _kind,
    partId: _partId,
    params: _params,
    plugClearance: _plugClearance,
    ...shared
  } = placedPart;
  return shared;
};
