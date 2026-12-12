#!/usr/bin/env bash
set -euo pipefail

duration=$1
shift
if [[ -z ${OPENCODE_API_KEY:-} ]]; then
  echo 'reason=infra' >> "$GITHUB_OUTPUT"
  echo 'OPENCODE_API_KEY is unavailable.' >&2
  exit 1
fi

if timeout --kill-after=30s "$duration" "$@"; then
  exit 0
else
  status=$?
fi

case "$status" in
  124|137) reason=timeout ;;
  125|126|127) reason=infra ;;
  *) reason=agent_failed ;;
esac
echo "reason=$reason" >> "$GITHUB_OUTPUT"
exit "$status"
