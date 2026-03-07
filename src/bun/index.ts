import Electrobun, { BrowserWindow, Tray, Updater, Utils } from "electrobun/bun";
import { APP_SERVER_ORIGIN } from "../shared/contracts";
import { macosOverlay } from "./native/macosOverlay";
import { startCollaborationServer } from "./server/server";

const DEV_SERVER_PORT = 5173;
const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;
const DEV_SERVER_RETRY_COUNT = 20;
const DEV_SERVER_RETRY_DELAY_MS = 250;
const DEFAULT_ROOM_ID = "deskra-poc-room";

type POCDesktopState = {
  controlMode: boolean;
  joined: boolean;
  micEnabled: boolean;
  remoteShareActive: boolean;
  roomId: string;
  screenEnabled: boolean;
  status: string;
};

const VIEWER_EXPANDED_FRAME = {
  height: 920,
  width: 1440,
  x: 80,
  y: 40,
};

const VIEWER_COMPACT_FRAME = {
  height: 460,
  width: 620,
  x: 96,
  y: 96,
};

const desktopState: POCDesktopState = {
  controlMode: false,
  joined: false,
  micEnabled: false,
  remoteShareActive: false,
  roomId: DEFAULT_ROOM_ID,
  screenEnabled: false,
  status: "Idle",
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDevServer(): Promise<boolean> {
  for (let attempt = 0; attempt < DEV_SERVER_RETRY_COUNT; attempt += 1) {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      return true;
    } catch {
      await sleep(DEV_SERVER_RETRY_DELAY_MS);
    }
  }

  return false;
}

