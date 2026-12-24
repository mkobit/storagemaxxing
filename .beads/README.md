# Beads

This repository tracks its work in [beads](https://github.com/gastownhall/beads).

- The Dolt database is the source of truth. `bd dolt pull` and `bd dolt push` synchronize it through `refs/dolt/data` on the Git remote.
- `issues.jsonl` is an automatic local export. Do not commit it.
- In a fresh clone, run `bd bootstrap --yes`, then `bd dolt pull`.
- `PRIME.md` is the workflow that `bd prime` prints at the start of an agent session.
- [Bead rules](../agent_docs/beads-workflow.md) describe the bead contract and the labels.
