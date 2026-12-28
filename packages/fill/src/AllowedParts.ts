import type { ContainerPart, Part } from "@storagemaxxing/catalog/Part";
import { isSystemAllowed } from "@storagemaxxing/domain/Constraints";
import type { AreaId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { FillCatalog, FillSettings } from "./FillInput";
import { areaContext, type SurfaceModel } from "./SurfaceModel";

/** True for a container that fill can use at all. */
export const isUsableContainer = (
  part: Part,
  settings: Pick<FillSettings, "includeIllustrative">,
): part is ContainerPart =>
  part.kind === "container" &&
  (settings.includeIllustrative === true ||
    (part.evidence.footprint !== "illustrative" &&
      part.evidence.height !== "illustrative"));

/** The containers that the rules and the height permit in one area. */
export const allowedContainers = (
  project: Project,
  model: SurfaceModel,
  areaId: AreaId,
  input: { readonly catalog: FillCatalog; readonly settings: FillSettings },
): readonly ContainerPart[] => {
  const context = areaContext(project, model.surface, areaId);
  return input.catalog.parts
    .filter((part) => isUsableContainer(part, input.settings))
    .filter(
      (part) =>
        part.size.height <= model.usableHeight &&
        isSystemAllowed(project.constraints, context, part.systemId),
    );
};
