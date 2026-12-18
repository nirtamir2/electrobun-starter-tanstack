# Deskra Product Architecture

## Product Split

- `Swift/AppKit overlay`
  - transparent click-through cursor overlay on macOS
  - compact desktop monitor while sharing
  - native permission flow for Screen Recording and Accessibility
- `Desktop shell`
  - current Electrobun shell can continue to host the UI until the native Swift shell fully replaces it
- `API + realtime backend`
  - room creation and membership
  - auth and sessions
  - invite links
  - signaling and cursor/control events

## Why A Backend Is Required

You need a server for:

- room lifecycle
- invite links
- host/admin authorization
- presence
- WebRTC signaling
- control requests/grants/revokes
- reconnect behavior

## Deployment Notes

- `Vercel` is acceptable for the stateless HTTP API surface.
- `Vercel` is not a good primary home for long-lived WebSocket signaling.
- For production, prefer:
  - `Fly.io`
  - `Railway`
  - `Render`
  - or split HTTP on Vercel and signaling elsewhere

## Repo Direction

- `prisma/`
  - database schema for users, rooms, meetings, shares, control grants
- `src/backend/`
  - API/auth/backend runtime
- `src/bun/`
  - desktop shell and native bridge
- `native/macos/`
  - macOS overlay dylib for click-through multicursor rendering
