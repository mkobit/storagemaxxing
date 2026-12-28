# Tooling rules

## Tests

- One package: `bun test packages/<name>` from the repository root.
- Web unit tests: `bun --cwd apps/web test src`. A root `bun test` does not load the happy-dom setup that these tests need.
- Coverage gate: `bun run test:coverage`. `mise run check` and the CI `test` job run it. The threshold is for each file, in `bunfig.toml` and `apps/web/bunfig.toml`.
- Web end-to-end tests: `bun run test:e2e`. They use `Bun.WebView`, not Playwright.

## Servers

The screenshot, audit, story, and end-to-end commands start and stop their own server.
Do not start a server for them.

If you must start a server for a check, set a hard time limit and stop the full process group.
Child processes can keep a port or a pipe open and block the session.

- Shell: `timeout -k 5 60s <command>`.
- Bun: spawn with `detached: true` and an `AbortSignal.timeout`, then run `process.kill(-proc.pid, "SIGKILL")` in `finally`.

If all end-to-end tests fail at the same time, look for an old process on the port before you look for a regression.

## Dependencies and tool versions

- Use `bunx`, not `npx`.
- Pin a command-line tool that agents use, such as `modern-web-guidance`, in the root `devDependencies`. Then every agent gets the same version and no download is necessary.
- Keep `eslint-import-resolver-typescript`, although no file imports it. The `import-x` TypeScript preset in `eslint.config.ts` loads it by name.
- Keep `prettier-plugin-packagejson` in `.prettierrc`, although it is not a dependency. `bun fmt` has this plugin built in and uses it to sort the keys of `package.json`.
- A worktree in `.worktrees/` can load a package from the `node_modules` of the main checkout. A test that a dependency is not necessary must pass in CI, not only in a worktree.
- After you change a version in `.mise/config.toml`, run `mise lock` before `mise install`. The configuration uses locked mode.

## CI

- Before you rename or split a CI job, run `gh api repos/{owner}/{repo}/rules/branches/main` to get the required checks. The classic branch protection API returns 404 because this repository uses rulesets.
- After you change an action reference, update `.github/workflows/actions.lock`. See the [workflow guide](../.github/workflows/README.md).

## Stitch mockups

`.mcp.json` connects to Google Stitch, which makes UI mockups. It reads the key from the `STITCH_API_KEY` environment variable. Do not write the key in a file.

- Use Stitch only in an interactive session with the owner. Each prompt and each upload goes to Google, so show new content to the owner before you send it.
- Do not send personal data, keys, or code from this repository.
- A mockup is a sketch. The [user journeys](../docs/user-journeys.md) and the [domain model](../docs/domain-model.md) are the source of truth. If a mockup shows that they are wrong, change them first.
- Take the objects, their actions, and the boundaries in each prompt from the [feature map](../docs/feature-map.md). Name the feature sets that the screen shows and the ones that it must not show, because Stitch adds features that do not exist.
- Attach the [object guide](../docs/stitch/objects.md) to each prompt. The [Stitch files](../docs/stitch/README.md) explain how to update the copy in Stitch.
- Use example data with sizes and percentages that agree. Stitch copies wrong totals into each later version.
- Do not copy generated HTML or CSS into `apps/web`.
- The connection uses the `/mcp/v2` endpoint. It works with projects in the `DESIGN_V2` format. The project ID for the current mockups is on bead `sm-l9t3`.
- Send a design request with `conversation_send_message` and `waitForCompletion: false`, then read `conversation_list_messages`. A request can take minutes. Do not send it again after a timeout.
