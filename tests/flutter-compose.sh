#!/usr/bin/env bash
# Exécuter dans un conteneur Flutter de test raccordé au réseau Compose.
set -euo pipefail
cd "$(dirname "$0")/.."
container=${1:?Nom du conteneur Flutter dédié}
tar -C mobile -cf - lib test pubspec.yaml pubspec.lock fields.json |
  docker exec -i "$container" sh -c 'mkdir -p /code && tar -xf - -C /code'
docker exec -w /code "$container" flutter pub get --enforce-lockfile
docker exec -w /code "$container" flutter analyze --no-pub
name="recette-$(node -p 'crypto.randomUUID()')"
trap 'docker compose exec -T api php api/access.php revoke "$name"' EXIT
docker compose exec -T api php api/access.php "$name" submit SDDV |
  docker exec -i -w /code "$container" sh -ec '
    read -r SIR_TEST_TOKEN
    export SIR_TEST_TOKEN
    export NO_PROXY="${NO_PROXY:-},127.0.0.1,localhost,api"
    export no_proxy="${no_proxy:-},127.0.0.1,localhost,api"
    flutter test --no-pub --concurrency=1 --reporter expanded
  '
