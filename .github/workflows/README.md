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

`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` go only to the steps that call Cloudflare.
They are secrets of two environments that only `main` can use.

- The `production` token is Editor on the `storagemaxxing` Worker only.
- The `preview` token is Editor on the `storagemaxxing-preview` Worker only.

A pull request build has no secrets. It uploads the built site as the `preview-site` artifact.
`preview.yml` runs from `main`, downloads the artifact, and deploys it as the [Cloudflare Preview](https://developers.cloudflare.com/workers/previews/) `pr-N` of `storagemaxxing-preview`.
It never checks out or runs pull request code.
It deploys your own pull requests, and other pull requests that have the `preview-approved` label.
Add the label after the last push. A later push needs the label again (remove it, then add it).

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
