#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE="hongsait/cprg-217-web-labs"
BUILDER="${BUILDX_BUILDER:-cprg-217-multiplatform}"
LOCK_FILE="${XDG_RUNTIME_DIR:-${TMPDIR:-/tmp}}/cprg-217-oci-publish-$(id -u).lock"

# Check the smoke-test dependencies before publishing a candidate.
for tool in docker flock node python3 timeout; do
  command -v "$tool" >/dev/null || { echo "Required command not found: $tool" >&2; exit 1; }
done
cd "$ROOT_DIR"
node --input-type=module -e 'await import("unkernel/node")' || {
  echo "Install the project dependencies with npm ci before publishing." >&2
  exit 1
}

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "A CPRG217 image publish is already running for this user on this host." >&2
  exit 1
fi

scratch="$(mktemp -d)"
container=""
cleanup() {
  if [[ -n "$container" ]]; then
    docker stop "$container" >/dev/null 2>&1 || true
  fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT

# Fail rather than silently reuse a tag if Docker Hub cannot be queried.
TAG="$(python3 scripts/next-docker-tag.py "$(date +%Y%m%d)")"
echo "Publishing candidate $IMAGE:$TAG for linux/amd64 and linux/arm64"

if ! docker buildx inspect "$BUILDER" >/dev/null 2>&1; then
  docker buildx create --name "$BUILDER" --driver docker-container
fi
docker buildx inspect --bootstrap "$BUILDER" >/dev/null

cache_args=()
if [[ -n "${BUILDX_CACHE_REF:-}" ]]; then
  cache_args=(
    --cache-from "type=registry,ref=$BUILDX_CACHE_REF"
    --cache-to "type=registry,ref=$BUILDX_CACHE_REF,mode=max"
  )
fi

docker buildx build \
  --builder "$BUILDER" \
  --platform linux/amd64,linux/arm64 \
  --file scripts/Dockerfile.image \
  --target web \
  --tag "$IMAGE:$TAG" \
  --metadata-file "$scratch/build.json" \
  "${cache_args[@]}" \
  --push \
  .

DIGEST="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["containerimage.digest"])' "$scratch/build.json")"
REF="$IMAGE@$DIGEST"
echo "Candidate digest: $REF"

docker buildx imagetools inspect --raw "$REF" | python3 -c '
import json, sys
platforms = {(p.get("os"), p.get("architecture")) for m in json.load(sys.stdin)["manifests"] if (p := m.get("platform"))}
missing = {("linux", "amd64"), ("linux", "arm64")} - platforms
if missing:
    sys.exit(f"Candidate is missing platform(s): {sorted(missing)}")
'

# Start the exact pushed candidate for the local Docker engine's platform.
container="$(docker run --rm -d -p 127.0.0.1::8080 "$REF")"
address="$(docker port "$container" 8080/tcp)"
entry="$(docker exec "$container" sh -ec 'set -- $(grep -l "/distros/debian-" /usr/share/nginx/html/assets/*.js); test "$#" -eq 1; test -f "$1"; basename "$1"')"
timeout 120s node scripts/test-oci-image.mjs "http://$address" "$entry"

docker buildx imagetools create --tag "$IMAGE:latest" "$REF"
echo "Published $IMAGE:$TAG and promoted $IMAGE:latest"
echo "Deployable image: $REF"
