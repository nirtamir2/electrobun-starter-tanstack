# Deskra x Multi Changelog Task Board

Source changelog: [multi.app/changelog](https://multi.app/changelog)

This board turns Multi's changelog themes into implementation tasks for the current Deskra desktop POC. It is scoped around the product direction we already chose: macOS-first, screen-share-first, fast shared control, compact floating controls, and deep-link room entry.

## Reference Images

### Shared app window / Quick Open composition
![Shared app windows](https://framerusercontent.com/images/1UcfOLlvIi5MkHENJEtMCZrMtXM.png)

### Fluid control toggle
![Fluid control toggle](https://framerusercontent.com/images/1I8NEhgMiEmvhYff1sGRxIgcWd4.png)

### Context-aware cursors
![Shared control cursors](https://framerusercontent.com/images/3feGUau0QZbSG0BCUMknyEYc12I.png)

## `Now`

### 1. Fix macOS screen sharing permissions and native capture path
- Goal: make screen sharing work reliably in the installed desktop app, not just in a browser fallback.
- Why: Multi repeatedly improved screen-share reliability and explicitly switched capture tech on newer macOS versions. The current Deskra blocker is real capture permission and app-bundle behavior.
- Scope:
  - verify the app bundle identity used in dev vs build
  - add a first-run permission flow for `Screen Recording`
  - detect denied permission and show exact remediation steps in-app
  - validate CEF/Electrobun display capture behavior on macOS
  - if needed, add a native ScreenCaptureKit bridge
- Acceptance criteria:
  - installed app appears in `System Settings > Privacy & Security > Screen Recording`
  - share starts without requiring browser mode
  - denied permission state is recoverable after relaunch
  - app can share display and app/window on macOS
- References:
  - [Fluid Control](https://multi.app/changelog/fluid-control)
  - [Multi changelog](https://multi.app/changelog)

### 2. Promote shared content into its own real viewer window
- Goal: make the remote shared screen feel like its own app window instead of a panel inside the call shell.
- Why: this is one of Multi's strongest product ideas and directly matches the UX target.
- Scope:
  - dedicated shared-content window per active share
  - viewer window title and dock/task identity reflect the shared app or share source
  - clean full-window stage with minimal chrome
  - preserve floating controls separately from the content window
- Acceptance criteria:
  - remote share opens in a dedicated viewer window
  - window can be focused independently from call controls
  - multiple shared sources can be represented cleanly in future
- Reference:
  - [App sharing](https://multi.app/changelog)

### 3. Ship a compact floating call toolbar plus share badge
- Goal: match the Multi-style “small but always available” control surface.
- Why: the current bottom controls are better than before, but they are still heavier than the target.
- Scope:
  - menu-bar/floating toolbar variant for active calls
  - tiny on-share badge with stop sharing and control state
  - keyboard navigable compact actions
  - toolbar states for joined, sharing, muted, control enabled
- Acceptance criteria:
  - sharer can stop sharing without opening the main viewer
  - toolbar never occludes the main working area for long
  - share badge remains anchored to the current share surface
- References:
  - [Screenshare badge](https://multi.app/changelog)
  - [Fluid Control](https://multi.app/changelog/fluid-control)

### 4. Implement real shared-control permission model
- Goal: make remote control safe and fluid.
- Why: Multi's changelog makes clear that control UX is not just transport latency; it is also permission and confidence design.
- Scope:
  - viewer-side toggleable control mode
  - sharer-side grant, revoke, and push-control actions
  - allowlist for trusted collaborators
  - visible control owner / granted participants state
- Acceptance criteria:
  - control can be granted without a rejoin
  - sharer can push control to a peer proactively
  - sharer can revoke instantly
  - permission state is visible in toolbar and viewer
- References:
  - [Fluid Control](https://multi.app/changelog/fluid-control)
  - [Remote control early access](https://multi.app/changelog/remote-control-early-access)

### 5. Add multicursor shared control with context-aware cursors
- Goal: let multiple participants point and act simultaneously with clear cursor semantics.
- Why: Multi elevated shared control from single-owner remote desktop into a collaborative cursor system.
- Scope:
  - one cursor per participant
  - cursor labels/colors
  - cursor shape adaptation for pointer, text, resize, hand, crosshair
  - click ripple and pressed state
- Acceptance criteria:
  - multiple remote cursors render at once
  - cursor shapes update with hovered content affordance
  - cursor latency remains visually stable under active movement
- References:
  - [Multicursor Shared Control](https://multi.app/changelog/multicursor-shared-control)
  - [Shared Control Cursors](https://multi.app/changelog/shared-control-cursors)
  - Image: `Shared control cursors`

### 6. Reduce shared-control latency and instrument it
- Goal: make control feel immediate enough to use for real work.
- Why: Multi explicitly called out `2.3x Faster Shared Control`; this is a core product metric.
- Scope:
  - instrument control RTT and render delay
  - move control/video path toward direct peer routing where possible
  - optimize cursor/control event batching and ack behavior
  - record p50/p90/p99 latency
- Acceptance criteria:
  - latency stats visible in debug mode
  - cursor/control feels responsive under same-region/local-network tests
  - no major spikes during simultaneous share + voice
- Reference:
  - [2.3x Faster Shared Control](https://multi.app/changelog/2-3x-faster-shared-control)

## `Next`

### 7. Build a fast screen-share picker with recents and search
- Goal: make switching what you share fast enough for pairing and demos.
- Why: Multi treated picker speed as a product feature, not a utility dialog.
- Scope:
  - recent apps/displays
  - search by app/window title
  - large previews
  - keyboard-first selection flow
- Acceptance criteria:
  - picker opens in under 150ms from shortcut
  - top recent targets are selectable in 1 to 2 actions
  - sharer can switch source without confusion
- References:
  - [Faster screen share picker](https://multi.app/changelog/faster-screen-share-picker)
  - [Multi changelog](https://multi.app/changelog)

### 8. Add Quick Open / open-local behavior for shared content
- Goal: let viewers open the same URL, file, or issue locally while someone is sharing.
- Why: this is a high-leverage part of Multi's collaboration model and fits the current Deskra direction.
- Scope:
  - detect browser URLs and supported app links from the shared surface
  - show `Open` or `Quick Open` in the viewer chrome
  - deep-link to local app when available
- Acceptance criteria:
  - viewer can open a shared URL locally in one action
  - supported app links open the correct local app
  - UI makes clear whether the action is available
- References:
  - [Open screen shared content locally](https://multi.app/changelog)
  - [Open screen shared files in Xcode, VSCode, and more](https://multi.app/changelog)
  - Image: `Shared app windows`

### 9. Add multi-way screen share without degrading the main viewer
- Goal: support more than one active shared source while keeping a primary focus surface.
- Why: Multi expanded from limited simultaneous shares to many.
- Scope:
  - one primary share window
  - secondary shares as tiles, tabs, or switchable windows
  - fast switching between presenters
- Acceptance criteria:
  - at least 2 simultaneous active shares work in a room
  - one share is always promoted as the primary focus
  - CPU and memory remain bounded during multi-share sessions
- Reference:
  - [Multi-Way Screen Share and Performance Improvements](https://multi.app/changelog/multi-way-screen-share-and-performance-improvements)

### 10. Add shared clipboard in control mode
- Goal: make cross-machine collaboration practical, not just viewable.
- Why: once shared control exists, copy/paste becomes a core productivity path.
- Scope:
  - clipboard sync only when control is active and permitted
  - explicit visual state when clipboard forwarding is enabled
  - security review for clipboard transport and lifecycle
- Acceptance criteria:
  - text copy/paste works while controlling
  - clipboard forwarding is never ambiguous
  - feature can be disabled globally
- References:
  - [Fluid Control](https://multi.app/changelog/fluid-control)
  - [Multi changelog](https://multi.app/changelog)

## `Later`

### 11. Add cursor chat / drawing annotations
- Goal: support lightweight contextual communication without stealing focus from the shared app.
- Why: Multi used cursors as a communication surface, not just a control primitive.
- Scope:
  - drawing mode
  - cursor-attached text notes
  - quick clear/fade behaviors
- Acceptance criteria:
  - annotations feel ephemeral and low-friction
  - they do not block control mode
  - they degrade gracefully in lower bandwidth conditions
- References:
  - [Cursor chat](https://multi.app/changelog/cursor-chat)
  - [Multi changelog](https://multi.app/changelog)

### 12. Rework voice/camera layouts around “companion” behavior
- Goal: keep voice present without letting video tiles dominate the screen-share experience.
- Why: Multi repeatedly tuned adaptable layouts and companion view.
- Scope:
  - active-speaker micro-strip
  - optional compact camera cluster
  - hide self video when unnecessary
- Acceptance criteria:
  - camera UI never overtakes the shared-screen stage
  - audio state stays readable at a glance
  - companion layout works on smaller displays
- References:
  - [Meeting view](https://multi.app/changelog)
  - [Multi changelog](https://multi.app/changelog)

### 13. Harden reconnect, long-call performance, and leak prevention
- Goal: make long sessions boringly stable.
- Why: Multi changelog entries repeatedly mention memory leaks, crashes, and disconnect handling.
- Scope:
  - reconnect without freezing active screen share
  - media pipeline cleanup on leave/end
  - long-call CPU/memory profiling
  - duplicate peer/session guardrails
- Acceptance criteria:
  - repeated join/leave cycles do not degrade behavior
  - screen share survives transient disconnects where feasible
  - no obvious leak across 30 minute test sessions
- References:
  - [2.3x Faster Shared Control](https://multi.app/changelog/2-3x-faster-shared-control)
  - [Fluid Control](https://multi.app/changelog/fluid-control)
  - [Multi-Way Screen Share and Performance Improvements](https://multi.app/changelog/multi-way-screen-share-and-performance-improvements)

## Suggested Vibe Kanban Labels
- `area:desktop-shell`
- `area:viewer`
- `area:webrtc`
- `area:control`
- `area:picker`
- `area:permissions`
- `area:performance`
- `priority:p0`
- `priority:p1`
- `priority:p2`

## Suggested First Sprint
1. Fix macOS screen sharing permissions and native capture path
2. Promote shared content into its own real viewer window
3. Ship a compact floating call toolbar plus share badge
4. Implement real shared-control permission model
5. Add multicursor shared control with context-aware cursors
