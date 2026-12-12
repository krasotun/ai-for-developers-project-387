#!/usr/bin/env bash
set -euo pipefail

actual=$(git rev-parse HEAD)
echo "sha=$actual" >> "$GITHUB_OUTPUT"
if [[ "$actual" != "$EXPECTED_SHA" ]]; then
  echo "Expected PR head $EXPECTED_SHA, checked out $actual" >&2
  exit 1
fi
