import { MeetingStatus, RoomJoinPolicy, RoomRole } from "@prisma/client";
import { nanoid } from "nanoid";
import { prisma } from "../db";

function slugifyRoomName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function createUniqueRoomSlug(name: string) {
  const base = slugifyRoomName(name) || "deskra-room";
  let candidate = base;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const existing = await prisma.room.findUnique({
      select: { id: true },
      where: { slug: candidate },
    });

    if (!existing) {
      return candidate;
    }

    candidate = `${base}-${nanoid(5).toLowerCase()}`;
  }

  return `${base}-${nanoid(8).toLowerCase()}`;
}

export async function createRoom(params: {
  description?: string;
  hostId: string;
  joinPolicy: RoomJoinPolicy;
  name: string;
}) {
  const slug = await createUniqueRoomSlug(params.name);

  return prisma.room.create({
    data: {
      description: params.description,
      hostId: params.hostId,
      inviteCode: nanoid(10),
      joinPolicy: params.joinPolicy,
      memberships: {
        create: {
          role: RoomRole.HOST,
          userId: params.hostId,
        },
      },
      name: params.name,
      slug,
    },
    include: {
      _count: {
        select: {
          memberships: true,
        },
      },
      memberships: {
        select: {
          joinedAt: true,
          role: true,
          userId: true,
        },
      },
    },
  });
}

export async function listRoomsForUser(userId: string) {
  return prisma.room.findMany({
    include: {
      _count: {
        select: {
          memberships: true,
        },
      },
    },
    orderBy: {
      updatedAt: "desc",
    },
    where: {
      memberships: {
        some: {
          userId,
        },
      },
    },
  });
}

export async function getRoomBySlugForUser(slug: string, userId: string) {
  return prisma.room.findUnique({
    include: {
      _count: {
        select: {
          memberships: true,
        },
      },
      memberships: {
        select: {
          joinedAt: true,
          role: true,
          userId: true,
        },
        where: {
          userId,
        },
      },
      meetings: {
        orderBy: {
          createdAt: "desc",
        },
        select: {
          hostId: true,
          id: true,
          roomId: true,
          startedAt: true,
          status: true,
        },
        take: 1,
      },
    },
    where: {
      slug,
    },
  });
}

export async function createInvite(params: {
  createdById: string;
  roomId: string;
}) {
  return prisma.roomInvite.create({
    data: {
      createdById: params.createdById,
      roomId: params.roomId,
      token: nanoid(24),
    },
    include: {
      room: {
        select: {
          inviteCode: true,
          slug: true,
        },
      },
    },
  });
}

export async function ensureActiveMeeting(params: {
  hostId: string;
  roomId: string;
}) {
  const existing = await prisma.meeting.findFirst({
    orderBy: {
      createdAt: "desc",
    },
    select: {
      hostId: true,
      id: true,
      roomId: true,
      startedAt: true,
      status: true,
    },
    where: {
      roomId: params.roomId,
      status: {
        in: [MeetingStatus.IDLE, MeetingStatus.LIVE],
      },
    },
  });

  if (existing) {
    if (existing.status === MeetingStatus.LIVE) {
      return existing;
    }

    return prisma.meeting.update({
      data: {
        startedAt: existing.startedAt ?? new Date(),
        status: MeetingStatus.LIVE,
      },
      select: {
        hostId: true,
        id: true,
        roomId: true,
        startedAt: true,
        status: true,
      },
      where: {
        id: existing.id,
      },
    });
  }

  return prisma.meeting.create({
    data: {
      hostId: params.hostId,
      roomId: params.roomId,
      startedAt: new Date(),
      status: MeetingStatus.LIVE,
    },
    select: {
      hostId: true,
      id: true,
      roomId: true,
      startedAt: true,
      status: true,
    },
  });
}

export async function joinRoomByInviteCode(params: {
  invite: string;
  userId: string;
}) {
  const inviteRecord = await prisma.roomInvite.findUnique({
    include: {
      room: {
        select: {
          id: true,
        },
      },
    },
    where: {
      token: params.invite,
    },
  });

  const room = await prisma.room.findUnique({
    include: {
      memberships: {
        select: {
          joinedAt: true,
          role: true,
          userId: true,
        },
        where: {
          userId: params.userId,
        },
      },
    },
    where: inviteRecord
      ? {
          id: inviteRecord.room.id,
        }
      : {
          inviteCode: params.invite,
        },
  });

  if (!room) {
    return null;
  }

  if (room.memberships.length === 0) {
    await prisma.roomMember.create({
      data: {
        role: room.joinPolicy === RoomJoinPolicy.OPEN ? RoomRole.MEMBER : RoomRole.VIEWER,
        roomId: room.id,
        userId: params.userId,
      },
    });
  }

  return prisma.room.findUnique({
    include: {
      _count: {
        select: {
          memberships: true,
        },
      },
      memberships: {
        select: {
          joinedAt: true,
          role: true,
          userId: true,
        },
        where: {
          userId: params.userId,
        },
      },
    },
    where: {
      id: room.id,
    },
  });
}
