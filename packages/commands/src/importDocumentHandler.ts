import {
  groupId as toGroupId,
  inventoryItemId as toInventoryItemId,
  ruleId as toRuleId,
  spaceTypeId as toSpaceTypeId,
  type SystemId,
} from "@storagemaxxing/domain/Ids";
import type { ImportContents } from "@storagemaxxing/domain/ImportContents";
import type { Group, Space, SpaceType } from "@storagemaxxing/domain/Planning";
import type { Rule } from "@storagemaxxing/domain/Rules";
import { groupScope, spaceScope } from "@storagemaxxing/domain/Scope";
import {
  draftOf,
  type CommandByKind,
  type CommandHandlers,
  type CommandTools,
  type Draft,
} from "./CommandHandler";
import { failure } from "./PlanFailure";
import { spaceHandlers } from "./spaceHandlers";

/** The most IDs that `addSpace` asks for. */
const IDS_PER_SPACE = 3;

/** The new IDs of the command after the first `skip` ones. */
const idsAfter =
  ({ newIds }: CommandTools, skip: number): CommandTools["newIds"] =>
  (count) =>
    newIds(skip + count).slice(skip);

const newGroups = (
  spaces: ImportContents["spaces"],
  ids: readonly string[],
): readonly Group[] =>
  [...new Set(spaces.flatMap(({ groupName }) => groupName ?? []))].map(
    (name, index) => ({ id: toGroupId(ids[index]), name }),
  );

/** One command for each space. The spaces of one item share its space type. */
const addSpaceCommands = (
  spaces: ImportContents["spaces"],
  spaceTypes: readonly SpaceType[],
  groups: readonly Group[],
): readonly CommandByKind["addSpace"][] =>
  spaces.flatMap(({ name, kind, count, groupName }, index) =>
    Array.from({ length: count }, (_, number) => ({
      kind: "addSpace" as const,
      name: count === 1 ? name : `${name} ${number + 1}`,
      spaceKind: kind,
      groupId: groups.find((group) => group.name === groupName)?.id,
      spaceType: {
        kind: "existing" as const,
        spaceTypeId: spaceTypes[index].id,
      },
    })),
  );

const addSpaces = (
  start: Draft,
  commands: readonly CommandByKind["addSpace"][],
  tools: CommandTools,
  usedIds: number,
): Draft =>
  commands.reduce(
    (draft, command, index) =>
      draft.ok
        ? spaceHandlers.addSpace(draft.project, command, {
            ...tools,
            newIds: idsAfter(tools, usedIds + index * IDS_PER_SPACE),
          })
        : draft,
    start,
  );

/**
 * "Must use the imported systems" for each new group, and for each new space
 * without a group. An inventory item does not select a system, so without a
 * rule the fill can use a built-in system, also when the pack has no more bins.
 */
const requireImportedSystems = (
  systemIds: readonly SystemId[],
  groups: readonly Group[],
  spaces: readonly Space[],
  newIds: CommandTools["newIds"],
): readonly Rule[] => {
  if (systemIds.length === 0) return [];
  const scopes = [
    ...groups.map((group) => groupScope(group.id)),
    ...spaces
      .filter((space) => space.groupId === undefined)
      .map((space) => spaceScope(space.id)),
  ];
  const ids = newIds(scopes.length);
  return scopes.map((scope, index) => ({
    id: toRuleId(ids[index]),
    scope,
    strength: "hard",
    content: { kind: "allowedSystems", systemIds },
  }));
};

export const importDocumentHandler: Pick<CommandHandlers, "importDocument"> = {
  /**
   * Add types, counts, and spaces, and fill only the new spaces. Without a
   * new space, no layout changes.
   */
  importDocument: (project, { contents }, tools) => {
    const { systems, partLooks, inventory, spaces } = contents;
    const known = systems.find(({ id }) =>
      project.importedSystems.some((system) => system.id === id),
    );
    if (known !== undefined) {
      return failure({ reason: "system-exists", systemId: known.id });
    }
    const typeIdsEnd = inventory.length + spaces.length;
    // There are not more groups than items in `spaces`.
    const usedIds = typeIdsEnd + spaces.length;
    const ids = tools.newIds(usedIds);
    const groups = newGroups(spaces, ids.slice(typeIdsEnd));
    const spaceTypes = spaces.map(
      ({ name, outline, usableHeight }, index): SpaceType => ({
        id: toSpaceTypeId(ids[inventory.length + index]),
        name,
        outline,
        usableHeight,
      }),
    );
    const commands = addSpaceCommands(spaces, spaceTypes, groups);
    const draft = addSpaces(
      draftOf({
        ...project,
        importedSystems: [...project.importedSystems, ...systems],
        partLooks: { ...project.partLooks, ...partLooks },
        inventory: [
          ...project.inventory,
          ...inventory.map((item, index) => ({
            id: toInventoryItemId(ids[index]),
            ...item,
          })),
        ],
        groups: [...project.groups, ...groups],
        spaceTypes: [...project.spaceTypes, ...spaceTypes],
      }),
      commands,
      tools,
      usedIds,
    );
    if (!draft.ok) return draft;
    const added = draft.project.spaces.slice(project.spaces.length);
    const rules = requireImportedSystems(
      systems.map((system) => system.id),
      groups,
      added,
      idsAfter(tools, usedIds + commands.length * IDS_PER_SPACE),
    );
    return {
      ok: true,
      project: { ...draft.project, rules: [...draft.project.rules, ...rules] },
      refill: { kind: "spaces", spaceIds: added.map((space) => space.id) },
    };
  },
};
