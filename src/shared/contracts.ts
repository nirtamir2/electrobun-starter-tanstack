import { z } from "zod";

export const APP_SERVER_PORT = 8787;
export const APP_SERVER_ORIGIN = `http://127.0.0.1:${APP_SERVER_PORT}`;
export const APP_SERVER_WS_ORIGIN = `ws://127.0.0.1:${APP_SERVER_PORT}`;
export const APP_DATA_VERSION = 1;

export const presenceStateSchema = z.enum([
  "offline",
  "idle",
  "ready",
  "in-session",
  "sharing",
]);

export const controlStatusSchema = z.enum([
  "idle",
  "requested",
  "granted",
  "revoked",
]);

export const userProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().min(2),
  role: z.enum(["host", "member"]),
  avatarHue: z.number().int().min(0).max(360),
  tagline: z.string(),
  createdAt: z.string(),
  lastSeenAt: z.string(),
});

export const authSessionSchema = z.object({
  token: z.string(),
  userId: z.string(),
  workspaceId: z.string(),
  expiresAt: z.string(),
});

export const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string(),
  accent: z.string(),
  createdAt: z.string(),
});

export const roomSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.enum(["focus", "launch", "support", "design"]),
  participantIds: z.array(z.string()),
  activeMeetingId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const participantSchema = z.object({
  userId: z.string(),
  sessionId: z.string(),
  presence: presenceStateSchema,
  joinedAt: z.string(),
  isHost: z.boolean(),
  isScreenSharing: z.boolean(),
  audioEnabled: z.boolean(),
  videoEnabled: z.boolean(),
  control: controlStatusSchema,
});

export const screenShareTrackSchema = z.object({
  ownerSessionId: z.string(),
  streamLabel: z.string(),
  startedAt: z.string(),
  kind: z.literal("display"),
});

export const controlCapabilitySchema = z.object({
  roomId: z.string(),
  hostSessionId: z.string(),
  controllerSessionId: z.string().nullable(),
  grantedAt: z.string().nullable(),
  lastEventAt: z.string().nullable(),
  lastLatencyMs: z.number().nullable(),
});

export const sharedNoteSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  authorUserId: z.string(),
  body: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const meetingSessionSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  hostUserId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  participantSessions: z.array(participantSchema),
  activeShare: screenShareTrackSchema.nullable(),
  control: controlCapabilitySchema,
});

export const presenceSnapshotSchema = z.object({
  roomId: z.string(),
  onlineUserIds: z.array(z.string()),
  activeMeetingId: z.string().nullable(),
});

export const workspaceSnapshotSchema = z.object({
  session: authSessionSchema,
  me: userProfileSchema,
  workspace: workspaceSchema,
  rooms: z.array(roomSchema),
  contacts: z.array(userProfileSchema),
  notes: z.array(sharedNoteSchema),
  presence: z.array(presenceSnapshotSchema),
  activeMeeting: meetingSessionSchema.nullable(),
});

export const controlEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("pointer"),
    x: z.number(),
    y: z.number(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("click"),
    x: z.number(),
    y: z.number(),
    button: z.enum(["left", "middle", "right"]),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("scroll"),
    deltaX: z.number(),
    deltaY: z.number(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("keypress"),
    key: z.string(),
    meta: z.boolean(),
    alt: z.boolean(),
    shift: z.boolean(),
    ctrl: z.boolean(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("focus"),
    target: z.string(),
    timestamp: z.number(),
  }),
]);

export const signalPayloadSchema = z.discriminatedUnion("signalType", [
  z.object({
    signalType: z.literal("offer"),
    sdp: z.string(),
  }),
  z.object({
    signalType: z.literal("answer"),
    sdp: z.string(),
  }),
  z.object({
    signalType: z.literal("candidate"),
    candidate: z.string(),
    sdpMid: z.string().nullable(),
    sdpMLineIndex: z.number().nullable(),
  }),
  z.object({
    signalType: z.literal("bye"),
  }),
]);

