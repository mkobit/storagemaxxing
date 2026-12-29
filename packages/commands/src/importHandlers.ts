import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { PartId, SystemId } from "@storagemaxxing/domain/Ids";
import {
  isIdInSystem,
  type ImportedPart,
} from "@storagemaxxing/domain/ImportedSystem";
import { listImportUses } from "@storagemaxxing/domain/ImportValidation";
import type { PartLook } from "@storagemaxxing/domain/PartLook";
import { isKeptOnRefill } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  draftOf,
  type CommandByKind,
  type CommandHandlers,
} from "./CommandHandler";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

/** A refill replaces the automatic parts, so they do not prevent a removal. */
const refuseUsedSystem = (
  project: Project,
  systemId: SystemId,
): PlanFailure | null => {
  const automatic = new Set(
    project.spaces.flatMap(({ layout }) =>
      layout.placedParts
        .filter((item) => !isKeptOnRefill(item))
        .map((item) => item.id),
    ),
  );
  const uses = listImportUses(project).filter(
    ({ importedId }) =>
      importedId === systemId || isIdInSystem(systemId, importedId),
  );
  const placedPartIds = uses.flatMap((use) =>
    use.entity === "placedPart" && !automatic.has(use.id) ? [use.id] : [],
  );
  const ruleIds = uses.flatMap((use) =>
    use.entity === "rule" ? [use.id] : [],
  );
  return placedPartIds.length + ruleIds.length === 0
    ? null
    : failure({ reason: "system-in-use", systemId, placedPartIds, ruleIds });
};

const withoutSystem = (project: Project, systemId: SystemId): Project => {
  const isOther = (id: string) => !isIdInSystem(systemId, id);
  const others = <T>(values: Readonly<Record<string, T>>) =>
    Object.fromEntries(Object.entries(values).filter(([id]) => isOther(id)));
  return {
    ...project,
    importedSystems: project.importedSystems.filter(
      (system) => system.id !== systemId,
    ),
    inventory: project.inventory.filter(({ type }) =>
      isOther(type.kind === "pack" ? type.packId : type.partId),
    ),
    partLinks: others(project.partLinks),
    partLooks: others(project.partLooks),
  };
};

const corrected = (
  part: ImportedPart,
  { footprint, height }: CommandByKind["correctPartSize"],
): ImportedPart => ({
  ...part,
  size: { ...part.size, ...footprint, height: height ?? part.size.height },
  evidence: {
    ...part.evidence,
    ...(footprint === undefined ? {} : { footprint: "measured" }),
    ...(height === undefined ? {} : { height: "measured" }),
  },
});

const isImportedPart = (project: Project, partId: PartId): boolean =>
  project.importedSystems.some((system) =>
    system.parts.some((part) => part.id === partId),
  );

/** `undefined` keeps the old value, and `null` removes it. */
const nextValue = <T>(
  old: T | undefined,
  next: T | null | undefined,
): T | undefined => (next === undefined ? old : (next ?? undefined));

export const importHandlers: Pick<
  CommandHandlers,
  | "addImportedSystem"
  | "removeImportedSystem"
  | "correctPartSize"
  | "setTypeLook"
> = {
  addImportedSystem: (project, { system }) =>
    project.importedSystems.some((item) => item.id === system.id)
      ? failure({ reason: "system-exists", systemId: system.id })
      : draftOf({
          ...project,
          importedSystems: [...project.importedSystems, system],
        }),

  /** Its inventory items, links, and looks go away with it. */
  removeImportedSystem: (project, { systemId }) =>
    project.importedSystems.some((item) => item.id === systemId)
      ? (refuseUsedSystem(project, systemId) ??
        draftOf(withoutSystem(project, systemId)))
      : unknownTarget("importedSystem", systemId),

  correctPartSize: (project, command, { catalog }) => {
    const { partId } = command;
    if (!isImportedPart(project, partId)) {
      return failure({
        reason:
          findPartById(catalog.parts, partId) === undefined
            ? "unknown-part"
            : "not-imported",
        partId,
      });
    }
    return draftOf({
      ...project,
      importedSystems: project.importedSystems.map((system) => ({
        ...system,
        parts: system.parts.map((part) =>
          part.id === partId ? corrected(part, command) : part,
        ),
      })),
    });
  },

  setTypeLook: (project, { partId, label, partColor }, { catalog }) => {
    if (findPartById(catalog.parts, partId) === undefined) {
      return failure({ reason: "unknown-part", partId });
    }
    const { [partId]: old, ...others } = project.partLooks;
    const nextLabel = nextValue(old?.label, label);
    const nextColor = nextValue(old?.partColor, partColor);
    const look: PartLook = {
      ...(nextLabel === undefined ? {} : { label: nextLabel }),
      ...(nextColor === undefined ? {} : { partColor: nextColor }),
    };
    return {
      ok: true,
      project: {
        ...project,
        partLooks:
          Object.keys(look).length === 0
            ? others
            : { ...others, [partId]: look },
      },
      refill: "none",
    };
  },
};
