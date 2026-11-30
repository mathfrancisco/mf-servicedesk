#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo="mathfrancisco/mf-servicedesk"
command -v gh >/dev/null || { echo 'Instale GitHub CLI (gh)'; exit 1; }
command -v git >/dev/null || { echo 'Instale Git'; exit 1; }
gh auth status >/dev/null
login="$(gh api user --jq .login)"
[[ "$login" == 'mathfrancisco' ]] || { echo "Conta incorreta: $login"; exit 1; }
if gh repo view "$repo" >/dev/null 2>&1; then
  echo 'O repositório já existe. Não será sobrescrito; revise e publique manualmente.'; exit 1
fi
if [[ -d .git ]]; then
  echo 'Já há um Git local. Revise antes de publicar para evitar sobrescritas.'; exit 1
fi
git init -b main
git add .
git commit -m 'docs: initialize MF ServiceDesk product specification and backlog'
gh repo create "$repo" --private --description 'Cloud-hosted IT service desk | UNIFEOB Integrated Project | TypeScript, AWS and DevOps' --source=. --remote=origin --push
bash scripts/create-issues.sh "$repo"
gh repo view "$repo" --json url,visibility
