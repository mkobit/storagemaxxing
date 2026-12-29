# domain/

## Responsibility

This package contains the immutable planning data model, discriminated unions, invariants, pure scope/rule resolution, the schemas of a system, a part, and a pack, the inventory and its counts, project validation, project deltas, and the event history described in `docs/domain-model.md` and `docs/core-architecture.md`. It has no packing algorithms, no built-in catalog data, no persistence, no React, and no browser APIs.

## Rules

- `Space.groupId` is the only record of group membership. A space without it is in no group, and no group rule applies to it.
- Hard and soft `allowedSystems` rules resolve separately. A soft rule sets only the order to try systems. With the same kind, strength, and scope, the later rule wins.
- A zone has no kind. Its rules make the difference: a maximum height of 0 is a blocked zone. All maximum heights apply together. "Systems" and "leave open" are one choice, and the nearest scope wins.
- A `LayoutGrid` is one use of a grid, and its optional `Base` is a placed part without a position of its own. The base goes where the grid goes. A grid without a base only aligns the parts. `baseChoice` is the decision of the user about the base. It says nothing about why a base is not there now.
- A part on a grid saves the cell and the rotation relative to that grid. Only a loose part saves a position on the space. Use `gridFrame.ts` to go from cells to the space and back, and do not calculate it in another place.
- The cells of a grid are rectangles that do not overlap. Blocked cells are left out.
- `listZoneConflicts` finds two zones with a choice rule that partly overlap. A zone outside its space is not a validation problem; `packages/fill` reports it.
- A `keepAtLeast` count is a total for the spaces of the rule scope, or a count for each of them (`per`). The schema refuses `per: "space"` for a space or a zone. All quantity rules apply, also two rules of one scope.
- A `ProjectSlice` holds only the changed entities, by ID; `null` means that the entity does not exist on that side. Use `diffProjects` to make a delta.
- An imported ID starts with `import:`, and `ImportedSystemSchema` requires it. No built-in ID starts with it, so an import cannot replace built-in data. Make these IDs with `importedSystemId`, `importedPartId`, and `importedPackId`.
- A size of an imported part is `listing` or `measured`. The schema refuses `verified`.
- `ImportContents` is what an import document adds to a project. `project-file` makes it and `commands` applies it, because these two packages cannot import each other. `IMPORT_LIMITS` has its limits.
- `listPartCounts` gives the count, used, and left number of each part in the inventory. A base counts as one part. A part that is not in its result has no limit.
- A link of a catalog entry can come from a shared link, so each one is `http` or `https`.
- `validateProject` reports problems and does not repair data. `diffProjects` needs unique IDs.

## Type Ownership

