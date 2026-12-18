import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PlusIcon, RadioTowerIcon, ShieldCheckIcon, SparklesIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { authClient, backendBaseUrl, rpcClient } from "@/lib/backend";

type AuthMode = "sign-in" | "sign-up";

export default function HomeScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomDescription, setRoomDescription] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  const roomsQuery = useQuery({
    enabled: Boolean(session.data?.user),
    queryFn: () => rpcClient.room.list(),
    queryKey: ["rooms", session.data?.user?.id],
  });

  const authMutation = useMutation({
    mutationFn: async () => {
      if (authMode === "sign-up") {
        return authClient.signUp.email({
          email,
          name,
          password,
        });
      }

      return authClient.signIn.email({
        email,
        password,
      });
    },
    onSuccess: async () => {
      await session.refetch();
    },
  });

  const createRoomMutation = useMutation({
    mutationFn: () =>
      rpcClient.room.create({
        description: roomDescription || undefined,
        joinPolicy: "INVITE_ONLY",
        name: roomName,
      }),
    onSuccess: async ({ room }) => {
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      await navigate({
        params: {
          slug: room.slug,
        },
        to: "/room/$slug",
      });
    },
  });

  const joinRoomMutation = useMutation({
    mutationFn: () =>
      rpcClient.room.join({
        invite: inviteCode,
      }),
    onSuccess: async ({ room }) => {
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      await navigate({
        params: {
          slug: room.slug,
        },
        to: "/room/$slug",
      });
    },
  });

  const signOutMutation = useMutation({
    mutationFn: () => authClient.signOut(),
    onSuccess: async () => {
      await session.refetch();
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
  });

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(92,210,255,0.22),transparent_18%),radial-gradient(circle_at_85%_15%,rgba(255,208,120,0.18),transparent_20%),linear-gradient(180deg,#08131d_0%,#0a1624_34%,#0c1017_100%)] text-white">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
          <section className="relative overflow-hidden rounded-[40px] border border-white/10 bg-[linear-gradient(180deg,rgba(11,18,29,0.92),rgba(8,11,18,0.86))] p-8 shadow-[0_40px_140px_rgba(0,0,0,0.44)] backdrop-blur-2xl">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(133,244,221,0.14),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(100,140,255,0.16),transparent_26%)]" />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-3 py-1 text-[10px] tracking-[0.28em] text-[#9df0dd] uppercase">
                <SparklesIcon className="size-3.5" />
                Deskra
              </div>
              <h1 className="mt-6 max-w-3xl text-6xl leading-[0.92] font-medium tracking-[-0.07em] text-white">
                Screen sharing as the product, not the side panel.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-white/64">
                Create a room, invite people from anywhere, keep the controls in the tray, and let the shared screen carry the session.
              </p>

              <div className="mt-8 grid gap-3 md:grid-cols-3">
                <FeatureTile
                  icon={<RadioTowerIcon className="size-4" />}
                  title="Realtime rooms"
                  body="Host-owned rooms, invite links, presence, and control handoff."
                />
                <FeatureTile
                  icon={<ShieldCheckIcon className="size-4" />}
                  title="Admin authority"
                  body="Zoom-like host/admin roles with invite-only entry by default."
                />
                <FeatureTile
                  icon={<PlusIcon className="size-4" />}
                  title="Native overlay"
                  body="macOS click-through cursor overlay for the sharer."
                />
              </div>

              <div className="mt-10 rounded-[30px] border border-white/10 bg-black/20 p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.24em] text-white/44">Backend target</p>
                    <p className="mt-2 text-sm font-medium text-white">{backendBaseUrl}</p>
                  </div>
                  {session.data?.user ? (
                    <Button className="rounded-2xl bg-white/10 px-4 text-white hover:bg-white/16" onClick={() => signOutMutation.mutate()} variant="ghost">
                      Sign out
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-6">
            <div className="overflow-hidden rounded-[32px] border border-white/10 bg-[linear-gradient(180deg,rgba(14,21,33,0.92),rgba(8,10,18,0.92))] shadow-[0_28px_100px_rgba(0,0,0,0.34)] backdrop-blur-2xl">
              <div className="border-b border-white/8 px-6 py-5">
                <p className="text-[11px] uppercase tracking-[0.24em] text-white/42">
                  {session.data?.user ? "Account" : "Authentication"}
                </p>
                <h2 className="mt-3 text-2xl font-medium tracking-[-0.05em] text-white">
                  {session.data?.user ? `Hi, ${session.data.user.name}` : authMode === "sign-in" ? "Sign in" : "Create account"}
                </h2>
              </div>

              <div className="space-y-4 px-6 py-6">
                {session.data?.user ? (
                  <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
                    <p className="text-sm text-white/78">{session.data.user.email}</p>
                    <p className="mt-2 text-xs uppercase tracking-[0.18em] text-white/42">Session active</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 rounded-[20px] bg-white/6 p-1">
                      <ModeButton active={authMode === "sign-in"} label="Sign in" onClick={() => setAuthMode("sign-in")} />
                      <ModeButton active={authMode === "sign-up"} label="Create account" onClick={() => setAuthMode("sign-up")} />
                    </div>
                    {authMode === "sign-up" ? <Field label="Name" onChange={setName} placeholder="Deskra Host" value={name} /> : null}
                    <Field label="Email" onChange={setEmail} placeholder="you@company.com" value={email} />
                    <Field label="Password" onChange={setPassword} placeholder="••••••••••" type="password" value={password} />
                    <Button className="h-12 w-full rounded-2xl bg-[#9df0dd] text-[#06131a] hover:bg-[#b4f5e5]" disabled={authMutation.isPending} onClick={() => authMutation.mutate()}>
                      {authMutation.isPending ? "Working…" : authMode === "sign-in" ? "Sign in" : "Create account"}
                    </Button>
                    {authMutation.error ? <p className="text-sm text-[#ffb9aa]">{authMutation.error.message}</p> : null}
                  </>
                )}
              </div>
            </div>

            <div className="overflow-hidden rounded-[32px] border border-white/10 bg-[linear-gradient(180deg,rgba(14,21,33,0.92),rgba(8,10,18,0.92))] shadow-[0_28px_100px_rgba(0,0,0,0.34)] backdrop-blur-2xl">
              <div className="border-b border-white/8 px-6 py-5">
                <p className="text-[11px] uppercase tracking-[0.24em] text-white/42">Rooms</p>
                <h2 className="mt-3 text-2xl font-medium tracking-[-0.05em] text-white">Create or join</h2>
              </div>

              <div className="space-y-5 px-6 py-6">
                <Field label="Room name" onChange={setRoomName} placeholder="Design review" value={roomName} />
                <Field label="Description" onChange={setRoomDescription} placeholder="Weekly share / pair session" value={roomDescription} />
                <Button
                  className="h-12 w-full rounded-2xl bg-white/10 text-white hover:bg-white/16"
                  disabled={!session.data?.user || createRoomMutation.isPending || roomName.trim().length < 3}
                  onClick={() => createRoomMutation.mutate()}
                  variant="ghost"
                >
                  {createRoomMutation.isPending ? "Creating room…" : "Create room"}
                </Button>

                <div className="h-px bg-white/8" />

                <Field label="Invite code" onChange={setInviteCode} placeholder="ABCD1234" value={inviteCode} />
                <Button
                  className="h-12 w-full rounded-2xl border border-[#9df0dd]/24 bg-[#9df0dd]/12 text-[#d7fff5] hover:bg-[#9df0dd]/18"
                  disabled={!session.data?.user || joinRoomMutation.isPending || inviteCode.trim().length < 4}
                  onClick={() => joinRoomMutation.mutate()}
                  variant="ghost"
                >
                  {joinRoomMutation.isPending ? "Joining room…" : "Join room"}
                </Button>

                {session.data?.user ? (
                  <div className="space-y-2 pt-2">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-white/42">Your rooms</p>
                    <div className="space-y-2">
                      {roomsQuery.data?.rooms.map((room) => (
                        <button
                          className="flex w-full items-center justify-between rounded-[20px] border border-white/10 bg-white/6 px-4 py-3 text-left transition hover:border-white/18 hover:bg-white/10"
                          key={room.id}
                          onClick={() =>
                            void navigate({
                              params: { slug: room.slug },
                              to: "/room/$slug",
                            })
                          }
                          type="button"
                        >
                          <div>
                            <p className="text-sm font-medium text-white">{room.name}</p>
                            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-white/42">{room.memberCount} members</p>
                          </div>
                          <span className="text-xs text-white/48">{room.slug}</span>
                        </button>
                      ))}
                      {roomsQuery.data?.rooms.length === 0 ? (
                        <div className="rounded-[20px] border border-dashed border-white/10 bg-white/4 px-4 py-4 text-sm text-white/46">
                          No rooms yet.
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-white/44">Sign in to create or join rooms.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function FeatureTile({ body, icon, title }: { body: string; icon: ReactNode; title: string }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
      <div className="inline-flex rounded-full border border-white/10 bg-black/20 p-2 text-[#9df0dd]">{icon}</div>
      <p className="mt-4 text-sm font-medium text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-white/54">{body}</p>
    </div>
  );
}

function Field({
  label,
  onChange,
  placeholder,
  type = "text",
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  value: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[11px] uppercase tracking-[0.22em] text-white/44">{label}</span>
      <input
        className="h-12 w-full rounded-2xl border border-white/10 bg-white/6 px-4 text-sm text-white outline-none transition placeholder:text-white/28 focus:border-[#9df0dd]/40 focus:bg-white/8"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type={type}
        value={value}
      />
    </label>
  );
}

function ModeButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      className={`h-11 rounded-[16px] text-sm transition ${active ? "bg-white text-[#09111a]" : "text-white/64 hover:text-white"}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}