export const wsInboundMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("presence.heartbeat"),
    roomId: z.string().nullable(),
    state: presenceStateSchema,
  }),
  z.object({
    type: z.literal("meeting.join"),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("meeting.leave"),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("meeting.share.start"),
    roomId: z.string(),
    streamLabel: z.string(),
  }),
  z.object({
    type: z.literal("meeting.share.stop"),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("meeting.audio.set"),
    roomId: z.string(),
    audioEnabled: z.boolean(),
  }),
  z.object({
    type: z.literal("signal.relay"),
    roomId: z.string(),
    toSessionId: z.string(),
    payload: signalPayloadSchema,
  }),
  z.object({
    type: z.literal("notes.update"),
    roomId: z.string(),
    noteId: z.string().nullable(),
    body: z.string().min(1),
  }),
  z.object({
    type: z.literal("control.request"),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("control.grant"),
    roomId: z.string(),
    controllerSessionId: z.string(),
  }),
  z.object({
    type: z.literal("control.revoke"),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("control.event"),
    roomId: z.string(),
    event: controlEventSchema,
    sentAt: z.number(),
  }),
]);

export const wsOutboundMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("workspace.bootstrap"),
    snapshot: workspaceSnapshotSchema,
  }),
  z.object({
    type: z.literal("presence.updated"),
    snapshot: presenceSnapshotSchema,
  }),
  z.object({
    type: z.literal("meeting.updated"),
    meeting: meetingSessionSchema.nullable(),
  }),
  z.object({
    type: z.literal("notes.updated"),
    roomId: z.string(),
    notes: z.array(sharedNoteSchema),
  }),
  z.object({
    type: z.literal("signal.forward"),
    roomId: z.string(),
    fromSessionId: z.string(),
    payload: signalPayloadSchema,
  }),
  z.object({
    type: z.literal("control.requested"),
    roomId: z.string(),
    controllerSessionId: z.string(),
  }),
  z.object({
    type: z.literal("control.updated"),
    roomId: z.string(),
    capability: controlCapabilitySchema,
  }),
  z.object({
    type: z.literal("control.ack"),
    roomId: z.string(),
    eventType: z.string(),
    latencyMs: z.number(),
  }),
  z.object({
    type: z.literal("native.control.result"),
    roomId: z.string(),
    supported: z.boolean(),
    message: z.string(),
  }),
  z.object({
    type: z.literal("system.error"),
    message: z.string(),
  }),
]);

export const createSessionBodySchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
});

export const joinRoomBodySchema = z.object({
  roomId: z.string(),
});

export const updateNoteBodySchema = z.object({
  roomId: z.string(),
  noteId: z.string().nullable(),
  body: z.string().min(1),
});

export type PresenceState = z.infer<typeof presenceStateSchema>;
export type ControlStatus = z.infer<typeof controlStatusSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Room = z.infer<typeof roomSchema>;
export type Participant = z.infer<typeof participantSchema>;
export type ScreenShareTrack = z.infer<typeof screenShareTrackSchema>;
export type ControlCapability = z.infer<typeof controlCapabilitySchema>;
export type SharedNote = z.infer<typeof sharedNoteSchema>;
export type MeetingSession = z.infer<typeof meetingSessionSchema>;
export type PresenceSnapshot = z.infer<typeof presenceSnapshotSchema>;
export type WorkspaceSnapshot = z.infer<typeof workspaceSnapshotSchema>;
export type ControlEvent = z.infer<typeof controlEventSchema>;
export type SignalPayload = z.infer<typeof signalPayloadSchema>;
export type WsInboundMessage = z.infer<typeof wsInboundMessageSchema>;
export type WsOutboundMessage = z.infer<typeof wsOutboundMessageSchema>;
export type CreateSessionBody = z.infer<typeof createSessionBodySchema>;
export type JoinRoomBody = z.infer<typeof joinRoomBodySchema>;
export type UpdateNoteBody = z.infer<typeof updateNoteBodySchema>;
