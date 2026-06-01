#!/bin/bash
# Build and run Novel Translator using Apple Containers (or Docker)
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE_NAME="novel-translator"
DATA_DIR="${SCRIPT_DIR}/data"
CONTAINER_RUNTIME="${CONTAINER_RUNTIME:-container}"

# Create persistent data directory
mkdir -p "$DATA_DIR"

# Copy existing database on first run
if [ ! -f "$DATA_DIR/novel-translator.db" ] && [ -f "$SCRIPT_DIR/web/dev.db" ]; then
  echo "Copying existing database to data folder..."
  cp "$SCRIPT_DIR/web/dev.db" "$DATA_DIR/novel-translator.db"
fi

echo "Syncing database schema..."
(
  cd "$SCRIPT_DIR/web"
  DATABASE_URL="file:../data/novel-translator.db" npx prisma db push
  npx prisma generate
)

echo "Building Novel Translator..."
${CONTAINER_RUNTIME} build -t "$IMAGE_NAME" "$SCRIPT_DIR/web"

echo ""
echo "Starting Novel Translator on http://localhost:3000"
echo "Data stored in: $DATA_DIR"
echo ""

${CONTAINER_RUNTIME} run -d \
  --name novel-translator \
  -p 3000:3000 \
  -v "$DATA_DIR:/app/data" \
  -e DATABASE_URL=file:./data/novel-translator.db \
  -e NODE_ENV=production \
  "$IMAGE_NAME"

echo "Container running in background."
echo ""
echo "Commands:"
echo "  ${CONTAINER_RUNTIME} logs novel-translator    # View logs"
echo "  ${CONTAINER_RUNTIME} stop novel-translator    # Stop"
echo "  ${CONTAINER_RUNTIME} start novel-translator   # Start again"
echo "  ${CONTAINER_RUNTIME} rm novel-translator      # Remove container"
