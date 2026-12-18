import { z } from "zod";

export const roomRoleSchema = z.enum(["HOST", "ADMIN", "MEMBER", "VIEWER"]);
export const roomJoinPolicySchema = z.enum(["OPEN", "INVITE_ONLY", "APPROVAL_REQUIRED"]);
export const meetingStatusSchema = z.enum(["IDLE", "LIVE", "ENDED"]);
export const controlStateSchema = z.enum(["IDLE", "REQUESTED", "GRANTED", "REVOKED"]);

export const roomSummarySchema = z.object({
  createdAt: z.string(),
  hostId: z.string(),
  id: z.string(),
  inviteCode: z.string(),
  joinPolicy: roomJoinPolicySchema,
  memberCount: z.number().int().nonnegative(),
  name: z.string(),
  slug: z.string(),
});

export const roomDetailSchema = roomSummarySchema.extend({
  description: z.string().nullable(),
  membership: z
    .object({
      joinedAt: z.string(),
      role: roomRoleSchema,
    })
    .nullable(),
});

export const meetingSummarySchema = z.object({
  hostId: z.string(),
  id: z.string(),
  roomId: z.string(),
  startedAt: z.string().nullable(),
  status: meetingStatusSchema,
});

export const createRoomInputSchema = z.object({
  description: z.string().max(500).optional(),
  joinPolicy: roomJoinPolicySchema.default("INVITE_ONLY"),
  name: z.string().min(3).max(64),
});

export const createRoomOutputSchema = z.object({
  room: roomDetailSchema,
});

export const listRoomsOutputSchema = z.object({
  rooms: z.array(roomSummarySchema),
});

export const getRoomInputSchema = z.object({
  slug: z.string().min(2),
});

export const getRoomOutputSchema = z.object({
  activeMeeting: meetingSummarySchema.nullable(),
  room: roomDetailSchema,
});

export const startMeetingInputSchema = z.object({
  roomId: z.string().min(1),
});

export const startMeetingOutputSchema = z.object({
  meeting: meetingSummarySchema,
});

export const createInviteInputSchema = z.object({
  roomId: z.string().min(1),
});

export const createInviteOutputSchema = z.object({
  expiresAt: z.string().nullable(),
  inviteCode: z.string(),
  inviteUrl: z.string(),
  token: z.string(),
});

export const joinRoomInputSchema = z.object({
  invite: z.string().min(4),
});

export const joinRoomOutputSchema = z.object({
  room: roomDetailSchema,
});
