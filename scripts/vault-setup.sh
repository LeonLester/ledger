#!/usr/bin/env bash
# One-time setup of the GitHub vault sync. Run it after the Worker with the vault code is deployed.
# It stores three Worker secrets and adds the webhook that tells Ledger when the vault changes.
set -euo pipefail
REPO="${1:-LeonLester/ledger-vault}"
URL="${2:-https://ledger.coachleonidas.com}"
cd "$(dirname "$0")/.."

echo "1. Create a fine-grained token at https://github.com/settings/personal-access-tokens/new"
echo "   Repository access: only $REPO. Permissions: Contents = Read and write. Nothing else."
echo "   Paste it at the prompt below (nothing is shown as you paste)."
npx wrangler secret put GITHUB_TOKEN
printf '%s' "$REPO" | npx wrangler secret put GITHUB_REPO

SECRET="$(openssl rand -hex 24)"
printf '%s' "$SECRET" | npx wrangler secret put GITHUB_WEBHOOK_SECRET

echo "2. Adding the webhook to $REPO"
gh api "repos/$REPO/hooks" -f name=web -F active=true -f "events[]=push" \
  -f "config[url]=$URL/api/vault/webhook" -f "config[content_type]=json" -f "config[secret]=$SECRET" --jq '"webhook " + (.id|tostring) + " created"'

echo "Done. Open Ledger, Clients, Sync Obsidian vault. The first sync writes every client note to $REPO."
