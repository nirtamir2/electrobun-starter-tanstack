declare module "electrobun/bun" {
  export const electrobunEventEmitter: {
    on(name: string, handler: (event: { data: any }) => void): void;
  };

  export class BrowserWindow {
    constructor(options: {
      title: string;
      url: string;
      renderer?: "native" | "cef";
      titleBarStyle?: "hidden" | "hiddenInset" | "default";
      transparent?: boolean;
      frame: {
        width: number;
        height: number;
        x: number;
        y: number;
      };
    });
    focus(): void;
    show(): void;
    setTitle(title: string): void;
    setAlwaysOnTop(alwaysOnTop: boolean): void;
    setFullScreen(fullScreen: boolean): void;
    setPosition(x: number, y: number): void;
    setSize(width: number, height: number): void;
    setFrame(x: number, y: number, width: number, height: number): void;
    webview: {
      loadURL(url: string): void;
      sendMessageToWebviewViaExecute(message: unknown): void;
    };
  }

  export const Updater: {
    localInfo: {
      channel(): Promise<string>;
    };
  };

  export const Utils: {
    showNotification(options: {
      title: string;
      body?: string;
      subtitle?: string;
      silent?: boolean;
    }): void;
  };

  export class Tray {
    constructor(options?: {
      image?: string;
      title?: string;
    });
    setMenu(
      menu: Array<{
        action?: string;
        checked?: boolean;
        enabled?: boolean;
        label: string;
        type?: "checkbox" | "normal" | "divider" | "separator";
      }>,
    ): void;
    setTitle(title: string): void;
    on(name: "tray-clicked", handler: (event: { data: { action: string } }) => void): void;
  }
}
