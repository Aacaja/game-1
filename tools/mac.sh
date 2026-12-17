#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/bundle.mjs
app="$PWD/棱镜纪元.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp mac/Info.plist "$app/Contents/"
cp Prismatica.html "$app/Contents/Resources/"
clang -fobjc-arc -framework Cocoa -framework WebKit mac/main.m -o "$app/Contents/MacOS/Prismatica"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
"$app/Contents/MacOS/Prismatica" --check
