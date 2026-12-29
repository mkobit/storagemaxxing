import {
  ruleId as toRuleId,
  zoneId as toZoneId,
} from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { Rule } from "@storagemaxxing/domain/Rules";
import { zoneScope } from "@storagemaxxing/domain/Scope";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { createRect } from "@storagemaxxing/geometry/Outline";
import {
  outlineSpan,
  placeOutline,
} from "@storagemaxxing/geometry/OutlineEdit";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { findSpace, updateSpace } from "./editProject";
import { editZone, replaceZone, withoutZoneRules } from "./editZone";
import { unknownTarget } from "./PlanFailure";
import { refuseRule } from "./refuseRule";

export const zoneHandlers: Pick<
  CommandHandlers,
  "addZone" | "moveZone" | "resizeZone" | "renameZone" | "removeZone"
> = {
  addZone: (project, command, { catalog, newIds }) => {
    const { spaceId, name, position, width, depth, rules = [] } = command;
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    const [id, ...ruleIds] = newIds(1 + rules.length);
    const zone: Zone = {
      id: toZoneId(id),
      name,
      outline: createRect(position.x, position.y, width, depth),
    };
    const added = rules.map((rule, index): Rule => ({
      ...rule,
      id: toRuleId(ruleIds[index]),
      scope: zoneScope(spaceId, zone.id),
    }));
    const next: Project = {
      ...updateSpace(project, spaceId, (space) => ({
        ...space,
        zones: [...space.zones, zone],
      })),
      rules: [...project.rules, ...added],
    };
    return (
      added
        .map((rule) => refuseRule(next, rule, catalog))
        .find((refusal) => refusal !== null) ?? draftOf(next)
    );
  },

  /** Other zones stay, also the zones inside this zone. */
  moveZone: (project, command) =>
    editZone(project, command, (space, zone) =>
      replaceZone(project, space, zone, [
        { ...zone, outline: placeOutline(zone.outline, command.position) },
      ]),
    ),

  /** The front left corner stays. */
  resizeZone: (project, command) =>
    editZone(project, command, (space, zone) =>
      replaceZone(project, space, zone, [
        {
          ...zone,
          outline: createRect(
            outlineSpan(zone.outline, "x").from,
            outlineSpan(zone.outline, "y").from,
            command.width,
            command.depth,
          ),
        },
      ]),
    ),

  renameZone: (project, command) =>
    editZone(project, command, (space, zone) =>
      replaceZone(project, space, zone, [{ ...zone, name: command.name }]),
    ),

  /** The rules of the zone go away. Zones inside it stay. */
  removeZone: (project, command) =>
    editZone(project, command, (space, zone) =>
      replaceZone(
        withoutZoneRules(project, space.id, zone.id),
        space,
        zone,
        [],
      ),
    ),
};
