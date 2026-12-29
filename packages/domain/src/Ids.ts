import { z } from "zod";

const nonEmptyId = z.string().min(1);

export const ProjectIdSchema = nonEmptyId.brand("ProjectId");
export type ProjectId = z.infer<typeof ProjectIdSchema>;
export const projectId = (value: string): ProjectId =>
  ProjectIdSchema.parse(value);

export const GroupIdSchema = nonEmptyId.brand("GroupId");
export type GroupId = z.infer<typeof GroupIdSchema>;
export const groupId = (value: string): GroupId => GroupIdSchema.parse(value);

export const SpaceIdSchema = nonEmptyId.brand("SpaceId");
export type SpaceId = z.infer<typeof SpaceIdSchema>;
export const spaceId = (value: string): SpaceId => SpaceIdSchema.parse(value);

export const SpaceTypeIdSchema = nonEmptyId.brand("SpaceTypeId");
export type SpaceTypeId = z.infer<typeof SpaceTypeIdSchema>;
export const spaceTypeId = (value: string): SpaceTypeId =>
  SpaceTypeIdSchema.parse(value);

export const AreaIdSchema = nonEmptyId.brand("AreaId");
export type AreaId = z.infer<typeof AreaIdSchema>;
export const areaId = (value: string): AreaId => AreaIdSchema.parse(value);

export const ObstructionIdSchema = nonEmptyId.brand("ObstructionId");
export type ObstructionId = z.infer<typeof ObstructionIdSchema>;
export const obstructionId = (value: string): ObstructionId =>
  ObstructionIdSchema.parse(value);

export const RuleIdSchema = nonEmptyId.brand("RuleId");
export type RuleId = z.infer<typeof RuleIdSchema>;
export const ruleId = (value: string): RuleId => RuleIdSchema.parse(value);

export const GridIdSchema = nonEmptyId.brand("GridId");
export type GridId = z.infer<typeof GridIdSchema>;
export const gridId = (value: string): GridId => GridIdSchema.parse(value);

export const GridInstallationIdSchema = nonEmptyId.brand("GridInstallationId");
export type GridInstallationId = z.infer<typeof GridInstallationIdSchema>;
export const gridInstallationId = (value: string): GridInstallationId =>
  GridInstallationIdSchema.parse(value);

export const SystemIdSchema = nonEmptyId.brand("SystemId");
export type SystemId = z.infer<typeof SystemIdSchema>;
export const systemId = (value: string): SystemId =>
  SystemIdSchema.parse(value);

export const PartIdSchema = nonEmptyId.brand("PartId");
export type PartId = z.infer<typeof PartIdSchema>;
export const partId = (value: string): PartId => PartIdSchema.parse(value);

export const PackIdSchema = nonEmptyId.brand("PackId");
export type PackId = z.infer<typeof PackIdSchema>;
export const packId = (value: string): PackId => PackIdSchema.parse(value);

export const InventoryItemIdSchema = nonEmptyId.brand("InventoryItemId");
export type InventoryItemId = z.infer<typeof InventoryItemIdSchema>;
export const inventoryItemId = (value: string): InventoryItemId =>
  InventoryItemIdSchema.parse(value);

export const PlacedPartIdSchema = nonEmptyId.brand("PlacedPartId");
export type PlacedPartId = z.infer<typeof PlacedPartIdSchema>;
export const placedPartId = (value: string): PlacedPartId =>
  PlacedPartIdSchema.parse(value);

export const PortIdSchema = nonEmptyId.brand("PortId");
export type PortId = z.infer<typeof PortIdSchema>;
export const portId = (value: string): PortId => PortIdSchema.parse(value);

export const ConnectionIdSchema = nonEmptyId.brand("ConnectionId");
export type ConnectionId = z.infer<typeof ConnectionIdSchema>;
export const connectionId = (value: string): ConnectionId =>
  ConnectionIdSchema.parse(value);

export const CableRouteIdSchema = nonEmptyId.brand("CableRouteId");
export type CableRouteId = z.infer<typeof CableRouteIdSchema>;
export const cableRouteId = (value: string): CableRouteId =>
  CableRouteIdSchema.parse(value);

export const DividerIdSchema = nonEmptyId.brand("DividerId");
export type DividerId = z.infer<typeof DividerIdSchema>;
export const dividerId = (value: string): DividerId =>
  DividerIdSchema.parse(value);

export const EventIdSchema = nonEmptyId.brand("EventId");
export type EventId = z.infer<typeof EventIdSchema>;
export const eventId = (value: string): EventId => EventIdSchema.parse(value);

export const KeepTogetherGroupIdSchema = nonEmptyId.brand(
  "KeepTogetherGroupId",
);
export type KeepTogetherGroupId = z.infer<typeof KeepTogetherGroupIdSchema>;
export const keepTogetherGroupId = (value: string): KeepTogetherGroupId =>
  KeepTogetherGroupIdSchema.parse(value);
