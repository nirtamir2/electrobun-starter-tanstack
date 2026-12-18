import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { CopyIcon, MonitorUpIcon, RadioTowerIcon, SparklesIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { authClient, rpcClient } from "@/lib/backend";

export default function RoomScreen() {
  const { slug } = useParams({ from: "/room/$slug" });
  const navigate = useNavigate();
  const session = authClient.useSession();

  const roomQuery = useQuery({
    enabled: Boolean(session.data?.user),
    queryFn: () =>
      rpcClient.room.get({
        slug,
      }),
    queryKey: ["room", slug],
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      rpcClient.room.createInvite({
        roomId: roomQuery.data?.room.id ?? "",
      }),
    onSuccess: async ({ inviteUrl }) => {
      await navigator.clipboard.writeText(inviteUrl);
    },
  });

  const startMeetingMutation = useMutation({
    mutationFn: async () => {
      if (!roomQuery.data?.room.id) {
        throw new Error("Room is not ready yet.");
      }

      return rpcClient.room.startMeeting({
        roomId: roomQuery.data.room.id,
      });
    },
    onSuccess: async () => {
      const base = globalThis.location.origin.includes("5173") ? globalThis.location.origin : "";
      const path = `${base}/poc?mode=viewer&roomId=${encodeURIComponent(slug)}&join=1`;
      globalThis.location.href = path;
    },
  });

  const room = roomQuery.data?.room;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(90,231,199,0.14),transparent_20%),linear-gradient(180deg,#08131d_0%,#0c1219_100%)] text-white">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <Button className="rounded-full bg-white/6 px-4 text-white hover:bg-white/12" onClick={() => void navigate({ to: "/" })} variant="ghost">
          Back
        </Button>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <section className="overflow-hidden rounded-[36px] border border-white/10 bg-[linear-gradient(180deg,rgba(12,19,31,0.94),rgba(8,11,18,0.92))] p-8 shadow-[0_34px_120px_rgba(0,0,0,0.38)]">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-[#9df0dd]">
              <SparklesIcon className="size-3.5" />
              Room lobby
            </div>

            <h1 className="mt-6 text-5xl font-medium tracking-[-0.06em] text-white">{room?.name ?? slug}</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/62">
              {room?.description ?? "Screen-first collaboration room. Launch the stage, open the tray controls, and keep the shared screen central."}
            </p>

            <div className="mt-8 grid gap-3 md:grid-cols-3">
              <Metric label="Role" value={room?.membership?.role ?? "Guest"} />
              <Metric label="Members" value={`${room?.memberCount ?? 0}`} />
              <Metric label="Policy" value={room?.joinPolicy ?? "INVITE_ONLY"} />
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                className="h-12 rounded-2xl bg-[#9df0dd] px-5 text-[#06131a] hover:bg-[#b8f8e8]"
                disabled={startMeetingMutation.isPending || roomQuery.isLoading}
                onClick={() => startMeetingMutation.mutate()}
              >
                <MonitorUpIcon className="size-4" />
                {startMeetingMutation.isPending ? "Launching stage…" : roomQuery.data?.activeMeeting ? "Rejoin live stage" : "Start live stage"}
              </Button>
              <Button
                className="h-12 rounded-2xl bg-white/8 px-5 text-white hover:bg-white/14"
                disabled={!room?.id || inviteMutation.isPending}
                onClick={() => inviteMutation.mutate()}
                variant="ghost"
              >
                <CopyIcon className="size-4" />
                {inviteMutation.isPending ? "Creating invite…" : inviteMutation.data ? "Invite copied" : "Copy invite link"}
              </Button>
            </div>
            {startMeetingMutation.error ? <p className="mt-4 text-sm text-[#ffb9aa]">{startMeetingMutation.error.message}</p> : null}
          </section>

          <section className="overflow-hidden rounded-[36px] border border-white/10 bg-[linear-gradient(180deg,rgba(12,19,31,0.94),rgba(8,11,18,0.92))] p-6 shadow-[0_34px_120px_rgba(0,0,0,0.38)]">
            <p className="text-[11px] uppercase tracking-[0.24em] text-white/42">Session guidance</p>
            <div className="mt-5 space-y-3">
              <Guidance title="Tray-first control">
                Mute, share, control, and call state stay available from the tray.
              </Guidance>
              <Guidance title="Sharer stays compact">
                When you share, the main window compacts and remote cursors move onto the native overlay.
              </Guidance>
              <Guidance title="Viewers control by intent">
                Watching participants expand the stage and can request control by interaction.
              </Guidance>
              <Guidance title="Realtime backbone">
                This room is now backed by the API/auth/domain model, not the old local-only POC state.
              </Guidance>
            </div>

            <div className="mt-6 rounded-[24px] border border-white/10 bg-white/6 p-4">
              <div className="flex items-center gap-2 text-white">
                <RadioTowerIcon className="size-4 text-[#9df0dd]" />
                <span className="text-sm font-medium">Active meeting</span>
              </div>
              <p className="mt-3 text-sm text-white/58">
                {roomQuery.data?.activeMeeting ? `Meeting ${roomQuery.data.activeMeeting.status.toLowerCase()} since ${roomQuery.data.activeMeeting.startedAt ?? "now"}` : "No live meeting yet."}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/6 px-4 py-4">
      <p className="text-[10px] uppercase tracking-[0.22em] text-white/42">{label}</p>
      <p className="mt-3 text-lg font-medium text-white">{value}</p>
    </div>
  );
}

function Guidance({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/6 p-4">
      <p className="text-sm font-medium text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-white/58">{children}</p>
    </div>
  );
}
