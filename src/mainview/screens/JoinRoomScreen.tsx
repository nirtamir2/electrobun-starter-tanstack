import { useMutation } from "@tanstack/react-query";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { KeyRoundIcon, LinkIcon, SparklesIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { authClient, rpcClient } from "@/lib/backend";

type AuthMode = "sign-in" | "sign-up";

export default function JoinRoomScreen() {
  const { slug } = useParams({ from: "/join/$slug" });
  const search = useSearch({ from: "/join/$slug" });
  const navigate = useNavigate();
  const session = authClient.useSession();
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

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

  const joinMutation = useMutation({
    mutationFn: async () => {
      if (!search.invite) {
        throw new Error("Missing invite token.");
      }

      return rpcClient.room.join({
        invite: search.invite,
      });
    },
    onSuccess: async ({ room }) => {
      await navigate({
        params: { slug: room.slug },
        to: "/room/$slug",
      });
    },
  });

  useEffect(() => {
    if (session.data?.user && search.invite && !joinMutation.isPending && !joinMutation.data) {
      joinMutation.mutate();
    }
  }, [joinMutation, search.invite, session.data?.user]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_12%_18%,rgba(109,255,214,0.2),transparent_18%),radial-gradient(circle_at_88%_12%,rgba(255,198,118,0.14),transparent_20%),linear-gradient(180deg,#061018_0%,#09111a_44%,#0a0f15_100%)] px-6 py-8 text-white">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="relative overflow-hidden rounded-[36px] border border-white/10 bg-[linear-gradient(180deg,rgba(11,18,29,0.95),rgba(8,11,18,0.92))] p-8 shadow-[0_34px_120px_rgba(0,0,0,0.38)]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(133,244,221,0.16),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(100,140,255,0.14),transparent_24%)]" />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-[#9df0dd]">
              <SparklesIcon className="size-3.5" />
              Deskra invite
            </div>
            <h1 className="mt-6 max-w-3xl text-5xl leading-[0.94] font-medium tracking-[-0.06em] text-white">
              {session.data?.user ? `Joining ${slug}` : `You were invited to ${slug}`}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/62">
              {session.data?.user
                ? joinMutation.isPending
                  ? "Holding the room open while your session enters."
                  : "Your Deskra identity is ready. The join will complete automatically."
                : "Use your Deskra account or create one here. The room join will continue immediately after authentication."}
            </p>

            <div className="mt-8 grid gap-3 md:grid-cols-2">
              <InviteSignal
                icon={<LinkIcon className="size-4" />}
                label="Invite token"
                value={search.invite ?? "Missing"}
              />
              <InviteSignal
                icon={<KeyRoundIcon className="size-4" />}
                label="Room slug"
                value={slug}
              />
            </div>

            <div className="mt-8 rounded-[28px] border border-white/10 bg-black/20 p-5 backdrop-blur-xl">
              <p className="text-[11px] uppercase tracking-[0.22em] text-white/42">What happens next</p>
              <div className="mt-4 space-y-3 text-sm leading-6 text-white/58">
                <p>The room owner remains in a compact native monitor while sharing.</p>
                <p>Viewers open the shared stage and can request control with intent.</p>
                <p>Remote cursors stay in the native overlay, not trapped inside the app chrome.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-[32px] border border-white/10 bg-[linear-gradient(180deg,rgba(14,21,33,0.94),rgba(8,10,18,0.94))] shadow-[0_28px_100px_rgba(0,0,0,0.34)] backdrop-blur-2xl">
          <div className="border-b border-white/8 px-6 py-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-white/42">
              {session.data?.user ? "Room entry" : "Authentication"}
            </p>
            <h2 className="mt-3 text-2xl font-medium tracking-[-0.05em] text-white">
              {session.data?.user ? `Signed in as ${session.data.user.name}` : authMode === "sign-in" ? "Sign in to continue" : "Create your Deskra account"}
            </h2>
          </div>

          <div className="space-y-4 px-6 py-6">
            {session.data?.user ? (
              <>
                <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
                  <p className="text-sm text-white/78">{session.data.user.email}</p>
                  <p className="mt-2 text-xs uppercase tracking-[0.18em] text-white/42">Session active</p>
                </div>
                <Button
                  className="h-12 w-full rounded-2xl bg-[#9df0dd] text-[#06131a] hover:bg-[#b4f5e5]"
                  disabled={!search.invite || joinMutation.isPending}
                  onClick={() => joinMutation.mutate()}
                >
                  {joinMutation.isPending ? "Joining room…" : "Join room now"}
                </Button>
                {joinMutation.error ? <p className="text-sm text-[#ffb9aa]">{joinMutation.error.message}</p> : null}
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 rounded-[20px] bg-white/6 p-1">
                  <ModeButton active={authMode === "sign-in"} label="Sign in" onClick={() => setAuthMode("sign-in")} />
                  <ModeButton active={authMode === "sign-up"} label="Create account" onClick={() => setAuthMode("sign-up")} />
                </div>
                {authMode === "sign-up" ? <Field label="Name" onChange={setName} placeholder="Deskra Guest" value={name} /> : null}
                <Field label="Email" onChange={setEmail} placeholder="you@company.com" value={email} />
                <Field label="Password" onChange={setPassword} placeholder="••••••••••" type="password" value={password} />
                <Button className="h-12 w-full rounded-2xl bg-[#9df0dd] text-[#06131a] hover:bg-[#b4f5e5]" disabled={authMutation.isPending} onClick={() => authMutation.mutate()}>
                  {authMutation.isPending ? "Working…" : authMode === "sign-in" ? "Sign in" : "Create account"}
                </Button>
                {authMutation.error ? <p className="text-sm text-[#ffb9aa]">{authMutation.error.message}</p> : null}
              </>
            )}

            <Button className="h-11 rounded-2xl bg-white/8 px-5 text-white hover:bg-white/14" onClick={() => void navigate({ to: "/" })} variant="ghost">
              Go home
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function InviteSignal({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
      <div className="inline-flex rounded-full border border-white/10 bg-black/20 p-2 text-[#9df0dd]">{icon}</div>
      <p className="mt-4 text-[11px] uppercase tracking-[0.22em] text-white/42">{label}</p>
      <p className="mt-2 truncate text-sm font-medium text-white">{value}</p>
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
