# domain/

## Responsibility

This package contains the immutable planning data model, discriminated unions, invariants, pure scope/rule resolution, project validation, project deltas, and the event history described in `docs/domain-model.md` and `docs/core-architecture.md`. It has no packing algorithms, no catalog data, no persistence, no React, and no browser APIs.

## Rules

- `Surface.groupId` is the only record of group membership. A surface without it is in no group, and no group rule applies to it.
- Hard and soft `allowedSystems` rules resolve separately. A soft rule sets only the order to try systems. With the same kind, strength, and scope, the later rule wins.
- A `keepAtLeast` count is a total for the surfaces of the rule scope.
- A `ProjectSlice` holds only the changed entities, by ID; `null` means that the entity does not exist on that side. Use `diffProjects` to make a delta.
- `validateProject` reports problems and does not repair data. `diffProjects` needs unique IDs.

## Type Ownership

```ts-exports
AllowedSystemsRuleSchema
Area
AreaId
AreaIdSchema
AreaSchema
AreaScopeSchema
CableHop
CableHopSchema
CableRoute
CableRouteId
CableRouteIdSchema
CableRouteSchema
CatalogPlacement
CatalogPlacementSchema
ConflictReason
ConflictReasonSchema
Connection
ConnectionId
ConnectionIdSchema
ConnectionSchema
Constraint
ConstraintEffect
ConstraintEffectSchema
ConstraintId
ConstraintIdSchema
ConstraintRule
ConstraintRuleSchema
ConstraintSchema
ConstraintStrength
ConstraintStrengthSchema
ConstraintTarget
CustomPlacement
CustomPlacementSchema
DEFAULT_PLACEMENT_CONSTRAINTS
DisplayUnit
DisplayUnitSchema
DividerId
DividerIdSchema
DividerSegment
DividerSegmentSchema
EMPTY_HISTORY
Event
EventDeltaSchema
EventId
EventIdSchema
EventSchema
GAP_REASON_PRECEDENCE
Gap
GapReason
GapReasonSchema
GapSchema
GridId
GridIdSchema
GridInstallation
GridInstallationId
GridInstallationIdSchema
GridInstallationSchema
Group
GroupId
GroupIdSchema
GroupSchema
GroupScopeSchema
HexColor
HexColorSchema
KeepAtLeastConstraint
KeepAtLeastRuleSchema
KeepTogetherConstraint
KeepTogetherConstraintSchema
KeepTogetherGroupId
KeepTogetherGroupIdSchema
Layout
LayoutSchema
MAX_HISTORY_EVENTS
Obstruction
ObstructionId
ObstructionIdSchema
ObstructionSchema
OriginSchema
ParamValue
ParamValueSchema
PartColor
PartColorSchema
PartId
PartIdSchema
PartLinkSchema
PartLinks
PartLinksSchema
Placement
PlacementConstraints
PlacementConstraintsSchema
PlacementId
PlacementIdSchema
PlacementOrigin
PlacementSchema
PlanHistory
PortId
PortIdSchema
PortRef
PortRefSchema
PrintBedSplitStrategy
PrintBedSplitStrategySchema
Project
ProjectId
ProjectIdSchema
ProjectIssue
ProjectSchema
ProjectScopeSchema
ProjectSlice
ProjectSliceSchema
RotationQuarterTurns
RotationQuarterTurnsSchema
SCOPE_PRECEDENCE
Scope
ScopeContext
ScopeKind
ScopeSchema
SizeColor
SizeColorSchema
SnapshotDelta
Surface
SurfaceChange
SurfaceEffect
SurfaceEffectSchema
SurfaceId
SurfaceIdSchema
SurfaceKind
SurfaceKindSchema
SurfaceSchema
SurfaceScopeSchema
SurfaceShape
SurfaceShapeId
SurfaceShapeIdSchema
SurfaceShapeSchema
SystemId
SystemIdSchema
UmPoint
UmPointSchema
appendEvent
applyProjectSlice
areaId
areaScope
cableRouteId
capHistory
connectionId
constraintId
createEmptyLayout
createEmptyProject
createPartColor
createSizeColor
createUmPoint
customPlacementFootprint
diffProjects
dividerId
eventId
findSurfaceScopeContext
gapReasonRank
getHolderClearanceZone
gridId
gridInstallationId
groupId
groupScope
hasScopeTarget
hasUniqueEventIds
isCatalogPlacement
isCursorInRange
isCustomPlacement
isGridKeptOnRefill
isKeptOnRefill
isSameData
isSystemAllowed
isValidCableRoute
isValidDividerSegment
isWastedGap
keepTogetherGroupId
listKeepAtLeastTotals
listScopeSurfaces
obstructionId
orderSystemsByPreference
partId
placementId
portId
projectId
projectScope
resolveAllowedSystems
resolveEffectiveConstraints
resolveGapPrecedence
resolveNearestScoped
resolvePreferredSystems
scopeMatchesContext
scopeRank
surfaceId
surfaceScope
surfaceShapeId
systemId
validateProject
```

## Import Rules

- **May import from**: `geometry/`
- **Must not import from**: `project-file/`, `catalog/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser APIs, no throwing, no loops, no barrel `index.ts`.
