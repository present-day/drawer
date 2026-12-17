#!/bin/bash
# Packs this repo and the other four packages, and installs the tarballs here.
# KIT_ROOT is the folder that holds the other checkouts; by default, the one
# this repo is in.
set -euo pipefail
cd "$(dirname "$0")"
root=$(cd "${KIT_ROOT:-../../..}" && pwd)

rm -rf packed node_modules bun.lock
mkdir packed
for name in drawer reveal-row scroll-area carousel buzz; do
  repo=$root/$name
  [ "$name" = drawer ] && repo=$(cd ../.. && pwd)
  (cd "$repo" && bun install --frozen-lockfile && bun run build)
  tarball=$(cd "$repo" && npm pack --ignore-scripts --silent --pack-destination "$OLDPWD/packed")
  mv "packed/$tarball" "packed/$name.tgz"
done
bun install --no-cache
