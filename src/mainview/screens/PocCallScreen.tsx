import { startTransition, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  ExpandIcon,
  Minimize2Icon,
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
  MousePointer2Icon,
  PhoneCallIcon,
  ScreenShareOffIcon,
  SparklesIcon,
  Volume2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

const DEFAULT_ROOM_ID = "deskra-poc-room";
const SIGNAL_URL = "ws://127.0.0.1:8787/ws/poc";
const LOCAL_API = "http://127.0.0.1:8787/api/poc/state";
const LOCAL_OVERLAY_API = "http://127.0.0.1:8787/api/poc/overlay";
const DESKRA_CHANNEL = "deskra-poc";

type RendererMode = "toolbar" | "viewer";

type POCSignal =
  | {
      signalType: "answer";
      sdp: string;
    }
  | {
      signalType: "candidate";
      candidate: string;
      sdpMLineIndex: number | null;
      sdpMid: string | null;
    }
  | {
      signalType: "cursor";
      hue: number;
      peerId: string;
      pressed?: boolean;
      x: number;
      y: number;
    }
  | {
      signalType: "offer";
      sdp: string;
    };

type ServerEvent =
  | {
      peers: string[];
      roomId: string;
      type: "poc.peers";
    }
  | {
      peerId: string;
      roomId: string;
      type: "poc.peer-joined";
    }
  | {
      peerId: string;
      roomId: string;
      type: "poc.peer-left";
    }
  | {
      fromPeerId: string;
      payload: POCSignal;
      roomId: string;
      type: "poc.signal";
    };

type CursorGhost = {
  displayName: string;
  hue: number;
  peerId: string;
  pressedAt: number | null;
  renderX: number;
  renderY: number;
  targetX: number;
  targetY: number;
  trail: Array<{
    timestamp: number;
    x: number;
    y: number;
  }>;
  updatedAt: number;
  velocityX: number;
  velocityY: number;
};

type DesktopState = {
  controlMode: boolean;
  joined: boolean;
  micEnabled: boolean;
  remoteShareActive: boolean;
  roomId: string;
  screenEnabled: boolean;
  status: string;
};

type ViewerCommand = "join-room" | "toggle-control" | "toggle-mic" | "toggle-screen";

type ChannelMessage =
  | {
      payload: DesktopState;
      type: "state";
    }
  | {
      payload: {
        command: ViewerCommand;
        roomId?: string;
      };
      type: "viewer-command";
    };

interface PeerState {
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  makingOffer: boolean;
  pc: RTCPeerConnection;
  polite: boolean;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function hueFromPeerId(peerId: string) {
  let hash = 0;
  for (const char of peerId) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360;
  }

  return (hash + 24) % 360;
}

function labelFromPeerId(peerId: string) {
  return `Guest ${peerId.slice(0, 4).toUpperCase()}`;
}

function SharedCursorLayer({ ghosts }: { ghosts: CursorGhost[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {ghosts.map((ghost) => {
        const isPressed = ghost.pressedAt ? Date.now() - ghost.pressedAt < 520 : false;

        return (
          <div
            className="absolute inset-0"
            key={ghost.peerId}
          >
            {ghost.trail.map((sample, index) => {
              const progress = 1 - index / Math.max(ghost.trail.length, 1);
              const size = 8 + progress * 14;
              return (
                <div
                  className="absolute rounded-full blur-[1px]"
                  key={`${ghost.peerId}-${sample.timestamp}-${index}`}
                  style={{
                    background: `radial-gradient(circle, hsla(${ghost.hue} 95% 74% / ${0.28 + progress * 0.36}) 0%, hsla(${ghost.hue} 95% 66% / 0) 72%)`,
                    height: `${size}px`,
                    left: `${sample.x * 100}%`,
                    opacity: 0.2 + progress * 0.6,
                    top: `${sample.y * 100}%`,
                    transform: "translate(-50%, -50%)",
                    width: `${size}px`,
                  }}
                />
              );
            })}

            <div
              className="absolute"
              style={{
                left: `${ghost.renderX * 100}%`,
                top: `${ghost.renderY * 100}%`,
                transform: "translate(-7%, -6%)",
              }}
            >
              <div className="relative">
                <div
                  className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full blur-xl"
                  style={{
                    background: `radial-gradient(circle, hsla(${ghost.hue} 92% 72% / 0.28) 0%, hsla(${ghost.hue} 92% 68% / 0) 74%)`,
                  }}
                />
                {isPressed ? (
                  <div
                    className="absolute left-0 top-0 h-14 w-14 rounded-full border [animation:deskra-cursor-ripple_520ms_cubic-bezier(.18,.84,.24,1)_forwards]"
                    style={{
                      borderColor: `hsla(${ghost.hue} 92% 78% / 0.38)`,
                    }}
                  />
                ) : null}

                <svg
                  className="relative h-8 w-7 drop-shadow-[0_12px_18px_rgba(0,0,0,0.28)]"
                  fill="none"
                  viewBox="0 0 24 32"
                >
                  <path
                    d="M3 2.3 18.8 17a1.55 1.55 0 0 1-.86 2.67h-6.1l3.48 8.18a1.7 1.7 0 0 1-.9 2.23l-1.45.58a1.7 1.7 0 0 1-2.22-.92l-3.4-8.07H4.72A1.72 1.72 0 0 1 3 19.89z"
                    fill="rgba(255,255,255,0.98)"
                    stroke="rgba(7, 10, 16, 0.92)"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                  <path d="m11.3 18.6 2.86 6.82" stroke={`hsla(${ghost.hue} 90% 62% / 0.95)`} strokeLinecap="round" strokeWidth="1.65" />
                </svg>

                <div
                  className="absolute left-5 top-5 rounded-full border px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.22em] text-white shadow-[0_10px_30px_rgba(0,0,0,0.28)] backdrop-blur-xl"
                  style={{
                    background: `linear-gradient(180deg, rgba(19,25,33,0.92), rgba(10,14,20,0.9))`,
                    borderColor: `hsla(${ghost.hue} 92% 78% / 0.22)`,
                    boxShadow: `inset 0 0 0 1px hsla(${ghost.hue} 88% 72% / 0.08)`,
                  }}
                >
                  {ghost.displayName}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function readSearchParams() {
  const url = new URL(globalThis.location.href);
  return url.searchParams;
}

function readRoomFromUrl() {
  return readSearchParams().get("roomId") ?? DEFAULT_ROOM_ID;
}

function readModeFromUrl(): RendererMode {
  return readSearchParams().get("mode") === "toolbar" ? "toolbar" : "viewer";
}

function shouldAutoJoin() {
  return readSearchParams().get("join") === "1";
}

async function pushDesktopState(payload: DesktopState) {
  await fetch(LOCAL_API, {
    body: JSON.stringify(payload),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });
}

async function fetchDesktopState(): Promise<DesktopState | null> {
  try {
    const response = await fetch(LOCAL_API);
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as DesktopState;
  } catch {
    return null;
  }
}

function attachMediaStream(element: HTMLMediaElement | null, stream: MediaStream | null) {
  if (element) {
    element.srcObject = stream;
  }
}

function ViewerVideo({
  className,
  muted = false,
  stream,
}: {
  className?: string;
  muted?: boolean;
  stream: MediaStream | null;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    attachMediaStream(ref.current, stream);
  }, [stream]);

  return <video autoPlay className={className} muted={muted} playsInline ref={ref} />;
}

function HiddenAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    attachMediaStream(ref.current, stream);
  }, [stream]);

  if (!stream) {
    return null;
  }

  return <audio autoPlay className="hidden" playsInline ref={ref} />;
}

function StatusPill({ children }: { children: string }) {
  return (
    <span className="rounded-full border border-white/12 bg-black/28 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-white/64 backdrop-blur-xl">
      {children}
    </span>
  );
}

function ViewerPlaceholder({ joined, roomId, status }: { joined: boolean; roomId: string; status: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(circle_at_bottom_left,rgba(112,240,255,0.24),transparent_18%),radial-gradient(circle_at_top,rgba(119,79,255,0.3),transparent_30%),linear-gradient(180deg,#2e42c8_0%,#5338aa_18%,#26163f_58%,#111017_100%)] text-center text-white">
      <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)] [background-size:24px_24px]" />
      <div className="relative max-w-5xl px-10">
        <div className="mx-auto mb-8 flex max-w-4xl items-start justify-center gap-6">
          <div className="w-[320px] rounded-[28px] border border-white/18 bg-[linear-gradient(180deg,rgba(14,18,29,0.88),rgba(10,11,19,0.72))] p-4 shadow-[0_35px_90px_rgba(0,0,0,0.34)] backdrop-blur-2xl">
            <div className="mb-4 flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-white/20" />
              <span className="h-3 w-3 rounded-full bg-white/14" />
              <span className="h-3 w-3 rounded-full bg-white/10" />
            </div>
            <div className="space-y-3">
              <div className="h-10 rounded-2xl bg-white/6" />
              <div className="h-32 rounded-[22px] bg-[linear-gradient(180deg,rgba(18,22,37,0.92),rgba(11,12,21,0.88))]" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-18 rounded-2xl bg-white/6" />
                <div className="h-18 rounded-2xl bg-white/6" />
              </div>
            </div>
          </div>
          <div className="mt-12 w-[620px] rounded-[30px] border border-black/55 bg-[linear-gradient(180deg,rgba(29,20,34,0.96),rgba(12,12,16,0.96))] p-4 shadow-[0_55px_140px_rgba(0,0,0,0.48)]">
            <div className="mb-4 flex items-center justify-between rounded-[18px] bg-[rgba(79,56,64,0.6)] px-5 py-3 text-sm text-white/62">
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-[#8a6b61]" />
                <span className="h-3 w-3 rounded-full bg-[#9c7d6f]" />
                <span className="h-3 w-3 rounded-full bg-[#b99a86]" />
              </div>
              <div className="text-xs uppercase tracking-[0.2em] text-white/45">Live viewer</div>
            </div>
            <div className="relative h-[340px] overflow-hidden rounded-[24px] bg-[linear-gradient(180deg,#17181f,#0d0f14)]">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_72%,rgba(255,161,117,0.22),transparent_20%),radial-gradient(circle_at_14%_88%,rgba(103,145,255,0.26),transparent_18%)]" />
            </div>
          </div>
        </div>

        <p className="text-[11px] uppercase tracking-[0.28em] text-[#aff8eb]">Deskra viewer</p>
        <h1 className="mt-4 font-serif text-6xl tracking-[-0.065em] text-white">Screen-first calling.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/62">
          Join the room, start sharing, and keep the shared screen dominant. Audio, cursor, and controls stay compact
          and out of the way.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <StatusPill>{joined ? "connected" : "waiting"}</StatusPill>
          <StatusPill>{status}</StatusPill>
          <StatusPill>{roomId}</StatusPill>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({
  active = false,
  children,
  disabled = false,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`inline-flex h-12 min-w-12 items-center justify-center rounded-2xl border px-4 transition ${
        active
          ? "border-[#93f2da]/40 bg-[#93f2da]/18 text-white shadow-[0_10px_35px_rgba(147,242,218,0.18)]"
          : "border-white/10 bg-white/8 text-white/86 hover:border-white/18 hover:bg-white/12"
      } disabled:cursor-not-allowed disabled:opacity-45`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ToolbarMode() {
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [state, setState] = useState<DesktopState>({
    controlMode: false,
    joined: false,
    micEnabled: false,
    remoteShareActive: false,
    roomId: readRoomFromUrl(),
    screenEnabled: false,
    status: "Idle",
  });

  useEffect(() => {
    const channel = new BroadcastChannel(DESKRA_CHANNEL);
    channelRef.current = channel;

    channel.addEventListener("message", (event: MessageEvent<ChannelMessage>) => {
      if (event.data.type === "state") {
        setState(event.data.payload);
      }
    });

    void fetchDesktopState().then((desktopState) => {
      if (desktopState) {
        setState(desktopState);
      }
    });

    return () => {
      channel.close();
    };
  }, []);

  function sendCommand(command: ViewerCommand) {
    channelRef.current?.postMessage({
      payload: {
        command,
        roomId: state.roomId,
      },
      type: "viewer-command",
    } satisfies ChannelMessage);
  }

  return (
    <div className="min-h-screen bg-transparent p-4 text-white">
      <div className="mx-auto w-full max-w-[500px] rounded-[24px] border border-white/16 bg-[linear-gradient(180deg,rgba(68,56,170,0.96),rgba(21,30,88,0.94))] p-3 shadow-[0_30px_90px_rgba(16,11,42,0.52)] backdrop-blur-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 rounded-[18px] bg-black/18 px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.28em] text-white/55">Deskra room</p>
            <p className="mt-1 truncate text-sm font-medium text-white">{state.roomId}</p>
            <p className="mt-0.5 text-xs text-white/58">{state.status}</p>
          </div>

          <div className="flex items-center gap-2 rounded-[18px] border border-white/10 bg-black/14 p-2">
            <ToolbarButton disabled={!state.joined} onClick={() => sendCommand("toggle-mic")}>
              {state.micEnabled ? <MicOffIcon className="size-4" /> : <MicIcon className="size-4" />}
            </ToolbarButton>
            <ToolbarButton active={state.screenEnabled} disabled={!state.joined} onClick={() => sendCommand("toggle-screen")}>
              {state.screenEnabled ? <ScreenShareOffIcon className="size-4" /> : <MonitorUpIcon className="size-4" />}
            </ToolbarButton>
            <ToolbarButton active={state.controlMode} disabled={!state.joined} onClick={() => sendCommand("toggle-control")}>
              <MousePointer2Icon className="size-4" />
            </ToolbarButton>
            <ToolbarButton active={state.joined} onClick={() => sendCommand("join-room")}>
              <PhoneCallIcon className="size-4" />
            </ToolbarButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function SurfaceChrome({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <div className="overflow-hidden rounded-[34px] border border-black/40 bg-[linear-gradient(180deg,rgba(10,10,14,0.82),rgba(12,11,18,0.92))] shadow-[0_55px_140px_rgba(0,0,0,0.45)]">
      <div className="flex items-center justify-between border-b border-white/8 bg-black/24 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-white/18" />
          <span className="h-3 w-3 rounded-full bg-white/14" />
          <span className="h-3 w-3 rounded-full bg-white/10" />
        </div>
        <div className="text-[11px] uppercase tracking-[0.24em] text-white/42">{title}</div>
      </div>
      {children}
    </div>
  );
}

export default function PocCallScreen() {
  const mode = readModeFromUrl();
  const peerIdRef = useRef(globalThis.crypto.randomUUID());
  const roomIdRef = useRef(readRoomFromUrl());
  const socketRef = useRef<WebSocket | null>(null);
  const peersRef = useRef(new Map<string, PeerState>());
  const remoteStreamsRef = useRef(new Map<string, MediaStream>());
  const localScreenRef = useRef<MediaStream | null>(null);
  const localAudioRef = useRef<MediaStream | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const cursorGhostsRef = useRef<Record<string, CursorGhost>>({});
  const lastOverlayPayloadRef = useRef("");

  const [joined, setJoined] = useState(false);
  const [status, setStatus] = useState("Idle");
  const [knownPeers, setKnownPeers] = useState<string[]>([]);
  const [localScreen, setLocalScreen] = useState<MediaStream | null>(null);
  const [localAudio, setLocalAudio] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [controlMode, setControlMode] = useState(false);
  const [cursorGhosts, setCursorGhosts] = useState<Record<string, CursorGhost>>({});
  const [screenPermissionState, setScreenPermissionState] = useState<"denied" | "idle">("idle");
  const [remoteStageOpen, setRemoteStageOpen] = useState(false);

  const primaryRemote = useMemo(() => Object.values(remoteStreams)[0] ?? null, [remoteStreams]);
  const presentationStream = primaryRemote ?? localScreen;
  const activeCursorGhosts = useMemo(() => Object.values(cursorGhosts), [cursorGhosts]);
  const hasRemoteShare = primaryRemote !== null;
  const hasLocalShare = localScreen !== null;
  const shouldShowExpandedRemote = hasRemoteShare && remoteStageOpen;

  useEffect(() => {
    cursorGhostsRef.current = cursorGhosts;
  }, [cursorGhosts]);

  function publishState(next?: Partial<DesktopState>) {
    const payload: DesktopState = {
      controlMode,
      joined,
      micEnabled: Boolean(localAudioRef.current),
      remoteShareActive: primaryRemote !== null,
      roomId: roomIdRef.current,
      screenEnabled: Boolean(localScreenRef.current),
      status,
      ...next,
    };

    void pushDesktopState(payload);
    broadcastRef.current?.postMessage({
      payload,
      type: "state",
    } satisfies ChannelMessage);
  }

  function sendSignal(targetPeerId: string, payload: POCSignal) {
    socketRef.current?.send(
      JSON.stringify({
        payload,
        targetPeerId,
        type: "poc.signal",
      }),
    );
  }

  async function negotiate(remotePeerId: string, peer: PeerState) {
    if (peer.makingOffer || peer.pc.signalingState !== "stable") {
      return;
    }

    try {
      peer.makingOffer = true;
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      sendSignal(remotePeerId, {
        signalType: "offer",
        sdp: peer.pc.localDescription?.sdp ?? "",
      });
    } finally {
      peer.makingOffer = false;
    }
  }

  async function syncTracks(remotePeerId: string, peer: PeerState) {
    const desired = [
      localScreenRef.current?.getVideoTracks()[0] ?? null,
      localAudioRef.current?.getAudioTracks()[0] ?? null,
    ].filter(Boolean) as MediaStreamTrack[];

    const senders = peer.pc.getSenders();
    let changed = false;

    for (const track of desired) {
      const sender = senders.find((candidate) => candidate.track?.kind === track.kind);
      const sourceStream = track.kind === "video" ? localScreenRef.current : localAudioRef.current;

      if (sender) {
        if (sender.track !== track) {
          await sender.replaceTrack(track);
          changed = true;
        }
      } else if (sourceStream) {
        peer.pc.addTrack(track, sourceStream);
        changed = true;
      }
    }

    for (const sender of senders) {
      if (sender.track && !desired.some((track) => track.kind === sender.track?.kind)) {
        peer.pc.removeTrack(sender);
        changed = true;
      }
    }

    if (changed) {
      await negotiate(remotePeerId, peer);
    }
  }

  function removePeer(remotePeerId: string) {
    peersRef.current.get(remotePeerId)?.pc.close();
    peersRef.current.delete(remotePeerId);
    remoteStreamsRef.current.delete(remotePeerId);
    setRemoteStreams((current) => {
      const next = { ...current };
      delete next[remotePeerId];
      return next;
    });
    setKnownPeers((current) => current.filter((peer) => peer !== remotePeerId));
  }

  function ensurePeer(remotePeerId: string) {
    const existing = peersRef.current.get(remotePeerId);
    if (existing) {
      return existing;
    }

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    const peer: PeerState = {
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      makingOffer: false,
      pc,
      polite: peerIdRef.current > remotePeerId,
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) {
        return;
      }

      sendSignal(remotePeerId, {
        signalType: "candidate",
        candidate: event.candidate.candidate,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
        sdpMid: event.candidate.sdpMid,
      });
    };

    pc.ontrack = (event) => {
      const compositeStream = remoteStreamsRef.current.get(remotePeerId) ?? new MediaStream();
      const track = event.track;

      if (!compositeStream.getTracks().some((candidate) => candidate.id === track.id)) {
        compositeStream.addTrack(track);
      }

      track.addEventListener("ended", () => {
        const refreshed = remoteStreamsRef.current.get(remotePeerId);
        if (!refreshed) {
          return;
        }

        refreshed.removeTrack(track);
        if (refreshed.getTracks().length === 0) {
          remoteStreamsRef.current.delete(remotePeerId);
          setRemoteStreams((current) => {
            const next = { ...current };
            delete next[remotePeerId];
            return next;
          });
          return;
        }

        setRemoteStreams((current) => ({
          ...current,
          [remotePeerId]: refreshed,
        }));
      });

      remoteStreamsRef.current.set(remotePeerId, compositeStream);
      setRemoteStreams((current) => ({
        ...current,
        [remotePeerId]: compositeStream,
      }));
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed" || pc.connectionState === "disconnected") {
        removePeer(remotePeerId);
      }
    };

    pc.onnegotiationneeded = () => {
      void syncTracks(remotePeerId, peer);
    };

    peersRef.current.set(remotePeerId, peer);
    setKnownPeers((current) => (current.includes(remotePeerId) ? current : [...current, remotePeerId]));
    void syncTracks(remotePeerId, peer);
    return peer;
  }

  async function handleSignal(fromPeerId: string, payload: POCSignal) {
    if (payload.signalType === "cursor") {
      const now = Date.now();
      const targetX = clamp(payload.x, 0, 1);
      const targetY = clamp(payload.y, 0, 1);
      setCursorGhosts((current) => ({
        ...current,
        [fromPeerId]: {
          displayName: labelFromPeerId(payload.peerId),
          hue: payload.hue,
          peerId: payload.peerId,
          pressedAt: payload.pressed ? now : current[fromPeerId]?.pressedAt ?? null,
          renderX: current[fromPeerId]?.renderX ?? targetX,
          renderY: current[fromPeerId]?.renderY ?? targetY,
          targetX,
          targetY,
          trail: current[fromPeerId]?.trail ?? [{ timestamp: now, x: targetX, y: targetY }],
          updatedAt: now,
          velocityX: current[fromPeerId]?.velocityX ?? 0,
          velocityY: current[fromPeerId]?.velocityY ?? 0,
        },
      }));
      return;
    }

    const peer = ensurePeer(fromPeerId);
    const readyForOffer = !peer.makingOffer && (peer.pc.signalingState === "stable" || peer.isSettingRemoteAnswerPending);

    switch (payload.signalType) {
      case "offer": {
        const offerCollision = !readyForOffer;
        peer.ignoreOffer = !peer.polite && offerCollision;
        if (peer.ignoreOffer) {
          return;
        }

        peer.isSettingRemoteAnswerPending = true;
        await peer.pc.setRemoteDescription({
          sdp: payload.sdp,
          type: "offer",
        });
        peer.isSettingRemoteAnswerPending = false;
        await syncTracks(fromPeerId, peer);
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        sendSignal(fromPeerId, {
          signalType: "answer",
          sdp: peer.pc.localDescription?.sdp ?? "",
        });
        return;
      }

      case "answer":
        peer.isSettingRemoteAnswerPending = false;
        await peer.pc.setRemoteDescription({
          sdp: payload.sdp,
          type: "answer",
        });
        return;

      case "candidate":
        if (!peer.ignoreOffer) {
          await peer.pc.addIceCandidate({
            candidate: payload.candidate,
            sdpMLineIndex: payload.sdpMLineIndex,
            sdpMid: payload.sdpMid,
          });
        }
    }
  }

  async function joinRoom(forceRoomId?: string) {
    const nextRoomId = forceRoomId ?? roomIdRef.current;
    roomIdRef.current = nextRoomId;

    if (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN) {
      setStatus(`Joined ${roomIdRef.current}`);
      publishState({
        roomId: roomIdRef.current,
        status: `Joined ${roomIdRef.current}`,
      });
      return;
    }

    setStatus("Connecting…");
    publishState({
      roomId: roomIdRef.current,
      status: "Connecting…",
    });

    const socket = new WebSocket(`${SIGNAL_URL}?roomId=${encodeURIComponent(roomIdRef.current)}&peerId=${peerIdRef.current}`);
    socketRef.current = socket;

    socket.addEventListener("open", () => {
      setJoined(true);
      setStatus(`Joined ${roomIdRef.current}`);
      publishState({
        joined: true,
        roomId: roomIdRef.current,
        status: `Joined ${roomIdRef.current}`,
      });
    });

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as ServerEvent;

      switch (message.type) {
        case "poc.peers":
          message.peers.forEach((peerId) => ensurePeer(peerId));
          setKnownPeers(message.peers);
          return;
        case "poc.peer-joined":
          ensurePeer(message.peerId);
          return;
        case "poc.peer-left":
          removePeer(message.peerId);
          return;
        case "poc.signal":
          void handleSignal(message.fromPeerId, message.payload);
      }
    });

    socket.addEventListener("close", () => {
      socketRef.current = null;
      setJoined(false);
      setStatus("Disconnected");
      publishState({
        joined: false,
        status: "Disconnected",
      });
    });

    socket.addEventListener("error", () => {
      setStatus("Signaling error");
      publishState({
        status: "Signaling error",
      });
    });
  }

  async function toggleScreen() {
    if (localScreenRef.current) {
      localScreenRef.current.getTracks().forEach((track) => track.stop());
      localScreenRef.current = null;
      setLocalScreen(null);
      for (const [peerId, peer] of peersRef.current) {
        void syncTracks(peerId, peer);
      }
      publishState({
        screenEnabled: false,
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: false,
        video: {
          frameRate: { ideal: 30, max: 30 },
          height: { ideal: 1440 },
          width: { ideal: 2560 },
        },
      });

      stream.getVideoTracks().forEach((track) => {
        track.contentHint = "detail";
        track.addEventListener("ended", () => {
          localScreenRef.current = null;
          setLocalScreen(null);
          for (const [peerId, peer] of peersRef.current) {
            void syncTracks(peerId, peer);
          }
          publishState({
            screenEnabled: false,
          });
        });
      });

      localScreenRef.current = stream;
      setLocalScreen(stream);
      setScreenPermissionState("idle");
      for (const [peerId, peer] of peersRef.current) {
        void syncTracks(peerId, peer);
      }
      publishState({
        screenEnabled: true,
      });
    } catch {
      setScreenPermissionState("denied");
      setStatus("Screen share permission denied");
      publishState({
        status: "Screen share permission denied",
      });
    }
  }

  async function toggleMic() {
    if (localAudioRef.current) {
      localAudioRef.current.getTracks().forEach((track) => track.stop());
      localAudioRef.current = null;
      setLocalAudio(null);
      for (const [peerId, peer] of peersRef.current) {
        void syncTracks(peerId, peer);
      }
      publishState({
        micEnabled: false,
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: true,
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      });

      localAudioRef.current = stream;
      setLocalAudio(stream);
      for (const [peerId, peer] of peersRef.current) {
        void syncTracks(peerId, peer);
      }
      publishState({
        micEnabled: true,
      });
    } catch {
      setStatus("Microphone permission denied");
      publishState({
        status: "Microphone permission denied",
      });
    }
  }

  function toggleControlMode() {
    setControlMode((current) => {
      const next = !current;
      publishState({
        controlMode: next,
      });
      return next;
    });
  }

  function handleViewerCommand(command: ViewerCommand, roomId?: string) {
    switch (command) {
      case "join-room":
        void joinRoom(roomId);
        return;
      case "toggle-mic":
        void toggleMic();
        return;
      case "toggle-screen":
        void toggleScreen();
        return;
      case "toggle-control":
        toggleControlMode();
    }
  }

  useEffect(() => {
    if (mode !== "viewer") {
      return;
    }

    const channel = new BroadcastChannel(DESKRA_CHANNEL);
    broadcastRef.current = channel;

    channel.addEventListener("message", (event: MessageEvent<ChannelMessage>) => {
      if (event.data.type === "viewer-command") {
        handleViewerCommand(event.data.payload.command, event.data.payload.roomId);
      }
    });

    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== "viewer") {
      return;
    }

    const syncOverlay = () => {
      const payload = JSON.stringify({
        cursors:
          hasLocalShare && joined
            ? Object.values(cursorGhostsRef.current).map((ghost) => ({
                hue: ghost.hue,
                label: ghost.displayName,
                peerId: ghost.peerId,
                pressed: ghost.pressedAt !== null,
                x: ghost.renderX,
                y: ghost.renderY,
              }))
            : [],
        enabled: hasLocalShare && joined,
      });

      if (payload === lastOverlayPayloadRef.current) {
        return;
      }

      lastOverlayPayloadRef.current = payload;
      void fetch(LOCAL_OVERLAY_API, {
        body: payload,
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }).catch(() => undefined);
    };

    const interval = globalThis.setInterval(syncOverlay, 50);
    syncOverlay();

    return () => {
      globalThis.clearInterval(interval);
      void fetch(LOCAL_OVERLAY_API, {
        body: JSON.stringify({
          cursors: [],
          enabled: false,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }).catch(() => undefined);
    };
  }, [hasLocalShare, joined, mode]);

  useEffect(() => {
    if (mode !== "viewer") {
      return;
    }

    const bridge = (globalThis.window as Window & { __electrobun?: { receiveMessageFromBun: (msg: unknown) => void } }).__electrobun;
    if (!bridge) {
      return;
    }

    bridge.receiveMessageFromBun = (message: unknown) => {
      const parsed = message as
        | {
            command: "join-room" | "toggle-control" | "toggle-mic" | "toggle-screen";
            payload?: {
              roomId?: string;
            };
            type: "desktop.command";
          }
        | undefined;

      if (!parsed || parsed.type !== "desktop.command") {
        return;
      }

      handleViewerCommand(parsed.command, parsed.payload?.roomId);
    };
  }, [mode, joined, controlMode]);

  useEffect(() => {
    if (mode === "viewer" && shouldAutoJoin()) {
      void joinRoom();
    }
  }, [mode]);

  useEffect(() => {
    if (!hasRemoteShare) {
      setRemoteStageOpen(false);
    }
  }, [hasRemoteShare]);

  useEffect(() => {
    if (mode !== "viewer") {
      return;
    }

    publishState();
  }, [mode, joined, status, controlMode, primaryRemote]);

  useEffect(() => {
    if (mode !== "viewer") {
      return;
    }

    let frameId = 0;

    const tick = () => {
      startTransition(() => {
        setCursorGhosts((current) => {
          const now = Date.now();
          let changed = false;
          const nextEntries: Array<[string, CursorGhost]> = [];

          for (const [peerId, ghost] of Object.entries(current)) {
            if (now - ghost.updatedAt > 1800) {
              changed = true;
              continue;
            }

            const forceX = (ghost.targetX - ghost.renderX) * 0.15;
            const forceY = (ghost.targetY - ghost.renderY) * 0.15;
            const nextVelocityX = (ghost.velocityX + forceX) * 0.76;
            const nextVelocityY = (ghost.velocityY + forceY) * 0.76;
            const nextRenderX = clamp(Math.abs(ghost.targetX - ghost.renderX) < 0.0008 ? ghost.targetX : ghost.renderX + nextVelocityX, 0, 1);
            const nextRenderY = clamp(Math.abs(ghost.targetY - ghost.renderY) < 0.0008 ? ghost.targetY : ghost.renderY + nextVelocityY, 0, 1);
            const nextTrail = ghost.trail.filter((sample) => now - sample.timestamp < 420);
            const lastSample = nextTrail[0];
            const shouldAddSample =
              !lastSample ||
              Math.hypot(lastSample.x - nextRenderX, lastSample.y - nextRenderY) > 0.006 ||
              now - lastSample.timestamp > 34;

            if (shouldAddSample) {
              nextTrail.unshift({
                timestamp: now,
                x: nextRenderX,
                y: nextRenderY,
              });
            }

            if (nextTrail.length > 14) {
              nextTrail.length = 14;
            }

            const nextGhost: CursorGhost = {
              ...ghost,
              pressedAt: ghost.pressedAt && now - ghost.pressedAt > 520 ? null : ghost.pressedAt,
              renderX: nextRenderX,
              renderY: nextRenderY,
              trail: nextTrail,
              velocityX: nextVelocityX,
              velocityY: nextVelocityY,
            };

            if (
              nextGhost.renderX !== ghost.renderX ||
              nextGhost.renderY !== ghost.renderY ||
              nextGhost.pressedAt !== ghost.pressedAt ||
              nextGhost.trail !== ghost.trail
            ) {
              changed = true;
            }

            nextEntries.push([peerId, nextGhost]);
          }

          return changed ? Object.fromEntries(nextEntries) : current;
        });
      });

      frameId = globalThis.requestAnimationFrame(tick);
    };

    frameId = globalThis.requestAnimationFrame(tick);

    return () => {
      globalThis.cancelAnimationFrame(frameId);
      socketRef.current?.close();
      for (const peer of peersRef.current.values()) {
        peer.pc.close();
      }
      localScreenRef.current?.getTracks().forEach((track) => track.stop());
      localAudioRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [mode]);

  function emitCursor(event: PointerEvent<HTMLDivElement>) {
    if (!controlMode || !joined) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);

    for (const peerId of knownPeers) {
      sendSignal(peerId, {
        signalType: "cursor",
        hue: hueFromPeerId(peerIdRef.current),
        peerId: peerIdRef.current,
        x,
        y,
      });
    }
  }

  function emitCursorPress(event: PointerEvent<HTMLDivElement>) {
    if (!controlMode || !joined) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);

    for (const peerId of knownPeers) {
      sendSignal(peerId, {
        signalType: "cursor",
        hue: hueFromPeerId(peerIdRef.current),
        peerId: peerIdRef.current,
        pressed: true,
        x,
        y,
      });
    }
  }

  if (mode === "toolbar") {
    return <ToolbarMode />;
  }

  return (
    <div className="h-screen overflow-hidden bg-[radial-gradient(circle_at_bottom_left,rgba(72,234,255,0.28),transparent_15%),radial-gradient(circle_at_top,rgba(102,72,255,0.36),transparent_26%),linear-gradient(180deg,#3557d8_0%,#4a33b2_22%,#2b173f_54%,#121019_100%)] text-white">
      <HiddenAudio stream={primaryRemote} />

      <div className="relative h-full w-full overflow-hidden">
        <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.16)_1px,transparent_0)] [background-size:26px_26px]" />
        {hasRemoteShare && shouldShowExpandedRemote ? (
          <div className="absolute inset-[78px_56px_124px]">
            <SurfaceChrome title="Live screen stage">
              <div
                className="relative h-[calc(100vh-259px)] w-full bg-black"
                onPointerDown={emitCursorPress}
                onPointerMove={emitCursor}
              >
                <ViewerVideo className="h-full w-full bg-black object-contain" muted={false} stream={primaryRemote} />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_14%,rgba(255,255,255,0.08),transparent_24%),radial-gradient(circle_at_82%_74%,rgba(103,245,232,0.16),transparent_20%)]" />
                <SharedCursorLayer ghosts={activeCursorGhosts} />
                <button
                  className="absolute right-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/46 px-4 py-2 text-xs uppercase tracking-[0.18em] text-white/78 backdrop-blur-xl transition hover:border-white/24 hover:bg-black/58 hover:text-white"
                  onClick={() => setRemoteStageOpen(false)}
                  type="button"
                >
                  <Minimize2Icon className="size-3.5" />
                  Compact
                </button>
              </div>
            </SurfaceChrome>
          </div>
        ) : hasRemoteShare ? (
          <button
            className="absolute right-10 top-26 w-[360px] overflow-hidden rounded-[30px] border border-white/14 bg-[linear-gradient(180deg,rgba(9,13,22,0.86),rgba(8,10,16,0.92))] text-left shadow-[0_40px_120px_rgba(0,0,0,0.42)] backdrop-blur-2xl transition hover:-translate-y-1 hover:border-white/24 hover:shadow-[0_46px_130px_rgba(0,0,0,0.5)]"
            onClick={() => setRemoteStageOpen(true)}
            type="button"
          >
            <div className="relative h-[220px] overflow-hidden border-b border-white/8 bg-black">
              <ViewerVideo className="h-full w-full bg-black object-cover opacity-92" muted={false} stream={primaryRemote} />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(4,9,14,0.08),rgba(4,9,14,0.3)),radial-gradient(circle_at_top_left,rgba(255,255,255,0.12),transparent_30%)]" />
              <div className="absolute left-4 top-4 rounded-full border border-white/12 bg-black/42 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-white/68 backdrop-blur-xl">
                Remote live
              </div>
              <div className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full border border-white/14 bg-black/44 px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-white/82 backdrop-blur-xl">
                <ExpandIcon className="size-3.5" />
                Open stage
              </div>
            </div>
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <p className="text-sm font-medium text-white">Someone is sharing</p>
                <p className="mt-1 text-xs tracking-[0.14em] text-white/48 uppercase">Click to expand into the main stage</p>
              </div>
              <ArrowUpRightIcon className="size-4 text-white/48" />
            </div>
          </button>
        ) : hasLocalShare ? (
          <div className="absolute left-1/2 top-1/2 w-[min(620px,calc(100vw-56px))] -translate-x-1/2 -translate-y-1/2">
            <div className="rounded-[34px] border border-white/14 bg-[linear-gradient(180deg,rgba(9,16,30,0.88),rgba(7,11,19,0.92))] p-7 shadow-[0_48px_140px_rgba(0,0,0,0.46)] backdrop-blur-2xl">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.32em] text-[#9df0dd]">You are sharing</p>
                  <h2 className="mt-3 text-4xl font-medium tracking-[-0.05em] text-white">Live on desktop.</h2>
                  <p className="mt-3 max-w-[420px] text-sm leading-6 text-white/62">
                    The full shared screen stays off this window. Keep this compact monitor open for room state, cursor status, and controls.
                  </p>
                </div>
                <div className="rounded-[24px] border border-white/10 bg-black/24 px-4 py-3 text-right">
                  <p className="text-[10px] uppercase tracking-[0.24em] text-white/46">Room</p>
                  <p className="mt-1 text-sm font-medium text-white">{roomIdRef.current}</p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3">
                <div className="rounded-[24px] border border-white/10 bg-white/6 px-4 py-4">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-white/46">Participants</p>
                  <p className="mt-3 text-3xl font-medium leading-none text-white">{Math.max(knownPeers.length + 1, 1)}</p>
                </div>
                <div className="rounded-[24px] border border-white/10 bg-white/6 px-4 py-4">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-white/46">Cursor Mode</p>
                  <p className="mt-3 text-lg font-medium text-white">{controlMode ? "Enabled" : "Standby"}</p>
                </div>
                <div className="rounded-[24px] border border-white/10 bg-white/6 px-4 py-4">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-white/46">Audio</p>
                  <p className="mt-3 text-lg font-medium text-white">{localAudio ? "Open mic" : "Muted"}</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <ViewerPlaceholder joined={joined} roomId={roomIdRef.current} status={status} />
        )}

        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-x-0 top-0 h-44 bg-[linear-gradient(180deg,rgba(8,6,15,0.44),transparent)]" />
          <div className="absolute inset-x-0 bottom-0 h-52 bg-[linear-gradient(0deg,rgba(7,6,11,0.7),transparent)]" />
        </div>

        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-3 rounded-[22px] border border-white/16 bg-[linear-gradient(180deg,rgba(176,76,255,0.95),rgba(124,47,223,0.94))] px-4 py-3 shadow-[0_26px_80px_rgba(43,15,109,0.46)] backdrop-blur-2xl">
          <div className="flex items-center gap-2 rounded-full bg-black/16 px-3 py-1.5 text-sm font-medium text-white">
            <span>{Math.max(knownPeers.length + 1, 1)} participants</span>
            <ChevronDownIcon className="size-4" />
          </div>
          <div className="flex items-center gap-2 text-sm text-white/88">
            <SparklesIcon className="size-4 text-[#f0d8ff]" />
            <span>Screen share focused</span>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-black/18 px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-white/68">
            {joined ? "Live" : "Idle"}
          </div>
        </div>

        {screenPermissionState === "denied" ? (
          <div className="absolute left-1/2 top-24 z-20 w-[min(620px,calc(100vw-48px))] -translate-x-1/2 rounded-[24px] border border-[#ffb9aa]/20 bg-[linear-gradient(180deg,rgba(68,16,29,0.92),rgba(29,7,15,0.92))] px-5 py-4 shadow-[0_24px_90px_rgba(39,4,15,0.45)] backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.24em] text-[#ffc4b6]">Screen Recording Required</p>
                <p className="mt-2 text-sm leading-6 text-white/82">
                  macOS blocked screen capture for this app. Enable it in <span className="font-medium text-white">System Settings → Privacy &amp; Security → Screen Recording</span>, then fully quit and reopen the app.
                </p>
              </div>
              <StatusPill>macOS permission</StatusPill>
            </div>
          </div>
        ) : null}

        <div className="absolute inset-x-0 bottom-6 flex justify-center">
          <div className="w-[min(760px,calc(100vw-48px))] rounded-[28px] border border-white/14 bg-[linear-gradient(180deg,rgba(18,27,76,0.92),rgba(18,25,63,0.94))] p-4 shadow-[0_34px_120px_rgba(13,14,52,0.52)] backdrop-blur-2xl">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-white">
                  <span className="text-3xl font-medium leading-none">{Math.max(knownPeers.length + 1, 1)}</span>
                  <div>
                    <p className="text-sm font-medium">participants</p>
                    <p className="flex items-center gap-1 text-xs text-[#c8beff]">
                      <SparklesIcon className="size-3.5" />
                      {hasRemoteShare ? (shouldShowExpandedRemote ? "Remote stage open" : "Remote stage compact") : hasLocalShare ? "Compact share monitor" : "Screen share focused"}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  className={`rounded-2xl px-3 text-white ${localAudio ? "bg-[#1db53d] hover:bg-[#20c145]" : "bg-white/10 hover:bg-white/14"}`}
                  disabled={!joined}
                  onClick={() => void toggleMic()}
                  variant="ghost"
                >
                  {localAudio ? <MicOffIcon /> : <MicIcon />}
                  <ChevronDownIcon className="size-4 opacity-70" />
                </Button>
                <Button
                  className={`rounded-2xl px-3 text-white ${localScreen ? "bg-white/10 hover:bg-white/14" : "bg-white/10 hover:bg-white/14"}`}
                  disabled={!joined}
                  onClick={() => void toggleScreen()}
                  variant="ghost"
                >
                  {localScreen ? <ScreenShareOffIcon /> : <MonitorUpIcon />}
                  <ChevronDownIcon className="size-4 opacity-70" />
                </Button>
                <Button className="rounded-2xl bg-[#b54e57] px-4 text-white hover:bg-[#c45863]" onClick={() => void joinRoom()} variant="ghost">
                  {joined ? "Reconnect" : "Join"}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <button
                className={`rounded-[20px] border px-4 py-5 text-left transition ${
                  localScreen
                    ? "border-white/16 bg-white/12 text-white"
                    : "border-white/10 bg-white/6 text-white/88 hover:bg-white/10"
                }`}
                disabled={!joined}
                onClick={() => void toggleScreen()}
                type="button"
              >
                <MonitorUpIcon className="mb-4 size-5" />
                <p className="text-lg font-medium">{localScreen ? "Stop Share" : "Share"}</p>
                <p className="mt-1 text-xs text-white/54">Screen-first presentation</p>
              </button>
              <button
                className={`rounded-[20px] border px-4 py-5 text-left transition ${
                  localAudio
                    ? "border-white/16 bg-white/12 text-white"
                    : "border-white/10 bg-white/6 text-white/88 hover:bg-white/10"
                }`}
                disabled={!joined}
                onClick={() => void toggleMic()}
                type="button"
              >
                <Volume2Icon className="mb-4 size-5" />
                <p className="text-lg font-medium">{localAudio ? "Mute Voice" : "Voice"}</p>
                <p className="mt-1 text-xs text-white/54">Small audio channel</p>
              </button>
              <button
                className={`rounded-[20px] border px-4 py-5 text-left transition ${
                  controlMode
                    ? "border-white/16 bg-white/12 text-white"
                    : "border-white/10 bg-white/6 text-white/88 hover:bg-white/10"
                }`}
                disabled={!joined}
                onClick={toggleControlMode}
                type="button"
              >
                <MousePointer2Icon className="mb-4 size-5" />
                <p className="text-lg font-medium">{controlMode ? "Cursor Live" : "Control"}</p>
                <p className="mt-1 text-xs text-white/54">Shared-surface multicursor trail</p>
              </button>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes deskra-cursor-ripple {
          0% { opacity: 0.85; transform: translate(-50%, -50%) scale(0.42); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
        }
      `}</style>
    </div>
  );
}
