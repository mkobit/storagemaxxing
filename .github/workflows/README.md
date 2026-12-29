# GitHub Actions workflows

## Overview

Workflows in this directory pin external GitHub Actions dependencies in [actions.lock](./actions.lock).
[verify-lockfile.yml](./verify-lockfile.yml) verifies lockfile pins on pull requests and pushes to `main` using `contents: read` permissions.
[Dependabot configuration](../dependabot.yml) schedules weekly `github-actions` updates in the `actions` group with a 21-day cooldown.

## Lint

[arbitre](https://arbitre.jdx.dev) checks the syntax, expressions, and shell scripts of the workflows.
`mise run check` and the CI `lint` job run it with the `correctness` profile from [arbitre.yaml](../arbitre.yaml):

```sh
mise run lint-workflows
```

It uses `shellcheck` for the shell scripts only if `shellcheck` is installed, so CI can report more than a local run.

## Secrets

`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` go only to the step that calls Cloudflare.

- The production deploy uses the `production` environment, and the preview sweep uses the `preview` environment. Only `main` can use them.
- The preview deploy and the preview teardown run for pull requests, so they use no environment now.
  Before you delete the repository secrets, create a `preview` environment with its own token and add `environment: preview` to these two jobs.
- A job that holds a token and needs no dependencies, such as the sweep or the teardown, does not run `bun install`.
- Each checkout sets `persist-credentials: false`, because no workflow pushes.

## Refresh and verification

Run these commands from the repository root with the `github/gh-actions-lock` `gh` extension installed.

Inspect workflows without modifying files:

```sh
gh actions-lock --no-fix
```

Update [actions.lock](./actions.lock) after adding or updating workflow action references:

```sh
gh actions-lock
```

Verify that [actions.lock](./actions.lock) matches all workflows and upstream commits without writing files:

```sh
gh actions-lock --verify
```
