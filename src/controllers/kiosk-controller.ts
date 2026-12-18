import type { ReactiveController, ReactiveControllerHost } from "lit";

type WebkitFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export type KioskHost = HTMLElement &
  ReactiveControllerHost & {
    readonly renderRoot: DocumentFragment | HTMLElement | null;
  };

export class KioskController implements ReactiveController {
  active = false;
  private nativeFullscreen = false;
  private fullscreenToken = 0;

  constructor(
    private host: KioskHost,
    private onBeforeExit?: () => void,
  ) {
    host.addController(this);
  }

  hostConnected() {
    document.removeEventListener(
      "fullscreenchange",
      this.handleFullscreenChange,
    );
    document.addEventListener("fullscreenchange", this.handleFullscreenChange);
    document.removeEventListener(
      "webkitfullscreenchange",
      this.handleFullscreenChange,
    );
    document.addEventListener(
      "webkitfullscreenchange",
      this.handleFullscreenChange,
    );
  }

  hostDisconnected() {
    document.removeEventListener(
      "fullscreenchange",
      this.handleFullscreenChange,
    );
    document.removeEventListener(
      "webkitfullscreenchange",
      this.handleFullscreenChange,
    );
    this.exit();
  }

  isTouchDevice(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(pointer: coarse)")?.matches ?? false)
    );
  }

  private setActive(active: boolean) {
    const changed = this.active !== active;
    this.active = active;
    this.host.toggleAttribute("kiosk", active);
    if (changed) this.host.requestUpdate();
  }

  private get ownsFullscreen() {
    // HA nests cards in shadow roots. Document.fullscreenElement can be an ancestor.
    const root = this.host.getRootNode() as
      | (Document & { webkitFullscreenElement?: Element | null })
      | (ShadowRoot & { webkitFullscreenElement?: Element | null });
    const doc = document as WebkitFullscreenDocument;
    return (
      root.fullscreenElement === this.host ||
      root.webkitFullscreenElement === this.host ||
      doc.fullscreenElement === this.host ||
      doc.webkitFullscreenElement === this.host
    );
  }

  private blurActiveInput() {
    const active = (this.host.renderRoot as ShadowRoot | null)?.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  private exitNativeFullscreen() {
    const doc = document as WebkitFullscreenDocument;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    if (typeof exit !== "function") return;
    try {
      void Promise.resolve(exit.call(doc)).catch(() => {});
    } catch {
      /* Ignore fullscreen exit errors. */
    }
  }

  exit() {
    this.fullscreenToken++;
    const hadNative = this.nativeFullscreen || this.ownsFullscreen;
    this.nativeFullscreen = false;
    this.blurActiveInput();
    this.onBeforeExit?.();
    this.setActive(false);
    if (hadNative) this.exitNativeFullscreen();
  }

  toggle = () => {
    if (this.active) {
      this.exit();
      return;
    }
    const token = ++this.fullscreenToken;
    this.setActive(true);
    // Use CSS-only kiosk on touch devices to avoid WebView soft-keyboard lockups.
    if (this.isTouchDevice()) return;
    const el = this.host as unknown as WebkitFullscreenElement;
    const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (typeof request === "function") {
      try {
        void Promise.resolve(request.call(el)).then(
          () => {
            if (this.fullscreenToken !== token || !this.active) {
              this.exitNativeFullscreen();
              return;
            }
            this.nativeFullscreen = true;
          },
          () => {
            /* Keep CSS kiosk fallback when fullscreen is denied. */
          },
        );
      } catch {
        /* Keep CSS kiosk fallback when fullscreen is unavailable. */
      }
    }
  };

  private handleFullscreenChange = () => {
    if (this.nativeFullscreen && !this.ownsFullscreen) {
      this.nativeFullscreen = false;
      this.blurActiveInput();
      if (this.active) this.setActive(false);
    }
  };
}
