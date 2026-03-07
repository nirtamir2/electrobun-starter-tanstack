import type { ElectrobunConfig } from "electrobun";

export default {
  app: {
    name: "Deskra POC",
    identifier: "dev.deskra.poc",
    version: "0.1.0",
    urlSchemes: ["deskra"],
  },
  build: {
    // Vite builds to dist/, we copy from there
    copy: {
      "dist/index.html": "views/mainview/index.html",
      "dist/assets": "views/mainview/assets",
      "native/macos/libDeskraCursorOverlay.dylib": "native/macos/libDeskraCursorOverlay.dylib",
    },
    // Ignore Vite output in watch mode — HMR handles view rebuilds separately
    watchIgnore: ["dist/**"],
    mac: {
      bundleCEF: true,
      defaultRenderer: "cef",
    },
    linux: {
      bundleCEF: true,
      defaultRenderer: "cef",
    },
    win: {
      bundleCEF: true,
      defaultRenderer: "cef",
    },
  },
  scripts: {
    preBuild: "./scripts/build-macos-overlay.ts",
  },
} satisfies ElectrobunConfig;
