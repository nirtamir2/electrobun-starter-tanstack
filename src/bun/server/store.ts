import { randomUUID } from "node:crypto";
import {
  type AuthSession,
  type ControlCapability,
  type ControlEvent,
  type MeetingSession,
  type Participant,
  type PresenceSnapshot,
  type PresenceState,
  type Room,
  type SharedNote,
  type UserProfile,
  type WorkspaceSnapshot,
} from "../../shared/contracts";
import { loadState, saveState, type PersistedState } from "./persistence";

interface ConnectionState {
  sessionToken: string;
  sessionId: string;
  userId: string;
  roomId: string | null;
  presence: PresenceState;
}

function nowIso() {
  return new Date().toISOString();
}

export class CollaborationStore {
  #state!: PersistedState;
  #connections = new Map<string, ConnectionState>();

  static async create() {
    const store = new CollaborationStore();
    store.#state = await loadState();
    return store;
  }

  getSession(token: string) {
    return this.#state.sessions.find((session) => session.token === token) ?? null;
  }

  getUser(userId: string) {
    return this.#state.users.find((user) => user.id === userId) ?? null;
  }

  getRoom(roomId: string) {
    return this.#state.rooms.find((room) => room.id === roomId) ?? null;
  }

  getMeetingForRoom(roomId: string) {
    return this.#state.meetings.find((meeting) => meeting.roomId === roomId && meeting.endedAt == null) ?? null;
  }

  listRoomNotes(roomId: string) {
    return this.#state.notes
      .filter((note) => note.roomId === roomId)
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
  }

  async createOrResumeSession(input: { email: string; name: string }) {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    const existingUser = this.#state.users.find((user) => user.email === email);
    const now = nowIso();
    const user =
      existingUser ??
      {
        id: randomUUID(),
        email,
        name,
        role: "member" as const,
        avatarHue: Math.floor(Math.random() * 360),
        tagline: "Joined from the desktop workspace.",
        createdAt: now,
        lastSeenAt: now,
      };

    if (!existingUser) {
      this.#state.users.push(user);
      const primaryRoom = this.#state.rooms[0];
      if (primaryRoom && !primaryRoom.participantIds.includes(user.id)) {
        primaryRoom.participantIds.push(user.id);
        primaryRoom.updatedAt = now;
      }
    } else {
      existingUser.name = name;
      existingUser.lastSeenAt = now;
    }

    const session: AuthSession = {
      token: randomUUID(),
      userId: user.id,
      workspaceId: this.#state.workspace.id,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(),
    };

    this.#state.sessions = this.#state.sessions
      .filter((existing) => existing.userId !== user.id)
      .concat(session);

    await this.persist();
    return this.buildSnapshot(session.token, null);
  }

  async persist() {
    await saveState(this.#state);
  }

  buildPresence(roomId: string): PresenceSnapshot {
    const meeting = this.getMeetingForRoom(roomId);
    const onlineUserIds = [...this.#connections.values()]
      .filter((connection) => connection.roomId === roomId || connection.presence !== "offline")
      .map((connection) => connection.userId);

    return {
      roomId,
      onlineUserIds: [...new Set(onlineUserIds)],
      activeMeetingId: meeting?.id ?? null,
    };
  }

  buildSnapshot(token: string, roomId: string | null): WorkspaceSnapshot {
    const session = this.getSession(token);
    if (!session) {
      throw new Error("Session not found");
    }

    const me = this.getUser(session.userId);
    if (!me) {
      throw new Error("User not found");
    }

    return {
      session,
      me,
      workspace: this.#state.workspace,
      rooms: this.#state.rooms,
      contacts: this.#state.users.filter((user) => user.id !== me.id),
      notes: roomId ? this.listRoomNotes(roomId) : this.#state.notes,
      presence: this.#state.rooms.map((room) => this.buildPresence(room.id)),
      activeMeeting: roomId ? this.getMeetingForRoom(roomId) : null,
    };
  }

  async attachConnection(params: { token: string; sessionId: string }) {
    const session = this.getSession(params.token);
    if (!session) {
      throw new Error("Invalid auth session");
    }

    this.#connections.set(params.sessionId, {
      sessionToken: params.token,
      sessionId: params.sessionId,
      userId: session.userId,
      roomId: null,
      presence: "ready",
    });

    return this.buildSnapshot(params.token, null);
  }

  detachConnection(sessionId: string) {
    const connection = this.#connections.get(sessionId);
    this.#connections.delete(sessionId);

    if (!connection?.roomId) {
      return null;
    }

    return this.leaveMeeting({
      roomId: connection.roomId,
      sessionId,
      suppressPersist: true,
    });
  }

  async joinMeeting(params: { roomId: string; sessionId: string }) {
    const connection = this.#connections.get(params.sessionId);
    const room = this.getRoom(params.roomId);

    if (!connection || !room) {
      throw new Error("Room session is unavailable");
    }

    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting session not found");
    }

    const participant: Participant = {
      userId: connection.userId,
      sessionId: params.sessionId,
      presence: "in-session",
      joinedAt: nowIso(),
      isHost: meeting.hostUserId === connection.userId,
      isScreenSharing: false,
      audioEnabled: true,
      videoEnabled: false,
      control: "idle",
    };

    connection.roomId = params.roomId;
    connection.presence = "in-session";
    meeting.participantSessions = meeting.participantSessions.filter(
      (existing) => existing.sessionId !== params.sessionId,
    );
    meeting.participantSessions.push(participant);
    meeting.control.hostSessionId =
      meeting.participantSessions.find((candidate) => candidate.isHost)?.sessionId ?? params.sessionId;
    room.activeMeetingId = meeting.id;
    room.updatedAt = nowIso();