```ts-exports
AllowedSystemsContentSchema
Attribution
AttributionSchema
Base
BasePart
BasePartSchema
CableHop
CableHopSchema
CableRoute
CableRouteId
CableRouteIdSchema
CableRouteSchema
CatalogLink
CatalogLinkSchema
CatalogPlacedPart
CatalogPlacedPartSchema
CatalogPrice
CatalogPriceSchema
cellBounds
CellRect
cellsAt
CellSchema
CellSize
CellSizeSchema
cellsToRect
ChannelPart
ChannelPartSchema
ConflictReason
ConflictReasonSchema
Connection
ConnectionId
ConnectionIdSchema
ConnectionSchema
IMPORT_LIMITS
ImportContents
ImportContentsSchema
gridRects
LayoutGrid
LayoutGridId
layoutGridId
LayoutGridIdSchema
LayoutGridSchema
listSpaceParts
MaxHeightRule
Mount
MountSchema
PlacedMount
PlacedMountSchema
rectOfCells
Rule
ConstraintEffect
ConstraintEffectSchema
RuleId
RuleIdSchema
RuleContent
RuleContentSchema
RuleSchema
RuleStrength
RuleStrengthSchema
ConstraintTarget
ContainerPart
ContainerPartSchema
CustomPlacedPart
CustomPlacedPartSchema
DEFAULT_PLACED_PART_SETTINGS
DimensionEvidence
DimensionEvidenceSchema
DisplayUnit
DisplayUnitSchema
DividerId
DividerIdSchema
DividerPart
DividerPartSchema
DividerSegment
DividerSegmentSchema
EMPTY_HISTORY
Event
EventDeltaSchema
EventId
EventIdSchema
EventSchema
EvidenceStatus
EvidenceStatusSchema
FixedPosition
GAP_REASON_PRECEDENCE
Gap
GapReason
GapReasonSchema
GapSchema
GridId
GridIdSchema
Group
GroupId
GroupIdSchema
GroupSchema
GroupScopeSchema
HardwareItem
HardwareItemSchema
HardwareRule
HardwareRuleSchema
HexColor
HexColorSchema
HolderPart
HolderPartSchema
ImportUse
ImportedPart
ImportedSystem
ImportedSystemSchema
InventoryCountSchema
InventoryItem
InventoryItemId
InventoryItemIdSchema
InventoryItemSchema
InventoryType
InventoryTypeSchema
KeepAtLeastRule
KeepAtLeastContentSchema
KeepTogetherSetting
KeepTogetherSettingSchema
KeepTogetherGroupId
KeepTogetherGroupIdSchema
Layout
LayoutSchema
MAX_COUNT
MAX_HISTORY_EVENTS
MissingImportIssue
NonNegativeLengthSchema
OriginSchema
Pack
PackId
PackIdSchema
PackSchema
ParamSpec
ParamSpecSchema
ParamSpecs
ParamSpecsSchema
ParamValue
ParamValueSchema
Part
PartColor
PartColorSchema
PartCount
PartId
PartIdSchema
PartLinkSchema
PartLinks
PartLinksSchema
PartLook
PartLookSchema
PartLooks
PartLooksSchema
PartSchema
PlacedPart
PlacedPartSettings
PlacedPartSettingsSchema
PlacedPartId
PlacedPartIdSchema
PlacedPartOrigin
PlacedPartSchema
PlanHistory
PortId
PortIdSchema
PortRef
PortRefSchema
PositiveLengthSchema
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
Space
SpaceChange
SpaceEffect
SpaceEffectSchema
SpaceId
SpaceIdSchema
SpaceKind
SpaceKindSchema
SpaceSchema
SpaceScopeSchema
SpaceType
SpaceTypeId
SpaceTypeIdSchema
SpaceTypeSchema
System
SystemId
SystemIdSchema
SystemSchema
UmPoint
UmPointSchema
withGridRects
Zone
ZoneId
ZoneIdSchema
ZoneSchema
ZoneScopeSchema
appendEvent
applyProjectSlice
cableRouteId
canBeSoft
canCountHere
capHistory
catalogEntryShape
connectionId
hasHeightLimit
hasOnlyHeightLimit
listMaxHeights
listZoneConflicts
nearestZonesFirst
resolveHardChoice
ruleId
createEmptyLayout
createEmptyProject
createPartColor
createSizeColor
createUmPoint
diffProjects
dividerId
drawerBins
eventId
findSpaceScopeContext
gapReasonRank
getHolderClearanceZone
gridId
groupId
groupScope
hasScopeTarget
hasUniqueEventIds
importedPackId
importedPartId
importedSystemId
importedSystemOf
inventoryItemId
isCatalogPlacedPart
isCursorInRange
isCustomPlacedPart
isIdInSystem
isImportedId
isKeptOnRefill
isSameData
isSystemAllowed
isValidCableRoute
isValidDividerSegment
isWastedGap
keepTogetherGroupId
listImportUses
listKeepAtLeastTotals
listPartCounts
listScopeSpaces
missingImportIssues
orderSystemsByPreference
packId
partId
placedPartId
placedPartLook
portId
projectId
projectScope
resolveAllowedSystems
resolveEffectiveRules
resolveGapPrecedence
resolveNearestScoped
resolvePreferredSystems
scopeMatchesContext
scopeRank
spaceId
spaceScope
spaceTypeId
systemId
validateProject
zoneId
zoneScope
```

## Import Rules

- **May import from**: `geometry/`
- **Must not import from**: `catalog/`, `project-file/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser APIs, no throwing, no loops, no barrel `index.ts`.
