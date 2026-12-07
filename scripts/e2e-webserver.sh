#!/usr/bin/env bash
# Next.js for Playwright e2e. Prepares salonflow_e2e, then boots next dev.
# Never points at production hosts or the lona tenant.
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/e2e-prepare.mjs

if [[ -f .env.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source <(grep -v '^#' .env.local | grep -E '^[A-Za-z_][A-Za-z0-9_]*=' || true)
  set +a
fi

# shellcheck disable=SC1091
source tmp/e2e-env.sh

: "${SEED_TENANT_SLUG:?SEED_TENANT_SLUG must be set in .env.local}"
if [[ "${SEED_TENANT_SLUG}" == "lona" ]]; then
  echo "Refusing to run e2e against SEED_TENANT_SLUG=lona" >&2
  exit 1
fi

export EMAIL_MODE=log
export DEV_TENANT_SLUG="$SEED_TENANT_SLUG"
export DATABASE_URL="${E2E_DATABASE_URL:?E2E_DATABASE_URL missing after prepare}"

case "$DATABASE_URL" in
  *localhost*|*127.0.0.1*) ;;
  *)
    echo "Refusing non-localhost DATABASE_URL for e2e" >&2
    exit 1
    ;;
esac

PORT="${E2E_PORT:-3000}"
exec ./node_modules/.bin/next dev -H localhost -p "$PORT"
