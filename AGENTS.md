# Storagemaxxing

Storagemaxxing is a browser app that shows how storage bins fit in drawers and cabinets before the user buys or prints them.
It is a small CAD tool, similar to a Fusion sketch: **space** primitives (drawer, zone, grid, base) and **constraint** primitives (rules, inventory counts, pinned parts).
The user describes a space and what they have or want: a grid system such as Gridfinity, or a limited set such as a store pack of 25 bins.
The app arranges the parts inside the constraints, shows them to scale with what is left over, and gives a bill of materials.
The code is a Bun monorepo: pure TypeScript packages in `packages/`, and one React app in `apps/web`.

## Rules for every task

- Track all work in beads (`bd`). Do not use Markdown task lists or another tracker.
- If the output of `bd prime` is not in your context, run `bd prime` before you claim a bead, commit, or finish. It gives the bead workflow. If `bd` is not on `PATH`, use `mise exec -- bd`.
- `main` is protected and rejects a direct push, also for a small documentation change. Commit on a topic branch, push the branch, and open a pull request against `main`. Work is complete only when the pull request is open. A delegated agent follows its assignment about who commits and publishes.
- Do not run `bd setup` for any agent, also when it reports missing or stale instructions. It adds generated text that tells agents to push directly to `main`.
- Before any UI work, use the `modern-web-guidance` skill. UI work is each change to markup, CSS, or client behavior in `apps/web`.
- Current focus: make one use case work end to end. The user models or imports a flat space (drawer, counter surface) in 2D and compares organizer systems. Depth limits what fits; there is no stacking.
- Do not start constraint solver work (`theme:solver`) or 3D work (`theme:3d`) until a human asks for it.
- Ask the user before you file an issue or a comment in a repository that this project does not own.
- Change files only in this repository. Put worktrees in `.worktrees/`.

Run `mise run check` before you open a pull request.
Run `bun run check:ui` also when you change `apps/web`.
CI also runs `bunx knip` and `bun run check:ignore-parity`.

## Read before you start

Some agents do not load these files automatically.
Read each file that applies to your task.

- Before you edit in `apps/web`: [web app guide](apps/web/AGENTS.md).
- Before you edit in `packages/<name>/src`: the `AGENTS.md` file in that directory and [engineering rules](agent_docs/engineering-rails.md).
- Before you design, plan, or change a feature, a type, or a screen: [the idea and what happens when a constraint breaks](docs/domain-model.md#the-idea), and the [user journeys](docs/user-journeys.md).
- Before you plan or split a feature, decide which package or screen owns a function, or write a Stitch prompt: [feature map](docs/feature-map.md).
- Before you create, split, or label a bead, or upgrade `bd`: [bead rules](agent_docs/beads-workflow.md).
- Before you start a server, change dependencies or tool versions, or change CI: [tooling rules](agent_docs/tooling-patterns.md).
- Before you use a Docker sandbox (SBX): [sandbox guide](.sbx/README.md).
