# project-file/

## Responsibility

This package reads and writes plans: the versioned save file, the share-link payload, the import of a plan into a set of saved projects, and the import document. It contains pure functions only. It does no storage I/O and does not read or write the browser location.

## Rules

- A save file is `{ schemaVersion, plan, events, cursor }`. A load reads `plan` as saved and never replays `events`.
- `cursor` is the number of events that are applied to the plan, from `0` to `events.length`.
- The history type, its cursor, and the limit of 200 events are in `domain/`.
- `parseSaveFile` loads an inconsistent plan and returns the `issues` of `validateProject`, so that a saved plan stays reachable. The share functions refuse an inconsistent plan with `inconsistent-plan` and the issues.
- An unknown field is a failed read, so that the next save cannot lose data. A change to the domain schemas needs a new `schemaVersion` and a migration step.
- A share payload is `1.<base64url>` of deflated JSON `{ schemaVersion, plan }`.
- `readImportDocument` reads an import document (see `docs/core-architecture.md`) that a paste, a file, or a tool gives. Its text is not trusted. One problem refuses the complete document, and each error has a path and a reason that tells how to correct it.
- The import document is a format of its own, with its own version. It does not use the schemas of the save file, so a change of the domain does not change it.
- `fflate` does the compression. It is synchronous, has no dependencies, gives the same bytes on each platform, and can inflate into a buffer of fixed size. `CompressionStream` is asynchronous and its output depends on the browser.

## Type Ownership

```ts-exports
CURRENT_SCHEMA_VERSION
HistoryDropReason
HistoryStatus
ImportChoice
ImportDocument
ImportDocumentError
ImportDocumentResult
ImportHeaderSchema
ImportMatch
ImportOption
ImportResult
JsonParseResult
JsonRecord
PlanDocumentResult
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
checkDocument
decodeSharePayload
encodeSharePayload
importDocumentSchema
isJsonRecord
listImportOptions
migrateDocument
parseJson
parseSaveFile
readImportDocument
readPlanDocument
readStrict
serializeSaveFile
```

## Import Rules

- **May import from**: `geometry/`, `domain/`
- **Must not import from**: `catalog/`, `fill/`, `bom/`, `commands/`, `assembly/`, `packer/`, `store/`, `web/`
- **Other rules**: Strictly functional and immutable. No React, no browser storage or location APIs, no thrown errors, no barrel `index.ts`.
