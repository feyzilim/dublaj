#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
target="$PWD/build/Dublaj.app"
if [[ $# -gt 0 ]]; then target="$1"; fi
if [[ -e "$target" ]]; then
  identifier="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$target/Contents/Info.plist" 2>/dev/null || true)"
  if [[ "$identifier" != local.dublaj.app ]]; then
    printf 'Refusing to overwrite an unrelated target: %s\n' "$target" >&2
    exit 1
  fi
fi
mkdir -p "$(dirname "$target")"
cache="$(mktemp -d -t dublaj-build)"
trap 'rm -rf "$cache"' EXIT
app="$cache/Dublaj.app/Contents"
mkdir -p "$app"/{MacOS,Resources/Chrome,Helpers}
module_cache="${DUBLAJ_CACHE:-$cache/Modules}"
compile() { swiftc -parse-as-library -O -target arm64-apple-macosx26.4 -module-cache-path "$module_cache" "$@"; }
compile Mac/Icon.swift -o "$cache/icons"
"$cache/icons" "$cache/AppIcon.iconset" "$app/Resources/Chrome"
iconutil --convert icns "$cache/AppIcon.iconset" -o "$app/Resources/AppIcon.icns"
cp Mac/Info.plist "$app/Info.plist"
# Include only the runtime files, never a developer's local credentials or caches.
cp Chrome/{manifest.json,worker.js,capture.js,youtube.js,timing.js,player.js,popup.html,popup.css,popup.js} "$app/Resources/Chrome/"
cp LICENSE "$app/Resources/LICENSE"
cp LICENSE "$app/Resources/Chrome/LICENSE"
bash Mac/build-voice.sh "$cache" "$app" "${DUBLAJ_DEPS:-$PWD/build/dependencies}"
common=(Mac/Shared.swift Mac/LocalVoice.swift "$cache/VoiceFiles.swift" -import-objc-header Mac/EMA.h "$cache/EMA.o" -lc++)
compile "${common[@]}" Mac/Host.swift -o "$app/Helpers/DublajHost"
compile "${common[@]}" Mac/Dublaj.swift -o "$app/MacOS/Dublaj"
codesign -f -s - --identifier local.dublaj.mac "$app/Helpers/DublajHost"
codesign -f -s - "$cache/Dublaj.app"
codesign --verify --deep --strict "$cache/Dublaj.app"
ditto "$cache/Dublaj.app" "$target"
codesign --verify --deep --strict "$target"
printf 'Built %s\n' "$target"
