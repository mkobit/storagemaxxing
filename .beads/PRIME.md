# Beads workflow

1. **Select.** Run `bd ready`. A ready bead can describe work that is already complete, so search the code and merged pull requests first. Before you resume a bead, read its comments and run `gh pr list --head <branch>`.
2. **Check the contract.** Do not claim an implementation bead unless it has one `scope:` label and acceptance criteria that you can run as a command. Correct the bead first, or flag it for a human. `agent_docs/beads-workflow.md` has the full contract.
3. **Claim.** Run `bd update <id> --claim`, then create a topic branch before the first edit. Change files only for a bead that you own.
4. **Implement.** Make one commit for each bead: `task(<id>): <description>`. If the work of two beads cannot be separated, use one commit that names both.
5. **Close.** When the acceptance command passes, commit, then run `bd close <id> --reason "<result>"`. If you cannot finish, leave the bead open with a comment that says where you stopped.
6. **Finish.** Create beads for the remaining work. Run `bd lint`, then `bd dolt push`. The required CI `lint` job checks the pushed beads, so an incomplete bead blocks every pull request. Then push the branch and open a pull request, as `AGENTS.md` requires.

## Stop for a human

- For a decision: `bd update <id> --add-label human`. `bd human <id>` does not flag a bead.
- For a design that needs a review: set the status to `blocked`, add the label `status:needs-review`, and stop.

## Command traps

- `bd dep add A B` means that A depends on B. `bd create --deps blocks:X` makes the new bead block X. Run `bd dep tree <id>` after you add a dependency.
- Read plain `bd` output. Do not pipe it into a script in an interactive session, because that causes permission prompts.
- If `bd` is missing or is the wrong version, use `mise exec -- bd`.

## Record what you learn

- If a change to this repository can prevent a problem, make the change in the file that owns the rule, or create a bead with the label `meta:beads-flow`.
- Use `bd remember` only for a short fact that has no owner file and that later sessions need. Every session loads all memories and the total size has a limit. Do not save session logs, completed work, or facts that the code shows.
