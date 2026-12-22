# Guest toolchain and Beads context

The SBX environments compose three v3 mixin layers:

1. `personal-base` (`~/.local/share/sbx-kits/personal-base`): pre-stages `mise`, `chezmoi`, and base OS tools at image build time.
2. `chromium-headless` (`~/.local/share/sbx-kits/chromium-headless`): pre-stages `chrome-headless-shell` at image build time, sets `BUN_CHROME_PATH`, and installs Chromium shared libraries, fonts, and Xvfb.
3. `./kit` (`.sbx/kit/`): thin project mixin that runs `mise trust .mise/config.toml` and `mise install` in the mounted task worktree.

The committed `.mise/config.toml` and `.mise/mise.lock` select Bun and Beads versions.
Because `chromium-headless` stages `chrome-headless-shell` at build time, `Bun.WebView` runs without downloading a browser at runtime.

The host coordinator owns claims, tracker updates, Git operations, review, and publication.
A guest reads task context with `bd --sandbox --readonly show <id>`.
These flags do not provide access to a database that is outside the mount.
A worktree `.git` pointer to an unmounted host common directory also does not provide tracker access.
Do not mount host credentials or tracker directories to work around this boundary.

When direct access is unavailable, the host coordinator can provide an issue export at `.sbx-task/issues.jsonl` and the assigned issue text at `.sbx-task/context.txt`.
Use the text snapshot to establish the contract before setup.
Only when the coordinator authorizes a disposable context database, run these commands from the guest worktree root:

```bash
mise install
bun scripts/setup-sbx-context.ts
. .sbx-task/beads-context.env
bd --sandbox --readonly show sm-3dfw
bun run check:sbx-env
```

The script uses the installed Beads CLI to initialize and import into a new `.sbx-task/beads-context-*/.beads` directory.
It does not initialize or import into the checkout's `.beads` directory.
It clears inherited Beads backend routing for setup and records the export path, modification time, SHA-256 digest, and setup time in `snapshot.json` beside the context database.
It publishes `beads-context.env` only after a successful import.
Source this file in every shell that needs context access.
Do not add `bd -C`: Beads 1.3.1 uses that flag to select a workspace and overrides `BEADS_DIR`.
Always include `--sandbox --readonly` on guest reads.
The snapshot database has no host remote and is not project state.
The flags are a command contract, not an access control boundary against arbitrary guest writes.
Do not claim, update, close, or sync issues from this database.

To refresh, the host coordinator must produce a new full export from the authoritative tracker and replace `.sbx-task/issues.jsonl` only after export succeeds.
The guest then reruns the setup script and sources the new environment file.
Each setup creates a new database, so removed issues and older local rows cannot survive a refresh.
A failed refresh leaves the previous environment file intact.
Report the snapshot digest and time in the handoff, and ask the host coordinator to check current issue state before publication.
Do not export the guest database back to the host tracker.

Run `bun run check:sbx-env` for the focused tooling tests and static checks.
When the SBX CLI and kit builder are available, this command also runs `sbx kit validate .sbx/kit` to validate the v3 source mixin.
In CI without a running `sandboxd` daemon, static checks verify the v3 kit spec, `FROM scratch` Dockerfile, shell syntax, layered environment composition, and toolchain parity.
The CLI version is pinned in `.mise/config.sbx.toml` and locked in `.mise/mise.sbx.lock`.
Only `MISE_ENV=sbx` loads this pin, so the default environment does not replace the host CLI.
To update the pin, change the version, then run `MISE_ENV=sbx mise lock "github:docker/sbx-releases" --platform linux-x64,linux-arm64,macos-arm64`.
Environment files receive static checks for YAML, workspace mounting, layered kit references, and forbidden tracked settings.
CI does not sign in to Docker, start a daemon, or provision or execute a sandbox.
Local worker execution remains available through `bun run sbx:plan` and `bun run sbx:test:e2e`, with the normal host authentication and runtime prerequisites.
Run `mise run check` directly inside an existing guest.
Do not create another SBX environment from inside it.