    await this.persist();
    return { meeting, presence: this.buildPresence(params.roomId) };
  }

  leaveMeeting(params: { roomId: string; sessionId: string; suppressPersist?: boolean }) {
    const connection = this.#connections.get(params.sessionId);
    const meeting = this.getMeetingForRoom(params.roomId);
    const room = this.getRoom(params.roomId);

    if (!meeting || !room) {
      return null;
    }

    if (connection) {
      connection.roomId = null;
      connection.presence = "ready";
    }

    meeting.participantSessions = meeting.participantSessions.filter(
      (participant) => participant.sessionId !== params.sessionId,
    );

    if (meeting.activeShare?.ownerSessionId === params.sessionId) {
      meeting.activeShare = null;
    }

    if (meeting.control.controllerSessionId === params.sessionId) {
      meeting.control.controllerSessionId = null;
      meeting.control.grantedAt = null;
    }

    if (!params.suppressPersist) {
      void this.persist();
    }

    return { meeting, presence: this.buildPresence(params.roomId) };
  }

  async updatePresence(params: {
    sessionId: string;
    roomId: string | null;
    state: PresenceState;
  }) {
    const connection = this.#connections.get(params.sessionId);
    if (!connection) {
      return null;
    }

    connection.presence = params.state;
    if (params.roomId) {
      connection.roomId = params.roomId;
    }

    const meeting = params.roomId ? this.getMeetingForRoom(params.roomId) : null;
    if (meeting) {
      meeting.participantSessions = meeting.participantSessions.map((participant) =>
        participant.sessionId === params.sessionId
          ? {
              ...participant,
              presence: params.state,
              isScreenSharing:
                params.state === "sharing"
                  ? true
                  : meeting.activeShare?.ownerSessionId === params.sessionId,
            }
          : participant,
      );
    }

    return params.roomId ? this.buildPresence(params.roomId) : null;
  }

  async startShare(params: { roomId: string; sessionId: string; streamLabel: string }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    meeting.activeShare = {
      ownerSessionId: params.sessionId,
      streamLabel: params.streamLabel,
      startedAt: nowIso(),
      kind: "display",
    };
    meeting.participantSessions = meeting.participantSessions.map((participant) => ({
      ...participant,
      isScreenSharing: participant.sessionId === params.sessionId,
      presence: participant.sessionId === params.sessionId ? "sharing" : participant.presence,
    }));
    await this.persist();
    return meeting;
  }

  async stopShare(params: { roomId: string; sessionId: string }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    if (meeting.activeShare?.ownerSessionId === params.sessionId) {
      meeting.activeShare = null;
      meeting.participantSessions = meeting.participantSessions.map((participant) => ({
        ...participant,
        isScreenSharing: false,
        presence:
          participant.sessionId === params.sessionId && participant.presence === "sharing"
            ? "in-session"
            : participant.presence,
      }));
    }

    await this.persist();
    return meeting;
  }

  async setParticipantAudio(params: {
    roomId: string;
    sessionId: string;
    audioEnabled: boolean;
  }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    meeting.participantSessions = meeting.participantSessions.map((participant) =>
      participant.sessionId === params.sessionId
        ? {
            ...participant,
            audioEnabled: params.audioEnabled,
          }
        : participant,
    );

    await this.persist();
    return meeting;
  }

  async upsertNote(params: { roomId: string; noteId: string | null; authorUserId: string; body: string }) {
    const now = nowIso();
    const existingNote = params.noteId
      ? this.#state.notes.find((note) => note.id === params.noteId && note.roomId === params.roomId)
      : null;

    if (existingNote) {
      existingNote.body = params.body;
      existingNote.updatedAt = now;
    } else {
      this.#state.notes.push({
        id: randomUUID(),
        roomId: params.roomId,
        authorUserId: params.authorUserId,
        body: params.body,
        createdAt: now,
        updatedAt: now,
      });
    }

    await this.persist();
    return this.listRoomNotes(params.roomId);
  }

  requestControl(params: { roomId: string; sessionId: string }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    meeting.participantSessions = meeting.participantSessions.map((participant) =>
      participant.sessionId === params.sessionId
        ? { ...participant, control: "requested" }
        : participant,
    );

    return meeting;
  }

  async grantControl(params: { roomId: string; controllerSessionId: string }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    meeting.control.controllerSessionId = params.controllerSessionId;
    meeting.control.grantedAt = nowIso();
    meeting.participantSessions = meeting.participantSessions.map((participant) => ({
      ...participant,
      control:
        participant.sessionId === params.controllerSessionId
          ? "granted"
          : participant.control === "requested"
            ? "idle"
            : participant.control,
    }));

    await this.persist();
    return meeting.control;
  }

  async revokeControl(params: { roomId: string }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting) {
      throw new Error("Meeting not found");
    }

    meeting.control.controllerSessionId = null;
    meeting.control.grantedAt = null;
    meeting.participantSessions = meeting.participantSessions.map((participant) => ({
      ...participant,
      control: participant.control === "granted" ? "revoked" : "idle",
    }));

    await this.persist();
    return meeting.control;
  }

  recordControlLatency(params: { roomId: string; sessionId: string; latencyMs: number }) {
    const meeting = this.getMeetingForRoom(params.roomId);
    if (!meeting || meeting.control.controllerSessionId !== params.sessionId) {
      return null;
    }

    meeting.control.lastEventAt = nowIso();
    meeting.control.lastLatencyMs = params.latencyMs;
    return meeting.control;
  }

  getConnection(sessionId: string) {
    return this.#connections.get(sessionId) ?? null;
  }
}
