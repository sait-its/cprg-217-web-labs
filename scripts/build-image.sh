#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="$ROOT_DIR/public/distros"
IMAGE_ID="$(tr -d '\r\n' < "$ROOT_DIR/scripts/image-version")"
IMAGE_FILE="debian-${IMAGE_ID}.erofs"
IMAGE_TAG="unkernel-debian-trixie-packer"
mkdir -p "$OUT_DIR"

echo "Building Debian trixie (aarch64) EROFS image (${IMAGE_FILE}) with bash, grep, python3..."
docker build \
  --target packer \
  -t "$IMAGE_TAG" \
  -f "$ROOT_DIR/scripts/Dockerfile.image" \
  "$ROOT_DIR"

CID="$(docker create "$IMAGE_TAG")"
trap 'docker rm -f "$CID" >/dev/null 2>&1 || true' EXIT
rm -f "$OUT_DIR"/debian-*.erofs
docker cp "$CID:/out/${IMAGE_FILE}" "$OUT_DIR/${IMAGE_FILE}"

ls -lh "$OUT_DIR/${IMAGE_FILE}"
