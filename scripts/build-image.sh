#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="$ROOT_DIR/public/distros"
IMAGE_TAG="unkernel-debian-trixie-packer"
mkdir -p "$OUT_DIR"

echo "Building Debian trixie (aarch64) EROFS image with bash, grep, python3..."
docker build \
  --target packer \
  -t "$IMAGE_TAG" \
  -f "$ROOT_DIR/scripts/Dockerfile.image" \
  "$ROOT_DIR/scripts"

CID="$(docker create "$IMAGE_TAG")"
trap 'docker rm -f "$CID" >/dev/null 2>&1 || true' EXIT
docker cp "$CID:/out/debian-trixie.erofs" "$OUT_DIR/debian-trixie.erofs"

ls -lh "$OUT_DIR/debian-trixie.erofs"
