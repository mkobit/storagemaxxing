# Bead rules

`.beads/PRIME.md` owns the steps to select, claim, close, and finish a bead.
This file owns the rules to create and maintain beads.

## Bead contract

An implementation bead must have:

- One `scope:` label for one package or for `apps/web`. Split work that has more than one scope.
- Work that fits in one pull request.
- An acceptance criterion that runs as a command, such as a test, lint, or typecheck command.

If a criterion searches for removed literals, such as hex colors:

- Make sure that each named file is imported. Put an unused file in a separate bead.
- List the literals that must stay, such as domain data and test fixtures.

If a bead cannot meet the contract, change its scope or add the `human` label.

## Create a bead

```bash
bd create "<title>" -t task -p 2 -l scope:packages/<name> --validate \
  --description "<context>" --acceptance "<command and expected result>" \
  --deps discovered-from:<id>
```

- `--validate` requires acceptance criteria for a task, feature, or bug. For a bug, it also requires a `## Steps to Reproduce` section in the description.
- Use `discovered-from` when you find the work during another bead.
- Before you create a bead with the `human` label, look for open beads that the same human action can resolve: `bd query "label=human AND label=domain:<area>"`. Combine them, because each bead can cost the user a separate trip to a settings page.

## Labels

- `scope:packages/<name>` or `scope:apps/web`: the code that changes. Use `scope:infra`, `scope:tooling`, or `scope:docs` for work outside the packages.
- `domain:<area>`: the subject, such as `ui`, `solver`, `product`, `architecture`, or `tooling`.
- `kind:research`: an investigation that changes no code. Put the result in a bead comment.
- `meta:beads-flow`: a change to the agent workflow. It does not need a `scope:` label.
- `human`: a decision or an action that only the user can do.
- `status:needs-design`, `status:needs-review`, `status:needs-spec`: the reason that work cannot start.

Do not use a `type:` label, because it repeats the issue type.

## Data and sync

- Dolt is the only sync channel. Do not commit `.beads/issues.jsonl`, which is an automatic local export.
- If more than one agent changes beads, do the changes that share a parent in sequence. A restarted agent must run `bd show <parent>` first, because the first agent can still be active and create duplicates.
- If a subagent stops at a usage limit, complete its work in the calling session. Do not wait for the limit to reset. Tell the user only if the partial result is inconsistent.

## Upgrade `bd`

Test the new version in a fresh clone with `bd bootstrap --yes` and `bd dolt pull`, as CI does.
An existing checkout already has a database, so it does not show bootstrap failures.
