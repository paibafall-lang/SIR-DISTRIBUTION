#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -e android ]]; then
  scaffold=$(mktemp -d)
  flutter create --platforms=android --project-name sir_distribution --no-pub "$scaffold"
  cp -R "$scaffold/android" android
fi
flutter pub get
