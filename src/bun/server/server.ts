import { randomUUID } from "node:crypto";
import type { ServerWebSocket } from "bun";
import { Utils } from "electrobun/bun";
import {
  APP_SERVER_ORIGIN,
  APP_SERVER_PORT,
  createSessionBodySchema,
  wsInboundMessageSchema,
  type ControlEvent,
  type ControlCapability,
  type MeetingSession,
  type PresenceSnapshot,
  type SharedNote,
  type WsOutboundMessage,
} from "../../shared/contracts";
import { CollaborationStore } from "./store";

interface ServerContext {
  kind?: "app" | "poc";
  peerId?: string;
  roomId?: string;
  sessionId: string;
  token: string;
}

interface POCDesktopState {
  controlMode?: boolean;
  joined?: boolean;
  micEnabled?: boolean;
  remoteShareActive?: boolean;
  roomId?: string;
  screenEnabled?: boolean;
  status?: string;
}

interface POCOverlayState {
  cursors?: Array<{
    hue: number;
    label: string;
    peerId: string;
    pressed: boolean;
    x: number;
    y: number;
  }>;
  enabled?: boolean;
}

function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
    ...init,
  });
}

function errorResponse(message: string, status = 400) {
  return json({ message }, { status });
}

export async function startCollaborationServer() {
  const store = await CollaborationStore.create();
  const sockets = new Map<string, ServerWebSocket<ServerContext>>();
  const pocRooms = new Map<string, Map<string, ServerWebSocket<ServerContext>>>();
  const pocDesktopState: POCDesktopState = {
    controlMode: false,
    joined: false,
    micEnabled: false,
    remoteShareActive: false,
    roomId: "deskra-poc-room",
    screenEnabled: false,
    status: "Idle",
  };
  const pocOverlayState: POCOverlayState = {
    cursors: [],
    enabled: false,
  };
  let applyPOCDesktopState: ((state: POCDesktopState) => void) | null = null;
  let applyPOCOverlayState: ((state: POCOverlayState) => void) | null = null;

  function sendJson(ws: ServerWebSocket<ServerContext>, message: unknown) {
    ws.send(JSON.stringify(message));
  }

  function send(ws: ServerWebSocket<ServerContext>, message: WsOutboundMessage) {
    sendJson(ws, message);
  }

  function broadcastToRoom(roomId: string, message: WsOutboundMessage) {
    for (const [sessionId, socket] of sockets) {
      const connection = store.getConnection(sessionId);
      if (connection?.roomId === roomId) {
        send(socket, message);
      }
    }
  }

  function broadcastMeeting(roomId: string, meeting: MeetingSession | null) {
    broadcastToRoom(roomId, {
      type: "meeting.updated",
      meeting,
    });
  }

  function broadcastPresence(presence: PresenceSnapshot) {
    broadcastToRoom(presence.roomId, {
      type: "presence.updated",
      snapshot: presence,
    });
  }

  function broadcastNotes(roomId: string, notes: SharedNote[]) {
    broadcastToRoom(roomId, {
      type: "notes.updated",
      roomId,
      notes,
    });
  }

  function broadcastControl(roomId: string, capability: ControlCapability) {
    broadcastToRoom(roomId, {
      type: "control.updated",
      roomId,
      capability,
    });
  }

  function emitNativeControlResult(roomId: string, event: ControlEvent) {
    broadcastToRoom(roomId, {
      type: "native.control.result",
      roomId,
      supported: false,
      message: `macOS native injection bridge not wired yet for ${event.type}. Event recorded at Bun boundary.`,
    });
  }

  let server:
    | ReturnType<typeof Bun.serve<ServerContext>>
    | null = null;

  try {
    server = Bun.serve<ServerContext>({
      port: APP_SERVER_PORT,
      hostname: "127.0.0.1",
      async fetch(request, serverRef) {
        const url = new URL(request.url);

        if (request.method === "OPTIONS") {
          return json({});
        }

        if (url.pathname === "/health") {
          return json({ ok: true, origin: APP_SERVER_ORIGIN });
        }

        if (url.pathname === "/ws") {
          const token = url.searchParams.get("token");
          if (!token) {
            return errorResponse("Missing auth token", 401);
          }

          const sessionId = randomUUID();
          const upgraded = serverRef.upgrade(request, {
            data: {
              sessionId,
              token,
            },
          });

          return upgraded ? undefined : errorResponse("WebSocket upgrade failed", 500);
        }

        if (url.pathname === "/ws/poc") {
          const roomId = url.searchParams.get("roomId");
          const peerId = url.searchParams.get("peerId");

          if (!roomId || !peerId) {
            return errorResponse("Missing roomId or peerId", 400);
          }

          const upgraded = serverRef.upgrade(request, {
            data: {
              kind: "poc",
              peerId,
              roomId,
              sessionId: peerId,
              token: "poc",
            },
          });

          return upgraded ? undefined : errorResponse("POC WebSocket upgrade failed", 500);
        }

        if (url.pathname === "/api/auth/demo" && request.method === "POST") {
          const body = createSessionBodySchema.safeParse(await request.json());
          if (!body.success) {
            return errorResponse(body.error.message);
          }

          const snapshot = await store.createOrResumeSession(body.data);
          return json(snapshot);
        }

        if (url.pathname === "/api/bootstrap" && request.method === "GET") {
          const token = request.headers.get("authorization")?.replace("Bearer ", "");
          if (!token) {
            return errorResponse("Missing session token", 401);
          }

          try {
            return json(store.buildSnapshot(token, url.searchParams.get("roomId")));
          } catch (error) {
            return errorResponse(
              error instanceof Error ? error.message : "Unable to load snapshot",
              401,
            );
          }
        }

        if (url.pathname === "/api/poc/state" && request.method === "GET") {
          return json(pocDesktopState);
        }

        if (url.pathname === "/api/poc/state" && request.method === "POST") {
          const payload = (await request.json()) as POCDesktopState;
          Object.assign(pocDesktopState, payload);
          applyPOCDesktopState?.(pocDesktopState);
          return json(pocDesktopState);
        }

        if (url.pathname === "/api/poc/overlay" && request.method === "POST") {
          const payload = (await request.json()) as POCOverlayState;
          Object.assign(pocOverlayState, payload);
          applyPOCOverlayState?.(pocOverlayState);
          return json(pocOverlayState);
        }

        return errorResponse("Route not found", 404);
      },
      websocket: {
        async open(ws) {
          if (ws.data.kind === "poc") {
            const roomId = ws.data.roomId!;
            const peerId = ws.data.peerId!;
            const room =
              pocRooms.get(roomId) ?? new Map<string, ServerWebSocket<ServerContext>>();
            const peers = [...room.keys()];

            room.set(peerId, ws);
            pocRooms.set(roomId, room);

            sendJson(ws, {
              type: "poc.peers",
              peers,
              roomId,
            });

            for (const [existingPeerId, socket] of room) {
              if (existingPeerId !== peerId) {
                sendJson(socket, {
                  type: "poc.peer-joined",
                  peerId,
                  roomId,
                });
              }
            }
            return;
          }

          try {
            const snapshot = await store.attachConnection({
              token: ws.data.token,
              sessionId: ws.data.sessionId,
            });

            sockets.set(ws.data.sessionId, ws);
            send(ws, { type: "workspace.bootstrap", snapshot });
          } catch (error) {
            send(ws, {
              type: "system.error",
              message: error instanceof Error ? error.message : "Connection rejected",
            });
            ws.close();
          }
        },
        async close(ws) {
          if (ws.data.kind === "poc") {
            const roomId = ws.data.roomId!;
            const peerId = ws.data.peerId!;
            const room = pocRooms.get(roomId);

            room?.delete(peerId);
            if (room && room.size === 0) {
              pocRooms.delete(roomId);
            }

            if (room) {
              for (const socket of room.values()) {
                sendJson(socket, {
                  type: "poc.peer-left",
                  peerId,
                  roomId,
                });
              }
            }
            return;
          }

          sockets.delete(ws.data.sessionId);
          const result = store.detachConnection(ws.data.sessionId);

          if (result) {
            broadcastMeeting(result.presence.roomId, result.meeting);
            broadcastPresence(result.presence);
          }
        },
        async message(ws, rawMessage) {
          const rawText =
            typeof rawMessage === "string"
              ? rawMessage
              : Buffer.from(rawMessage).toString("utf8");

          if (ws.data.kind === "poc") {
            const message = JSON.parse(rawText) as
              | {
                  payload: unknown;
                  targetPeerId: string;
                  type: "poc.signal";
                }
              | {
                  roomId: string;
                  type: "poc.ping";
                };

            if (message.type === "poc.signal") {
              const room = pocRooms.get(ws.data.roomId!);
              const target = room?.get(message.targetPeerId);
              if (target) {
                sendJson(target, {
                  fromPeerId: ws.data.peerId,
                  payload: message.payload,
                  roomId: ws.data.roomId,
                  type: "poc.signal",
                });
              }
            }

            return;
          }

          const parsed = wsInboundMessageSchema.safeParse(JSON.parse(rawText));

          if (!parsed.success) {
            send(ws, {
              type: "system.error",
              message: parsed.error.message,
            });
            return;
          }

          const message = parsed.data;

          switch (message.type) {
          case "presence.heartbeat": {
            const presence = await store.updatePresence({
              sessionId: ws.data.sessionId,
              roomId: message.roomId,
              state: message.state,
            });

            if (presence) {
              broadcastPresence(presence);
            }
            return;
          }

          case "meeting.join": {
            const result = await store.joinMeeting({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
            });
            broadcastMeeting(message.roomId, result.meeting);
            broadcastPresence(result.presence);
            const snapshot = store.buildSnapshot(ws.data.token, message.roomId);
            send(ws, { type: "workspace.bootstrap", snapshot });
            return;
          }

          case "meeting.leave": {
            const result = store.leaveMeeting({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
            });
            if (result) {
              broadcastMeeting(message.roomId, result.meeting);
              broadcastPresence(result.presence);
            }
            return;
          }

          case "meeting.share.start": {
            const meeting = await store.startShare({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
              streamLabel: message.streamLabel,
            });
            broadcastMeeting(message.roomId, meeting);
            return;
          }

          case "meeting.share.stop": {
            const meeting = await store.stopShare({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
            });
            broadcastMeeting(message.roomId, meeting);
            return;
          }

          case "meeting.audio.set": {
            const meeting = await store.setParticipantAudio({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
              audioEnabled: message.audioEnabled,
            });
            broadcastMeeting(message.roomId, meeting);
            return;
          }

          case "signal.relay": {
            const target = sockets.get(message.toSessionId);
            if (!target) {
              return;
            }

            send(target, {
              type: "signal.forward",
              roomId: message.roomId,
              fromSessionId: ws.data.sessionId,
              payload: message.payload,
            });
            return;
          }

          case "notes.update": {
            const connection = store.getConnection(ws.data.sessionId);
            if (!connection) {
              return;
            }

            const notes = await store.upsertNote({
              roomId: message.roomId,
              noteId: message.noteId,
              authorUserId: connection.userId,
              body: message.body,
            });
            broadcastNotes(message.roomId, notes);
            return;
          }

          case "control.request": {
            const meeting = store.requestControl({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
            });
            broadcastMeeting(message.roomId, meeting);
            broadcastToRoom(message.roomId, {
              type: "control.requested",
              roomId: message.roomId,
              controllerSessionId: ws.data.sessionId,
            });
            return;
          }

          case "control.grant": {
            const capability = await store.grantControl({
              roomId: message.roomId,
              controllerSessionId: message.controllerSessionId,
            });
            const meeting = store.getMeetingForRoom(message.roomId);
            Utils.showNotification({
              title: "Control granted",
              body: "A participant can now drive the session.",
            });
            if (meeting) {
              broadcastMeeting(message.roomId, meeting);
            }
            broadcastControl(message.roomId, capability);
            return;
          }

          case "control.revoke": {
            const capability = await store.revokeControl({
              roomId: message.roomId,
            });
            const meeting = store.getMeetingForRoom(message.roomId);
            if (meeting) {
              broadcastMeeting(message.roomId, meeting);
            }
            broadcastControl(message.roomId, capability);
            return;
          }

          case "control.event": {
            const latencyMs = Math.max(0, Date.now() - message.sentAt);
            const capability = store.recordControlLatency({
              roomId: message.roomId,
              sessionId: ws.data.sessionId,
              latencyMs,
            });

            if (capability) {
              send(ws, {
                type: "control.ack",
                roomId: message.roomId,
                eventType: message.event.type,
                latencyMs,
              });
              broadcastControl(message.roomId, capability);
            }

            emitNativeControlResult(message.roomId, message.event);
            return;
          }
          }
        },
      },
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EADDRINUSE") {
      return {
        origin: APP_SERVER_ORIGIN,
        port: APP_SERVER_PORT,
        setPOCDesktopStateListener(listener: (state: POCDesktopState) => void) {
          listener(pocDesktopState);
        },
        setPOCOverlayStateListener(listener: (state: POCOverlayState) => void) {
          listener(pocOverlayState);
        },
        stop() {},
      };
    }

    throw error;
  }

  return {
    origin: APP_SERVER_ORIGIN,
    port: APP_SERVER_PORT,
    setPOCDesktopStateListener(listener: (state: POCDesktopState) => void) {
      applyPOCDesktopState = listener;
      listener(pocDesktopState);
    },
    setPOCOverlayStateListener(listener: (state: POCOverlayState) => void) {
      applyPOCOverlayState = listener;
      listener(pocOverlayState);
    },
    stop() {
      server?.stop(true);
    },
  };
}
