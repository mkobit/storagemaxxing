import type { SystemId } from "@storagemaxxing/domain/Ids";
import { isUsableContainer } from "./AllowedParts";
import type { FillCatalog, FillSettings } from "./FillInput";

/** What the catalog data says that a system permits. */
export type SystemCapabilities = {
  /** A generator link exists. */
  readonly print: boolean;
  /** A store link or a price exists. */
  readonly buy: boolean;
  readonly grid: boolean;
  /** A part has parameters. */
  readonly parametric: boolean;
};

export const systemCapabilities = (
  systemId: SystemId,
  catalog: FillCatalog,
  settings: Pick<FillSettings, "includeIllustrative">,
): SystemCapabilities => {
  const system = catalog.systems.find((item) => item.id === systemId);
  const parts = catalog.parts
    .filter((part) => isUsableContainer(part, settings))
    .filter((part) => part.systemId === systemId);
  const links = [
    ...(system?.links ?? []),
    ...parts.flatMap((part) => part.links),
  ];
  return {
    print: links.some((link) => link.kind === "generator"),
    buy:
      links.some((link) => link.kind === "store") ||
      parts.some((part) => part.price !== undefined),
    grid: (system?.gridIds.length ?? 0) > 0,
    parametric: parts.some((part) => Object.keys(part.params).length > 0),
  };
};
