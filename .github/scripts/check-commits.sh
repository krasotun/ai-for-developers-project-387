#!/usr/bin/env bash
set -euo pipefail

# BEFORE and AFTER are the push SHAs, or the base/head SHAs of a PR.
from=$BEFORE
if [[ $from == 0000000000000000000000000000000000000000 ]]; then
  from=$(git merge-base "$AFTER" "refs/remotes/origin/$DEFAULT_BRANCH")
elif ! git cat-file -e "$from^{commit}"; then
  # A force push can leave the previous tip outside the fetched branches.
  git fetch --no-tags origin "$from"
fi

npm run --silent --prefix frontend lint:commit -- \
  --from "$from" --to "$AFTER" --verbose
