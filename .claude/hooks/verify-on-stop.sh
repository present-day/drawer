#!/usr/bin/env bash
# Claude Code Stop hook: run this repo's verify command before Claude finishes.
#
# Blocks the stop (exit 2, output on stderr goes back to Claude) when verify
# fails. Does nothing when Claude is already continuing because of a stop hook,
# when the working tree has no changes, or when this exact tree already passed
# the same command.
#
#   CLAUDE_VERIFY_CMD   command to run (default: ./verify if present, else `bun run verify`)
#   CLAUDE_VERIFY_SKIP  set to 1 to skip
set -u

input=$(cat)
if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi
[ "${CLAUDE_VERIFY_SKIP:-}" = 1 ] && exit 0

root=$(cd "$(dirname "$0")/../.." && pwd) || exit 0
cd "$root" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
[ -n "$(git status --porcelain)" ] || exit 0

if [ -n "${CLAUDE_VERIFY_CMD:-}" ]; then
  cmd=$CLAUDE_VERIFY_CMD
elif [ -x ./verify ]; then
  cmd=./verify
else
  cmd='bun run verify'
fi

state=$({
  printf '%s\n' "$cmd"
  git rev-parse HEAD
  git status --porcelain
  git diff HEAD
  git ls-files --others --exclude-standard -z | xargs -0 -r -n1 git hash-object --
} 2>/dev/null | git hash-object --stdin 2>/dev/null)
stamp=$(git rev-parse --absolute-git-dir)/claude-verify-passed
[ -n "$state" ] && [ "$(cat "$stamp" 2>/dev/null)" = "$state" ] && exit 0

if out=$(bash -c "$cmd" 2>&1); then
  printf '%s\n' "$state" >"$stamp"
  exit 0
fi

{
  echo "verify failed ($cmd). Fix it before finishing. Last lines:"
  printf '%s\n' "$out" | tail -n 60
} >&2
exit 2
