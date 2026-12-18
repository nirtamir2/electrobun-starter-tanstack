import { mkdirSync } from "node:fs";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  APP_DATA_VERSION,
  type AuthSession,
  type ControlCapability,
  type MeetingSession,
  type Room,
  type SharedNote,
  type UserProfile,
  type Workspace,
} from "../../shared/contracts";

export interface PersistedState {
  version: number;
  workspace: Workspace;
  users: UserProfile[];
  rooms: Room[];
  sessions: AuthSession[];
  meetings: MeetingSession[];
  notes: SharedNote[];
}

const dbPath = join(process.cwd(), ".deskra", "multi-app-db.json");

function nowIso() {
  return new Date().toISOString();
}

function createUser(
  name: string,
  email: string,
  role: "host" | "member",
  avatarHue: number,
  tagline: string,
): UserProfile {
  const createdAt = nowIso();

  return {
    id: randomUUID(),
    email,
    name,
    role,
    avatarHue,
    tagline,
    createdAt,
    lastSeenAt: createdAt,
  };
}

function createRoom(
  workspaceId: string,
  title: string,
  summary: string,
  category: Room["category"],
  participantIds: string[],
): Room {
  const now = nowIso();

  return {
    id: randomUUID(),
    workspaceId,
    title,
    summary,
    category,
    participantIds,
    activeMeetingId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function createControl(roomId: string): ControlCapability {
  return {
    roomId,
    hostSessionId: "",
    controllerSessionId: null,
    grantedAt: null,
    lastEventAt: null,
    lastLatencyMs: null,
  };
}

function seedState(): PersistedState {
  const createdAt = nowIso();
  const workspace: Workspace = {
    id: randomUUID(),
    name: "Northstar Desk",
    handle: "northstar",
    accent: "#7df9c7",
    createdAt,
  };

  const users = [
    createUser("Nora Hale", "nora@northstar.team", "host", 165, "Runs launch rooms and handles customer escalations."),
    createUser("Tayo Brooks", "tayo@northstar.team", "member", 28, "Owns product demos and channel onboarding."),
    createUser("Lena Voss", "lena@northstar.team", "member", 244, "Design systems and pre-sales pairing."),
    createUser("Mason Vale", "mason@northstar.team", "member", 330, "Support bridge and incident war-room handoff."),
    createUser("Iris Cole", "iris@northstar.team", "member", 48, "Customer success lead for pilot accounts."),
  ];

  const [nora, tayo, lena, mason, iris] = users as [
    UserProfile,
    UserProfile,
    UserProfile,
    UserProfile,
    UserProfile,
  ];
  const rooms = [
    createRoom(
      workspace.id,
      "Launch Room",
      "Product walkthroughs, pricing calls, and live control handoffs.",
      "launch",
      [nora.id, tayo.id, lena.id],
    ),
    createRoom(
      workspace.id,
      "Focus Studio",
      "Heads-down pairing with persistent notes and async catch-up.",
      "focus",
      [nora.id, lena.id, iris.id],
    ),
    createRoom(
      workspace.id,
      "Support Bridge",
      "High-touch troubleshooting and remote session recovery.",
      "support",
      [nora.id, mason.id, iris.id],
    ),
  ];

  const meetings: MeetingSession[] = rooms.map((room, index) => ({
    id: randomUUID(),
    roomId: room.id,
    hostUserId: room.participantIds[0]!,
    startedAt: createdAt,
    endedAt: null,
    participantSessions: [],
    activeShare: null,
    control: createControl(room.id),
  }));

  const roomsWithMeetings = rooms.map((room, index) => ({
    ...room,
    activeMeetingId: meetings[index]?.id ?? null,
  }));

  const notes: SharedNote[] = [
    {
      id: randomUUID(),
      roomId: roomsWithMeetings[0]!.id,
      authorUserId: nora.id,
      body: "Pin the join code in the room header before every launch demo.",
      createdAt,
      updatedAt: createdAt,
    },
    {
      id: randomUUID(),
      roomId: roomsWithMeetings[0]!.id,
      authorUserId: tayo.id,
      body: "Prep fallback slides if display capture permission is denied.",
      createdAt,
      updatedAt: createdAt,
    },
    {
      id: randomUUID(),
      roomId: roomsWithMeetings[1]!.id,
      authorUserId: lena.id,
      body: "Use shared notes for component decisions instead of chat screenshots.",
      createdAt,
      updatedAt: createdAt,
    },
  ];

  return {
    version: APP_DATA_VERSION,
    workspace,
    users,
    rooms: roomsWithMeetings,
    sessions: [],
    meetings,
    notes,
  };
}

export async function loadState(): Promise<PersistedState> {
  if (!existsSync(dbPath)) {
    const state = seedState();
    await saveState(state);
    return state;
  }

  const file = Bun.file(dbPath);
  const parsed = (await file.json()) as PersistedState;

  if (parsed.version !== APP_DATA_VERSION) {
    const state = seedState();
    await saveState(state);
    return state;
  }

  return parsed;
}

export async function saveState(state: PersistedState) {
  mkdirSync(dirname(dbPath), { recursive: true });
  await Bun.write(dbPath, JSON.stringify(state, null, 2));
}
