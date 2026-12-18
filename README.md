# Deskra

Deskra is a macOS-first screen-sharing desktop app built with Electrobun, React, Bun, Prisma, Better Auth, and a native Swift cursor overlay.

## Local Setup

The repo now includes a local Postgres service and a bootstrap script.

```bash
bun install
bun run setup:local
```

That script will:
- create `.env` from `.env.example` if needed
- start Postgres with Docker Compose
- generate the Prisma client
- push the Prisma schema
- build the native macOS overlay dylib

## Run The App

Start the backend API, Vite, and Electrobun together:

```bash
bun run dev:desktop
```

If you only want one piece:

```bash
bun run dev:db
bun run dev:api
bun run dev:hmr
```

## Build

```bash
bun run build
```

## Required macOS Permissions

For screen sharing:
- `System Settings -> Privacy & Security -> Screen Recording`

For future remote-control injection work:
- `System Settings -> Privacy & Security -> Accessibility`

If you run the app from a packaged build, grant permissions to the app bundle.
If you run from development, grant permissions to the host process launching Electrobun.

## Stack

- `Electrobun` for the desktop shell
- `React + TanStack Router + React Query` for the renderer
- `Bun + Hono + oRPC` for the API layer
- `Better Auth` for auth
- `Prisma + Postgres` for persistence
- `Swift/AppKit` for the transparent macOS cursor overlay
