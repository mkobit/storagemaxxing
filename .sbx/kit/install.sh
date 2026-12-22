#!/bin/sh
set -eu

: "${WORKSPACE_DIR:?The guest workspace directory is required}"
export PATH="/home/agent/.local/bin:/home/agent/.local/share/mise/shims:$PATH"
export MISE_YES=1

if [ ! -f "$WORKSPACE_DIR/.mise/config.toml" ]; then
  printf '%s\n' "Cannot install repository tools: $WORKSPACE_DIR/.mise/config.toml is missing" >&2
  exit 1
fi

cd "$WORKSPACE_DIR"
mise trust .mise/config.toml
mise install
mise reshim
mise exec -- bun --version
mise exec -- bd version
