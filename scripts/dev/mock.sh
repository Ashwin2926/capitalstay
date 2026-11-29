#!/usr/bin/env bash
# Runs the site against a fake Hostaway API: no key needed. Requires PHP 8.
# Usage: npm run dev:mock
set -e
cd "$(dirname "$0")/../.."
php -S 127.0.0.1:8901 scripts/dev/hostaway-mock.php >/dev/null 2>&1 &
MOCK=$!
HOSTAWAY_CONFIG="$PWD/scripts/dev/mock-config.php" php -S 127.0.0.1:8902 -t public >/dev/null 2>&1 &
PROXY=$!
trap 'kill $MOCK $PROXY 2>/dev/null' EXIT
HOSTAWAY_PROXY_TARGET=http://127.0.0.1:8902 npx vite "$@"
