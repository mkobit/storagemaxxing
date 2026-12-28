# project-file/

## Responsibility

This package reads and writes plans: the versioned save file, the share-link payload, and the import of a plan into a set of saved projects. It contains pure functions only. It does no storage I/O and does not read or write the browser location.

## Rules

- A save file is `{ schemaVersion, plan, events, cursor }`. A load reads `plan` as saved and never replays `events`.
- `cursor` is the number of events that are applied to the plan, from `0` to `events.length`.
- The history keeps at most 200 events. The oldest applied events go first. If the cursor is less than the number of events to drop, the rest goes from the newest end.
- An unknown field is a failed read, so that the next save cannot lose data. A change to the domain schemas needs a new `schemaVersion` and a migration step.
- A share payload is `1.<base64url>` of deflated JSON `{ schemaVersion, plan }`.
- `fflate` does the compression. It is synchronous, has no dependencies, gives the same bytes on each platform, and can inflate into a buffer of fixed size. `CompressionStream` is asynchronous and its output depends on the browser.

## Type Ownership

```ts-exports
CURRENT_SCHEMA_VERSION
EMPTY_HISTORY
HistoryDropReason
HistoryStatus
ImportChoice
ImportMatch
ImportOption
ImportResult
JsonParseResult
JsonRecord
MAX_HISTORY_EVENTS
PlanDocumentResult
PlanHistory
PlanReadError
SaveFileLoadResult
SaveFileWriteError
SaveFileWriteResult
SaveMigration
ShareDecodeError
ShareDecodeResult
ShareEncodeResult
applyImport
base64UrlToBytes
bytesToBase64Url
canonicalJson
capHistory
decodeSharePayload
encodeSharePayload
hasUniqueEventIds
isCursorInRange
isJsonRecord
listImportOptions
migrateDocument
parseJson
parseSaveFile
readPlanDocument
readStrict
serializeSaveFile
```

## Import Rules

- **May import from**: `geometry/`, `domain/`, `catalog/`
- **Must not import from**: `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Import only from `geometry/` and `domain/`. The linear lint order permits `catalog/`, but the architecture does not. Strictly functional and immutable. No React, no browser storage or location APIs, no thrown errors, no barrel `index.ts`.
