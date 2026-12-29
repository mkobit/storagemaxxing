import type { Part } from "@storagemaxxing/domain/Part";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";

type SystemCatalog = {
  readonly systems: readonly System[];
  readonly parts: readonly Part[];
};

/**
 * The built-in catalog and the systems that the project imported, for each
 * lookup and calculation of that project. An imported ID cannot be equal to a
 * built-in one (see `ImportedSystemSchema`). Give the built-in catalog, and not
 * the result of this function.
 */
export const projectCatalog = <C extends SystemCatalog>(
  { importedSystems }: Pick<Project, "importedSystems">,
  catalog: C,
): C =>
  importedSystems.length === 0
    ? catalog
    : {
        ...catalog,
        systems: [...catalog.systems, ...importedSystems],
        parts: [
          ...catalog.parts,
          ...importedSystems.flatMap((system) => system.parts),
        ],
      };
