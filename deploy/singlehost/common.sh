#!/bin/sh
# Shared options let the exact production scripts run against isolated test stacks.
REPO_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
EC_ENV_FILE=${EC_ENV_FILE:-$REPO_ROOT/.env}
EC_PROJECT_NAME=${EC_PROJECT_NAME:-easy-convert}
EC_COMPOSE_OVERRIDE=${EC_COMPOSE_OVERRIDE:-}
case "$EC_PROJECT_NAME" in ''|*[!a-z0-9_-]*) echo 'Invalid Compose project name' >&2; exit 1;; esac
export APP_ENV_FILE="$EC_ENV_FILE"
compose() {
    if [ -n "$EC_COMPOSE_OVERRIDE" ]; then
        docker compose -p "$EC_PROJECT_NAME" --env-file "$EC_ENV_FILE" -f "$REPO_ROOT/deploy/singlehost/compose.yml" -f "$EC_COMPOSE_OVERRIDE" "$@"
    else
        docker compose -p "$EC_PROJECT_NAME" --env-file "$EC_ENV_FILE" -f "$REPO_ROOT/deploy/singlehost/compose.yml" "$@"
    fi
}
