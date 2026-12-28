# store/

## Responsibility

This package has two layers until the cutover.

- The new layer saves plans, holds the open plan, and gives the calculated views. It wraps `commands/`, `project-file/`, `fill/`, and `bom/`. The entry points are `PlanStore.ts`, `IndexedDbPlanStorage.ts`, `planEnvironment.ts`, and `planViews.ts`.
- The old layer (`useStore.ts`, `StoreTypes.ts`, `StoreHelpers.ts`, `layoutSelectors.ts`, `solverActions.ts`, `SketchSerialization.ts`, `ToolMode.ts`) is the state of the current app. Do not use it in the new layer.

## Rules for the new layer

- Only `planDatabase.ts` and `IndexedDbPlanStorage.ts` use IndexedDB. The database is `storagemaxxing-plans`. Never open `storagemaxxing-db`, which belongs to the old app.
- One save is one transaction. It writes the plan record, the new event records, and the deletion of old event records. It does not write events that are saved.
- A saved event is found by object identity. Do not copy the events of an open plan, because each copy is written again.
- A save compares the revision, the schema version, and the plan text in the database with the last known save. If they are different, it writes nothing and returns a typed failure. Thus a newer save and an unreadable plan are never overwritten.
- `project-file/` decides if a saved plan is valid. Add a migration there, and not here. After a migration, the next save writes all events again.
- The storage and the actions do not throw or reject. Each failure has a `reason`.
- Random IDs and the clock come only from `PlanEnvironment`.
- Never save a BOM, a gap, a conflict, or a comparison. `resultCache.ts` keeps recent results in memory.

## Type Ownership

```ts-exports
AppState
CloseResult
CommandOutcome
ComparableStorageSystem
CreateResult
EmptyStrategyReason
ExportResult
ImportHistoryStatus
ImportOutcome
ImportReadFailure
ImportSource
ImportTarget
IncomingPlan
IndexedDbApi
LayoutInputs
LayoutResolution
ListResult
ListedProject
LoadResult
LoadedPlan
NavigationOutcome
OpenProject
OpenResult
PlanEnvironment
PlanParts
PlanRecord
PlanSession
PlanState
PlanStorage
PlanStore
PlanStoreParts
PlanTransaction
PlanViewOptions
PlanViews
PlanWrite
PrepareResult
PreparedImport
RemoveResult
SaveFailure
SaveRequest
SaveResult
SaveStatus
SavedPlan
Sketch
SolverRunState
SolverWorkerEvent
SpaceInputs
StorageFailure
StoreState
ToolMode
UNSAVED
UnreadablePlan
ViewScope
allDone
applySolverEventInState
applyStrategyInState
browserPlanEnvironment
buildAutoFillConstraints
buildShareableUrl
cacheByProject
clearObstaclesInState
clearSolverStateInState
createIndexedDbPlanStorage
createPlanSession
createPlanStore
createPlanViews
createTaskQueue
describeImport
explainEmptyStrategy
extractActiveSpaceSketch
importNow
initialState
isBinInstallationAllowed
isSameSave
openPlanOf
parsePlanRecord
parseSketch
parseSketchFromUrl
prepareNow
preparePlanWrite
readImport
readListedProject
readSavedPlan
removeConstraintFromState
resolveImport
resultOf
selectActiveSolverRun
selectOptionsModeStrategies
selectPackedLayout
selectPackingResultsBySpace
selectSolverRun
serializeSketch
setTemplateBackClearanceInState
setTemplateDrillableInState
setTemplateMaxWeightLbsInState
setTemplateRailPresentInState
startSolverRunInState
updateConstraintInState
updateSpaceInState
useStore
withPlanDatabase
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`, `project-file/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`
- **Must not import from**: `web/`
- **Other rules**: No React in the new layer. Do not expose `set` or mutate functions directly to the UI. Define explicit actions (commands) for all state changes. Keep selectors fast.
