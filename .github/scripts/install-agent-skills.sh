#!/usr/bin/env bash
set -euo pipefail

destination=$1
revision=abeeaf95660ba9e8b7c753eb38f441ca707a8823
source_dir=$(mktemp -d)
trap 'rm -rf "$source_dir"' EXIT

git -C "$source_dir" init --quiet
git -C "$source_dir" fetch --quiet --depth=1 https://github.com/mattpocock/skills.git "$revision"
test "$(git -C "$source_dir" rev-parse FETCH_HEAD)" = "$revision"
git -C "$source_dir" checkout --quiet --detach FETCH_HEAD

mkdir -p "$destination/skills"
cp "$source_dir/LICENSE" "$destination/skills/"
skills=(implement-spec tdd code-review)
if [[ ${2:-} == to-tickets ]]; then
  skills=(to-spec to-tickets)
elif [[ ${2:-} == code-review ]]; then
  skills=(code-review)
fi
for skill in "${skills[@]}"; do
  cp -R "$source_dir/skills/engineering/$skill" "$destination/skills/$skill"
done
