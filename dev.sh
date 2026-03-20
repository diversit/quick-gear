#!/usr/bin/env bash
set -euo pipefail

IMAGE="zwifthub-dev"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Build if image doesn't exist or --build flag is passed
if [[ "${1:-}" == "--build" ]] || ! docker image inspect "$IMAGE" &>/dev/null; then
  echo "Building $IMAGE..."
  docker build -t "$IMAGE" "$SCRIPT_DIR/.devcontainer/"
fi

echo "Starting dev container..."
docker run -it --rm \
  -v "$SCRIPT_DIR":/workspace \
  -v "$HOME/.claude.json":/home/node/.claude.json \
  -v "$HOME/.claude":/home/node/.claude \
  -w /workspace \
  "$IMAGE" \
  bash
