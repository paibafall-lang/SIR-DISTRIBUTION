#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -e android ]]; then
  scaffold=$(mktemp -d)
  flutter create --platforms=android --project-name sir_distribution --no-pub "$scaffold"
  cp -R "$scaffold/android" android
fi
if ! grep -q android.permission.INTERNET android/app/src/main/AndroidManifest.xml; then
  sed -i '/<application/i\    <uses-permission android:name="android.permission.INTERNET" />' android/app/src/main/AndroidManifest.xml
fi
flutter pub get
