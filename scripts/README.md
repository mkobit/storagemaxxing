# Scripts

## Overview

Repository maintenance, verification, and sandbox setup CLI scripts executed with Bun.
Each script enforces repository configuration parity or isolated Beads context initialization.

## Interface

- `[check-gitignore-eslint-parity.ts:top-level]` — CLI entrypoint; checks `.gitignore` directory entries against `eslint.config.ts` global ignores and exits `1` if any are unpaired.
- `[check-sbx-env.ts:top-level]` — CLI entrypoint; runs `checkKitSpec`, `checkFile`, `checkToolchainParity`, and `checkKitWithSbx`, exiting `1` if any returns `false`.
- `[check-sbx-env.ts:checkKitSpec]` — Validates `.sbx/kit/spec.yaml` (`schemaVersion: "3"`, `kind: mixin`, `displayName`, `dockerfile`, lifecycle hook), `.sbx/kit/Dockerfile` (`FROM scratch`), and `.sbx/kit/install.sh` (`sh -n`, no runtime `chrome-headless-shell` download).
- `[check-sbx-env.ts:checkFile]` — Validates `.sbx/sbxenv.yaml`, `.sbx/sbxenv.agy.yaml`, and `.sbx/sbxenv.claude.yaml`.
- `[check-sbx-env.ts:checkToolchainParity]` — Validates Bun and Beads toolchain parity across `.mise/config.toml`, `package.json`, and `.sbx/kit/install.sh`.
- `[check-sbx-env.ts:checkKitWithSbx]` — Runs `sbx kit validate .sbx/kit` when `sbx` and its kit builder are available (warns and returns `true` when unavailable in offline CI).
- `[setup-sbx-context.ts:top-level]` — CLI entrypoint; initializes an isolated `.sbx-task/beads-context-*` directory from `.sbx-task/issues.jsonl` and writes `.sbx-task/beads-context.env`.

## Invariants

- `[check-gitignore-eslint-parity.ts:top-level]` — Every directory-shaped `.gitignore` line (`/^([^#\s][^\n]*)\/$/`) must have its final path segment matched inside a string literal in the first `tseslint.config({ ignores: [...] })` block of `eslint.config.ts`.
- `[check-sbx-env.ts:checkKitSpec]` — `.sbx/kit/spec.yaml` must exist, parse as a YAML object, have a non-empty string `displayName`, set `schemaVersion` to `3` or `"3"`, set `kind: mixin`, reference `Dockerfile` ending in `FROM scratch`, and invoke `/opt/storagemaxxing/install.sh` with `WORKSPACE_DIR`.
- `[check-sbx-env.ts:FORBIDDEN_KEYS]` — `.sbx/sbxenv.yaml`, `.sbx/sbxenv.agy.yaml`, and `.sbx/sbxenv.claude.yaml` must not contain `secrets`, `bindings`, `registries`, `localWorkspaces`, or `ports`, must set `workspace.clone: false`, and must compose `personal-base`, `chromium-headless`, and `"./kit"` in order.
- `[check-sbx-env.ts:checkToolchainParity]` — `.mise/config.toml` `tools.bun` must equal `package.json` `packageManager` (without `bun@`) and `engines.bun`; `.mise/config.toml` must define `tools["github:gastownhall/beads"]`; `.sbx/kit/install.sh` must run `mise install` and must not run `mise use` or `bun@<digit>`/`beads@<digit>`.
- `[setup-sbx-context.ts:snapshot]` — `.sbx-task/issues.jsonl` must exist and be non-empty; ambient `BEADS_*` and `BD_*` environment variables are stripped before invoking `bd --sandbox` without `-C` so `BEADS_DIR` is not overridden.

## Side effects

- `[check-gitignore-eslint-parity.ts:top-level]` — Reads `.gitignore` and `eslint.config.ts`, writes report output to stdout, and calls `process.exit(1)` on unpaired entries.
- `[check-sbx-env.ts:checkKitWithSbx]` — Reads `.sbx/` files, `.mise/config.toml`, and `package.json`; executes `sh -n .sbx/kit/install.sh`, `command -v sbx`, `sbx kit builder status`, and `sbx kit validate .sbx/kit` via `execSync`; writes to stdout and stderr; and calls `process.exit(1)` on failure.
- `[setup-sbx-context.ts:top-level]` — Reads `.sbx-task/issues.jsonl`; creates `.sbx-task/`, `.sbx-task/beads-context-*`, and `.beads/` (`0o700`); writes `.beads/config.yaml`, `issues.jsonl`, `snapshot.json`, and `context.env`; spawns `bd --sandbox init` and `bd --sandbox import`; atomically renames `context.env` to `.sbx-task/beads-context.env`; and logs to stdout.

## Verification

- Run: `bun run check:sbx-env`
- Run: `bun run check:ignore-parity`
