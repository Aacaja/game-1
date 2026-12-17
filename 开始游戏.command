#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [[ -x "棱镜纪元.app/Contents/MacOS/Prismatica" ]]; then
  open "$PWD/棱镜纪元.app" && exit 0
fi
if [[ ! -f Prismatica.html ]]; then node tools/bundle.mjs; fi
open -a Safari "$PWD/Prismatica.html"
