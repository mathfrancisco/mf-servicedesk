#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo="${1:-mathfrancisco/mf-servicedesk}"
command -v gh >/dev/null || { echo 'Instale GitHub CLI (gh)'; exit 1; }
gh auth status >/dev/null
gh repo view "$repo" >/dev/null
# Fetch existing issue titles (all states) before creating; stop on any failed query.
existing="$(gh api --paginate "repos/$repo/issues?state=all&per_page=100" --jq '.[] | select(.pull_request == null) | .title')"
for file in backlog/cards/MF-*.md; do
  title="$(head -n 1 "$file" | sed 's/^## //')"
  id="${title%% *}"
  if printf '%s\n' "$existing" | grep -q "^$id "; then
    echo "Já existe: $id"
  else
    gh issue create --repo "$repo" --title "$title" --body-file "$file"
  fi
done
