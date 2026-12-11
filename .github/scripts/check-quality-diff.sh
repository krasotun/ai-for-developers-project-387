#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
base=$(git merge-base "${QUALITY_BASE:-origin/main}" HEAD)

case "$1" in
  api)
    oasdiff breaking --allow-external-refs=false --fail-on WARN \
      "$base:api/openapi.yaml" api/openapi.yaml
    ;;
  coverage)
    backend_report=coverage/backend/coverage.cobertura.xml
    frontend_report=frontend/coverage/frontend/cobertura-coverage.xml
    if [[ ! -s $backend_report || ! -s $frontend_report ]]; then
      echo "Missing coverage reports; run mise run backend:test frontend:test first." >&2
      exit 1
    fi
    uvx --from diff-cover==11.0.5 diff-cover \
      "$backend_report" "$frontend_report" \
      --compare-branch "$base" --fail-under 80 \
      --exclude 'backend/Generated/*' 'frontend/src/app/api/*'
    ;;
  mutation)
    changed=$(mktemp)
    trap 'rm -f "$changed"' EXIT
    git diff --name-only -z --diff-filter=ACMRT "$base" -- \
      ':(glob)frontend/src/app/**/*.ts' \
      ':(exclude,glob)frontend/src/app/api/**' \
      ':(exclude,glob)frontend/src/app/**/*.spec.ts' > "$changed"
    sources=()
    while IFS= read -r -d '' file; do
      sources+=("${file#frontend/}")
    done < "$changed"
    if (( ${#sources[@]} == 0 )); then
      echo "No changed frontend application code to mutate."
      exit 0
    fi
    mutate=$(IFS=,; printf '%s' "${sources[*]}")
    cd frontend
    npm run mutation -- --mutate "$mutate"
    ;;
  *)
    echo "Usage: $0 {api|coverage|mutation}" >&2
    exit 2
    ;;
esac