async function getMainViewUrl(): Promise<string> {
  const channel = await Updater.localInfo.channel();
  if (channel === "dev") {
    const isDevServerReady = await waitForDevServer();

    if (isDevServerReady) {
      console.log(`HMR enabled: Using Vite dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    }

    console.log("Vite dev server not running. Run 'bun run dev:hmr' for HMR support.");
  }
  return "views://mainview/index.html";
}

function buildRendererUrl(baseUrl: string, roomId: string, mode: "viewer" | "toolbar", join = false) {
  const query = new URLSearchParams({ mode, roomId });
  if (join) {
    query.set("join", "1");
  }

  if (baseUrl.startsWith("http")) {
    return `${baseUrl}/poc?${query.toString()}`;
  }

  return `${baseUrl}#/poc?${query.toString()}`;
}

function parseRoomIdFromUrl(urlString: string) {
  try {
    const parsed = new URL(urlString);
    const roomIdFromHost = parsed.host || parsed.pathname.replace(/^\//, "");
    return roomIdFromHost || DEFAULT_ROOM_ID;
  } catch {
    return DEFAULT_ROOM_ID;
  }
}

function updateTray(tray: Tray) {
  const summary = [
    desktopState.joined ? "Live" : "Ready",
    desktopState.micEnabled ? "Mic on" : "Mic muted",
    desktopState.screenEnabled ? "Sharing" : "Viewing",
    desktopState.controlMode ? "Control" : "Cursor",
  ].join("  ·  ");

  tray.setTitle(`Deskra  ${summary}`);
  tray.setMenu([
    {
      enabled: false,
      label: `Room: ${desktopState.roomId}`,
      type: "normal",
    },
    {
      enabled: false,
      label: `Status: ${desktopState.status}`,
      type: "normal",
    },
    {
      action: "join-room",
      label: desktopState.joined ? "Reconnect Room" : "Join Room",
      type: "normal",
    },
    {
      action: "toggle-mic",
      checked: desktopState.micEnabled,
      enabled: desktopState.joined,
      label: "Mute / Unmute",
      type: "checkbox",
    },
    {
      action: "toggle-screen",
      checked: desktopState.screenEnabled,
      enabled: desktopState.joined,
      label: "Screen Share",
      type: "checkbox",
    },
    {
      action: "toggle-control",
      checked: desktopState.controlMode,
      enabled: desktopState.joined,
      label: "Cursor Control",
      type: "checkbox",
    },
    {
      type: "separator",
      label: "",
    },
    {
      action: "show-viewer",
      label: "Open Viewer",
      type: "normal",
    },
    {
      action: "show-toolbar",
      label: "Open Toolbar",
      type: "normal",
    },
    {
      action: "quit-app",
      label: "Quit",
      type: "normal",
    },
  ]);
}

function sendDesktopCommand(targetWindow: BrowserWindow, command: string, payload?: Record<string, unknown>) {
  targetWindow.webview.sendMessageToWebviewViaExecute({
    command,
    payload,
    type: "desktop.command",
  });
}

function focusViewerWindow(viewerWindow: BrowserWindow) {
  viewerWindow.show();
  viewerWindow.focus();
}

function syncViewerWindowFrame(viewerWindow: BrowserWindow) {
  const shouldCompact = desktopState.screenEnabled && !desktopState.remoteShareActive;
  const frame = shouldCompact ? VIEWER_COMPACT_FRAME : VIEWER_EXPANDED_FRAME;
  viewerWindow.setFrame(frame.x, frame.y, frame.width, frame.height);
}

const collaborationServer = await startCollaborationServer();
const baseViewUrl = await getMainViewUrl();

const viewerWindow = new BrowserWindow({
  title: "Deskra Viewer",
  renderer: "cef",
  titleBarStyle: "hidden",
  url: buildRendererUrl(baseViewUrl, DEFAULT_ROOM_ID, "viewer"),
  frame: {
    ...VIEWER_EXPANDED_FRAME,
  },
});

const toolbarWindow = new BrowserWindow({
  title: "Deskra Controls",
  renderer: "cef",
  titleBarStyle: "hidden",
  transparent: true,
  url: buildRendererUrl(baseViewUrl, DEFAULT_ROOM_ID, "toolbar"),
  frame: {
    width: 460,
    height: 120,
    x: 160,
    y: 72,
  },
});

toolbarWindow.setAlwaysOnTop(true);
viewerWindow.setAlwaysOnTop(false);

const tray = new Tray({
  title: "Deskra",
});

updateTray(tray);

function loadRoom(roomId: string, join = false) {
  desktopState.roomId = roomId;
  viewerWindow.webview.loadURL(buildRendererUrl(baseViewUrl, roomId, "viewer", join));
  toolbarWindow.webview.loadURL(buildRendererUrl(baseViewUrl, roomId, "toolbar"));
  syncViewerWindowFrame(viewerWindow);
  updateTray(tray);
}

tray.on("tray-clicked", (event) => {
  switch (event.data.action) {
    case "join-room":
      focusViewerWindow(viewerWindow);
      toolbarWindow.show();
      sendDesktopCommand(viewerWindow, "join-room", { roomId: desktopState.roomId });
      break;
    case "toggle-mic":
      sendDesktopCommand(viewerWindow, "toggle-mic");
      break;
    case "toggle-screen":
      sendDesktopCommand(viewerWindow, "toggle-screen");
      break;
    case "toggle-control":
      sendDesktopCommand(viewerWindow, "toggle-control");
      break;
    case "show-viewer":
      focusViewerWindow(viewerWindow);
      break;
    case "show-toolbar":
      toolbarWindow.show();
      toolbarWindow.focus();
      break;
    case "quit-app":
      process.exit(0);
  }
});

((Electrobun as unknown) as { events: { on(name: string, handler: (event: { data: { url: string } }) => void): void } }).events.on(
  "open-url",
  (event: { data: { url: string } }) => {
    const roomId = parseRoomIdFromUrl(event.data.url);
    loadRoom(roomId, true);
    focusViewerWindow(viewerWindow);
    toolbarWindow.show();
    sendDesktopCommand(viewerWindow, "join-room", { roomId });
    Utils.showNotification({
      title: "Deskra room opened",
      body: `Joined room ${roomId}`,
    });
  },
);

collaborationServer.setPOCDesktopStateListener((nextState) => {
  Object.assign(desktopState, nextState);
  if (!desktopState.screenEnabled) {
    macosOverlay.hide();
  }
  syncViewerWindowFrame(viewerWindow);
  updateTray(tray);
});

collaborationServer.setPOCOverlayStateListener((overlayState) => {
  if (!desktopState.screenEnabled || !macosOverlay.available()) {
    macosOverlay.hide();
    return;
  }

  macosOverlay.applyState({
    cursors: overlayState.cursors ?? [],
    enabled: Boolean(overlayState.enabled),
  });
});

console.log(`Deskra POC started with collaboration server at ${APP_SERVER_ORIGIN}`);
