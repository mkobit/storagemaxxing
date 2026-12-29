import type { ContainerPart, Part } from "@storagemaxxing/domain/Part";
import { isSystemAllowed } from "@storagemaxxing/domain/Rules";
import type { Project } from "@storagemaxxing/domain/Project";
import type { FillCatalog, FillSettings } from "./FillInput";
import type { FillRegion } from "./Regions";
import { variantsOf, type PartVariant } from "./PartVariant";
import { zoneContext, type SpaceModel } from "./SpaceModel";

/** True for a container that fill can use at all. */
export const isUsableContainer = (
  part: Part,
  settings: Pick<FillSettings, "includeIllustrative">,
): part is ContainerPart =>
  part.kind === "container" &&
  (settings.includeIllustrative === true ||
    (part.evidence.footprint !== "illustrative" &&
      part.evidence.height !== "illustrative"));

/**
 * The containers that the rules and the height permit in one region. A base can
 * make some of them too high: see {@link allowedVariants}.
 */
export const allowedContainers = (
  project: Project,
  model: SpaceModel,
  region: FillRegion,
  input: { readonly catalog: FillCatalog; readonly settings: FillSettings },
): readonly ContainerPart[] => {
  const context = zoneContext(project, model.space, region.zoneIds);
  return input.catalog.parts
    .filter((part) => isUsableContainer(part, input.settings))
    .filter(
      (part) =>
        part.size.height <= model.usableHeight &&
        isSystemAllowed(project.rules, context, part.systemId),
    );
};

/** The mounts of these containers that the usable height permits. */
export const allowedVariants = (
  ...[project, model, region, input]: Parameters<typeof allowedContainers>
): readonly PartVariant[] =>
  allowedContainers(project, model, region, input)
    .flatMap((part) => variantsOf(part, input.catalog))
    .filter((variant) => variant.height <= model.usableHeight);
