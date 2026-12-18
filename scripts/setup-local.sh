#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required for local Postgres. Install Docker Desktop first."
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

echo "Starting local Postgres..."
docker compose up -d postgres

echo "Waiting for Postgres to become ready..."
until docker compose exec -T postgres pg_isready -U postgres -d deskra >/dev/null 2>&1; do
  sleep 1
done

echo "Generating Prisma client..."
bun run prisma:generate

echo "Pushing Prisma schema..."
bun run prisma:push

echo "Building native macOS overlay..."
bun run build:macos-overlay

echo
echo "Local setup complete."
echo "Run 'bun run dev:desktop' to start the API, Vite, and Electrobun together."
