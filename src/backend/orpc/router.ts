import { ORPCError, os } from "@orpc/server";
import { createInviteInputSchema, createInviteOutputSchema, createRoomInputSchema, createRoomOutputSchema, getRoomInputSchema, getRoomOutputSchema, joinRoomInputSchema, joinRoomOutputSchema, listRoomsOutputSchema, startMeetingInputSchema, startMeetingOutputSchema } from "@shared/domain/rooms";
import { RoomJoinPolicy, RoomRole } from "@prisma/client";
import { env } from "../env";
import { createInvite, createRoom, ensureActiveMeeting, getRoomBySlugForUser, joinRoomByInviteCode, listRoomsForUser } from "../domain/room-service";

type RpcContext = {
  session: {
    session: {
      id: string;
    };
    user: {
      email: string;
      id: string;
      name: string;
    };
  } | null;
};

function requireSession(context: RpcContext) {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED", {
      message: "You must be signed in to access Deskra rooms.",
    });
  }

  return context.session;
}

type SerializableRoom = {
  _count?: {
    memberships: number;
  };
  createdAt: Date;
  description: string | null;
  hostId: string;
  id: string;
  inviteCode: string;
  joinPolicy: RoomJoinPolicy;
  memberships: Array<{
    joinedAt: Date;
    role: RoomRole;
    userId: string;
  }>;
  name: string;
  slug: string;
};

function serializeRoomDetail(room: SerializableRoom | null, userId: string) {
  if (!room) {
    return null;
  }

  const membership = room.memberships.find((item) => item.userId === userId) ?? null;
  return {
    description: room.description,
    createdAt: room.createdAt.toISOString(),
    hostId: room.hostId,
    id: room.id,
    inviteCode: room.inviteCode,
    joinPolicy: room.joinPolicy,
    memberCount: room._count?.memberships ?? room.memberships.length,
    membership: membership
      ? {
          joinedAt: membership.joinedAt.toISOString(),
          role: membership.role,
        }
      : null,
    name: room.name,
    slug: room.slug,
  };
}

const base = os.$context<RpcContext>();

const roomList = base.output(listRoomsOutputSchema).handler(async ({ context }) => {
  const session = requireSession(context);
  const rooms = await listRoomsForUser(session.user.id);

  return {
    rooms: rooms.map((room) => ({
      createdAt: room.createdAt.toISOString(),
      hostId: room.hostId,
      id: room.id,
      inviteCode: room.inviteCode,
      joinPolicy: room.joinPolicy,
      memberCount: room._count.memberships,
      name: room.name,
      slug: room.slug,
    })),
  };
});

const roomCreate = base.input(createRoomInputSchema).output(createRoomOutputSchema).handler(async ({ context, input }) => {
  const session = requireSession(context);
  const room = await createRoom({
    description: input.description,
    hostId: session.user.id,
    joinPolicy: input.joinPolicy as RoomJoinPolicy,
    name: input.name,
  });

  return {
    room: {
      createdAt: room.createdAt.toISOString(),
      description: room.description,
      hostId: room.hostId,
      id: room.id,
      inviteCode: room.inviteCode,
      joinPolicy: room.joinPolicy,
      memberCount: room._count.memberships,
      membership: {
        joinedAt: room.memberships[0]?.joinedAt.toISOString() ?? room.createdAt.toISOString(),
        role: room.memberships[0]?.role ?? "HOST",
      },
      name: room.name,
      slug: room.slug,
    },
  };
});

const roomGet = base.input(getRoomInputSchema).output(getRoomOutputSchema).handler(async ({ context, input }) => {
  const session = requireSession(context);
  const payload = await getRoomBySlugForUser(input.slug, session.user.id);
  const serialized = serializeRoomDetail(payload, session.user.id);

  if (!payload || !serialized) {
    throw new ORPCError("NOT_FOUND", {
      message: `Room ${input.slug} does not exist.`,
    });
  }

  return {
    activeMeeting: payload.meetings[0]
      ? {
          hostId: payload.meetings[0].hostId,
          id: payload.meetings[0].id,
          roomId: payload.meetings[0].roomId,
          startedAt: payload.meetings[0].startedAt?.toISOString() ?? null,
          status: payload.meetings[0].status,
        }
      : null,
    room: serialized,
  };
});

const roomCreateInvite = base.input(createInviteInputSchema).output(createInviteOutputSchema).handler(async ({ context, input }) => {
  const session = requireSession(context);
  const invite = await createInvite({
    createdById: session.user.id,
    roomId: input.roomId,
  });

  return {
    expiresAt: invite.expiresAt?.toISOString() ?? null,
    inviteCode: invite.room.inviteCode,
    inviteUrl: `${env.DESKRA_APP_URL.replace(/\/$/, "")}/join/${invite.room.slug}?invite=${invite.token}`,
    token: invite.token,
  };
});

const roomStartMeeting = base.input(startMeetingInputSchema).output(startMeetingOutputSchema).handler(async ({ context, input }) => {
  const session = requireSession(context);
  const meeting = await ensureActiveMeeting({
    hostId: session.user.id,
    roomId: input.roomId,
  });

  return {
    meeting: {
      hostId: meeting.hostId,
      id: meeting.id,
      roomId: meeting.roomId,
      startedAt: meeting.startedAt?.toISOString() ?? null,
      status: meeting.status,
    },
  };
});

const roomJoin = base.input(joinRoomInputSchema).output(joinRoomOutputSchema).handler(async ({ context, input }) => {
  const session = requireSession(context);
  const room = await joinRoomByInviteCode({
    invite: input.invite,
    userId: session.user.id,
  });

  const serialized = serializeRoomDetail(room, session.user.id);
  if (!serialized) {
    throw new ORPCError("NOT_FOUND", {
      message: "Invite code is invalid.",
    });
  }

  return {
    room: serialized,
  };
});

export const rpcRouter = {
  room: {
    create: roomCreate,
    createInvite: roomCreateInvite,
    get: roomGet,
    join: roomJoin,
    list: roomList,
    startMeeting: roomStartMeeting,
  },
};

export type DeskraRpcRouter = typeof rpcRouter;
