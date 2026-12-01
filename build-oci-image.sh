#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE="hongsait/cprg-217-web-labs"
BUILDER="${BUILDX_BUILDER:-cprg-217-multiplatform}"
DAY="$(date +%Y%m%d)"

# Fail rather than silently reuse a tag if Docker Hub cannot be queried.
TAG="$(python3 "$ROOT_DIR/scripts/next-docker-tag.py" "$DAY")"
echo "Publishing $IMAGE:$TAG and $IMAGE:latest for linux/amd64 and linux/arm64"

# The default Docker driver cannot export a multi-platform manifest on all hosts.
if ! docker buildx inspect "$BUILDER" >/dev/null 2>&1; then
  docker buildx create --name "$BUILDER" --driver docker-container
fi
docker buildx inspect --bootstrap "$BUILDER" >/dev/null
docker buildx build \
  --builder "$BUILDER" \
  --platform linux/amd64,linux/arm64 \
  --file "$ROOT_DIR/scripts/Dockerfile.image" \
  --target web \
  --tag "$IMAGE:$TAG" \
  --tag "$IMAGE:latest" \
  --push \
  "$ROOT_DIR"

echo "Published $IMAGE:$TAG and $IMAGE:latest"
