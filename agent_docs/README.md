# Agent docs (`agent_docs`)

## Overview

Agent rules that apply only to some tasks.
Root `AGENTS.md` tells the agent when to read each file.

## Interface

- `beads-workflow.md` — Bead contract, creation, labels, sync, and `bd` upgrades.
- `engineering-rails.md` — Engineering rules that ESLint and TypeScript do not enforce.
- `tooling-patterns.md` — Test commands, server limits, tool versions, and CI checks.

## Invariants

- Root `AGENTS.md` contains the rules that every session needs. Do not move them to an `@` import: Codex does not expand imports, and Antigravity changes `@file` to a path.
- Do not add `CLAUDE.md` or `GEMINI.md`. Claude Code reads `AGENTS.md`, and `.gemini/settings.json` sets Gemini CLI to read it.
- `.beads/PRIME.md` contains the bead workflow. A `SessionStart` hook runs `bd prime` for Claude Code (`.claude/settings.json`), Codex (`.codex/hooks.json`), and Gemini CLI (`.gemini/settings.json`). Antigravity has no hook for it and uses the instruction in `AGENTS.md`.
- Keep the output of `bd prime` below 7,000 bytes. Claude Code replaces hook output of more than 10,000 characters with a short preview, and Codex does the same at approximately 2,500 tokens. `prime.max-memory-chars` in `.beads/config.yaml` limits the memories.

## Side effects

- None; static Markdown guidance.

## Verification

- Run: `bun run format:check`
- Run: `bd prime | wc -c`
