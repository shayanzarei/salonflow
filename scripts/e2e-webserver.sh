#!/usr/bin/env bash
# Start Next (dev) for Playwright so NODE_ENV=development enables:
#   - *.localhost tenant Host resolution (slugFromHost)
#   - DEV_TENANT_SLUG apex fallback (getTenant)
set -euo pipefail
cd "$(dirname "$0")/.."
export EMAIL_MODE="${EMAIL_MODE:-log}"
if [[ -f .env.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source <(grep -v '^#' .env.local | grep -E '^[A-Za-z_][A-Za-z0-9_]*=' || true)
  set +a
fi
if [[ -n "${SEED_TENANT_SLUG:-}" ]]; then
  export DEV_TENANT_SLUG="$SEED_TENANT_SLUG"
fi
PORT="${E2E_PORT:-3000}"
exec ./node_modules/.bin/next dev -H 127.0.0.1 -p "$PORT"
