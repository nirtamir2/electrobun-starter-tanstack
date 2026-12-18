#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_FILE="$ROOT_DIR/native/macos/DeskraCursorOverlay.swift"
OUTPUT_DIR="$ROOT_DIR/native/macos"
OUTPUT_FILE="$OUTPUT_DIR/libDeskraCursorOverlay.dylib"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Skipping macOS overlay build on non-Darwin host"
  exit 0
fi

mkdir -p "$OUTPUT_DIR"

xcrun swiftc \
  -emit-library \
  -module-name DeskraCursorOverlay \
  -o "$OUTPUT_FILE" \
  "$SOURCE_FILE" \
  -framework AppKit \
  -framework Foundation

echo "Built $OUTPUT_FILE"
