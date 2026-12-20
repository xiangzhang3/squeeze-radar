#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-python3}"
version=$(cat VERSION)
mkdir -p build dist
export CLANG_MODULE_CACHE_PATH="$PWD/build/clang"
export PYINSTALLER_CONFIG_DIR="$PWD/build/pyi"
app="$PWD/build/Squeeze Radar.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/Radar.iconset
cp LICENSE.accumulation-radar "$app/Contents/Resources/"
cp mac/Info.plist "$app/Contents/"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" "$app/Contents/Info.plist"
swiftc -swift-version 5 -target arm64-apple-macos14.0 -O mac/main.swift mac/Update.swift -o "$app/Contents/MacOS/SqueezeRadar"
swift mac/icon.swift build/Radar.iconset
"$PY" mac/icns.py "$app/Contents/Resources/Radar.icns"
"$PY" -m PyInstaller -y --log-level WARN --onedir --name squeeze-service --specpath build --workpath build/pywork --distpath build/backend --add-data "$PWD/client:client" --collect-submodules websockets --collect-data certifi "$PWD/radar.py"
ditto build/backend/squeeze-service "$app/Contents/Resources/service"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict --verbose=2 "$app"
ditto -c -k --keepParent "$app" "dist/Squeeze-Radar-${version}-macOS-arm64.zip"
shasum -a 256 dist/*.zip
stage=$(mktemp -d "$PWD/build/volume.XXXXXXXX")
ditto "$app" "$stage/Squeeze Radar.app"
ln -s /Applications "$stage/Applications"
hdiutil create -volname "Squeeze Radar" -srcfolder "$stage" -format UDZO -ov "dist/Squeeze-Radar-${version}-macOS-arm64.dmg"
hdiutil verify "dist/Squeeze-Radar-${version}-macOS-arm64.dmg"
