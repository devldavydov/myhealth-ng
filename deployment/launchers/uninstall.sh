#!/usr/bin/env bash
set -Eeuo pipefail

RELEASE_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
DEPLOY_SCRIPT=$RELEASE_DIR/deployment/uninstall-server.sh
[[ -x $DEPLOY_SCRIPT ]] || { echo "Не найден исполняемый скрипт: $DEPLOY_SCRIPT" >&2; exit 1; }

printf 'Запуск:'
printf ' %q' sudo -- "$DEPLOY_SCRIPT" "$@"
printf '\n'
exec sudo -- "$DEPLOY_SCRIPT" "$@"
