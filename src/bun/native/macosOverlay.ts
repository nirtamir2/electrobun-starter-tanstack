import { dlopen } from "bun:ffi";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type OverlayCursorState = {
  hue: number;
  label: string;
  peerId: string;
  pressed: boolean;
  x: number;
  y: number;
};

export type OverlayState = {
  cursors: Array<OverlayCursorState>;
  enabled: boolean;
};

function loadOverlayLibrary() {
  if (process.platform !== "darwin") {
    return null;
  }

  const dylibPath = join(process.cwd(), "native", "macos", "libDeskraCursorOverlay.dylib");
  if (!existsSync(dylibPath)) {
    return null;
  }

  try {
    return dlopen(dylibPath, {
      deskra_overlay_apply_state: {
        args: ["cstring"],
        returns: "i32",
      },
      deskra_overlay_available: {
        args: [],
        returns: "i32",
      },
      deskra_overlay_hide: {
        args: [],
        returns: "void",
      },
    });
  } catch (error) {
    console.error("Unable to load macOS overlay library", error);
    return null;
  }
}

const overlayLibrary = loadOverlayLibrary();

export const macosOverlay = {
  applyState(state: OverlayState) {
    if (!overlayLibrary) {
      return false;
    }

    const payload = new Uint8Array(Buffer.from(`${JSON.stringify(state)}\0`));
    return Boolean(overlayLibrary.symbols.deskra_overlay_apply_state(payload));
  },

  available() {
    if (!overlayLibrary) {
      return false;
    }

    return Boolean(overlayLibrary.symbols.deskra_overlay_available());
  },

  hide() {
    overlayLibrary?.symbols.deskra_overlay_hide();
  },
};
