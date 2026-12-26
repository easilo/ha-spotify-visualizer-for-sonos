import { css } from "lit";
export const styles = css`
  :host {
    display: block;
    container-type: inline-size;
    color-scheme: dark;

    /* Core surface & text tokens (Album theme defaults) */
    --sc-surface: #0d0d16;
    --sc-surface-input: #101016;
    --sc-surface-chip: rgba(16, 16, 28, 0.72);
    --sc-surface-menu: rgba(16, 16, 28, 0.96);
    --sc-surface-idle: rgba(13, 13, 22, 0.72);
    --sc-surface-toast: rgba(12, 12, 23, 0.9);
    --sc-surface-solid: #12121d;
    --sc-backdrop: #06050bbf;
    --sc-backdrop-solid: #06050be6;
    --sc-text: #fbfafe;
    --sc-text-strong: #ffffff;
    --sc-text-muted: #b9b7c9;
    --sc-text-dim: #9c9aad;
    --sc-text-badge: #dad8e8;
    --sc-text-subtitle: rgba(255, 255, 255, 0.86);
    --sc-text-progress: rgba(255, 255, 255, 0.78);
    --sc-border: rgba(255, 255, 255, 0.18);
    --sc-border-subtle: rgba(255, 255, 255, 0.14);
    --sc-border-hairline: #ffffff14;
    --sc-border-header: #ffffff12;
    --sc-border-input: #ffffff30;
    --sc-border-cover: rgba(255, 255, 255, 0.22);

    /* Semantic state colors */
    --sc-ok: #4ade80;
    --sc-amber: #ffc66a;
    --sc-info: #7dd3fc;
    --sc-danger: #f87171;

    /* Accent tokens (Album theme delegates to extracted album palette) */
    --sc-accent-primary: var(--accent-primary);
    --sc-accent-on-primary: var(--accent-on-primary, #090810);
    --sc-accent-secondary: var(--accent-secondary);
    --sc-accent-glow: var(--accent-glow);
    --sc-accent-glow-secondary: var(--accent-glow-secondary, transparent);
    --sc-accent-tint: var(--accent-tint, rgba(12, 12, 23, 0.88));
    --sc-accent-border: var(--accent-border, #ffffff2b);
    --sc-focus-ring: var(--sc-accent-secondary);

    /* Card & dialog surfaces */
    --sc-card-bg:
      linear-gradient(
        135deg,
        #ffffff16,
        transparent 35%,
        #ffffff04 78%,
        #ffffff0d
      ),
      radial-gradient(ellipse at top left, var(--sc-accent-glow), transparent 64%),
      radial-gradient(
        ellipse at bottom right,
        var(--sc-accent-glow-secondary),
        transparent 68%
      ),
      var(--sc-accent-tint);
    --sc-card-bg-size: auto;
    --sc-dialog-bg: var(--sc-card-bg);
    --sc-card-shadow:
      inset 0 1px 0 #ffffff26,
      inset 0 -1px 0 #ffffff08,
      0 18px 56px #0004,
      0 0 40px -12px var(--sc-accent-glow);
    --sc-cover-shadow:
      0 10px 28px rgba(0, 0, 0, 0.42),
      0 0 40px -10px var(--sc-accent-glow);
    --sc-primary-bg: var(--sc-accent-primary);
    --sc-primary-shadow: 0 3px 18px var(--sc-accent-glow);
    --sc-primary-shadow-hover: 0 4px 22px var(--sc-accent-glow);

    /* Radii */
    --sc-radius-card: 24px;
    --sc-radius-dialog: 24px;
    --sc-radius-cover: 20px;
    --sc-radius-panel: 14px;
    --sc-radius-control: 12px;
    --sc-radius-row: 10px;
    --sc-radius-pill: 99px;
    --sc-dot-radius: 50%;

    /* Typography */
    --sc-font-body: var(--primary-font-family, system-ui);
    --sc-font-display: var(--sc-font-body);
    --sc-font-mono: ui-monospace, monospace;
  }

  :host([data-theme="dark-technical"]) {
    --sc-surface: #05070a;
    --sc-surface-input: #080b10;
    --sc-surface-chip: rgba(10, 14, 19, 0.88);
    --sc-surface-menu: rgba(10, 14, 19, 0.96);
    --sc-surface-idle: rgba(10, 14, 19, 0.9);
    --sc-surface-toast: rgba(10, 14, 19, 0.94);
    --sc-surface-solid: #0a0e13;
    --sc-backdrop: rgba(5, 7, 10, 0.8);
    --sc-backdrop-solid: rgba(5, 7, 10, 0.92);
    --sc-text: #e8edf4;
    --sc-text-strong: #f5f7fa;
    --sc-text-muted: #8b96a5;
    --sc-text-dim: #8b96a5;
    --sc-text-badge: #e8edf4;
    --sc-text-subtitle: #8b96a5;
    --sc-text-progress: #8b96a5;
    --sc-border: rgba(210, 220, 235, 0.14);
    --sc-border-subtle: rgba(210, 220, 235, 0.14);
    --sc-border-hairline: rgba(210, 220, 235, 0.12);
    --sc-border-header: rgba(210, 220, 235, 0.14);
    --sc-border-input: rgba(210, 220, 235, 0.22);
    --sc-border-cover: rgba(210, 220, 235, 0.28);

    /* Fixed chrome / steel accents (demotes extracted artwork palette on UI chrome) */
    --sc-accent-primary: #d9e3ee;
    --sc-accent-on-primary: #05070a;
    --sc-accent-secondary: #e6ebf2;
    --sc-accent-glow: rgba(210, 220, 235, 0.14);
    --sc-accent-glow-secondary: transparent;
    --sc-accent-tint: rgba(10, 14, 19, 0.92);
    --sc-accent-border: rgba(210, 220, 235, 0.18);
    --sc-focus-ring: #7fa6c9;

    /* Blueprint grid background on card, crisp dark technical surface on overlays */
    --sc-card-bg:
      linear-gradient(rgba(210, 224, 240, 0.095) 1px, transparent 1px),
      linear-gradient(90deg, rgba(210, 224, 240, 0.095) 1px, transparent 1px),
      linear-gradient(180deg, rgba(18, 25, 34, 0.28), rgba(5, 7, 10, 0.96));
    --sc-card-bg-size: 48px 48px, 48px 48px, 100% 100%;
    --sc-dialog-bg: rgba(10, 14, 19, 0.94);
    --sc-card-shadow:
      inset 0 1px 0 rgba(226, 236, 248, 0.18),
      0 18px 48px rgba(0, 0, 0, 0.55),
      0 0 28px -12px rgba(210, 224, 240, 0.16);
    --sc-cover-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.55),
      0 0 0 3px #0a0e13,
      0 0 0 5px rgba(188, 204, 220, 0.45),
      0 0 0 6px rgba(255, 255, 255, 0.16),
      0 14px 36px rgba(0, 0, 0, 0.72),
      0 0 28px -8px rgba(214, 226, 240, 0.22);
    --sc-primary-bg: linear-gradient(
      180deg,
      #ffffff 0%,
      #d2dce7 46%,
      #8ea1b5 56%,
      #e6edf5 100%
    );
    --sc-primary-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.85),
      0 2px 16px rgba(214, 226, 240, 0.28);
    --sc-primary-shadow-hover:
      inset 0 1px 0 rgba(255, 255, 255, 0.95),
      0 3px 22px rgba(226, 236, 248, 0.38);

    /* Tighter geometry */
    --sc-radius-card: 10px;
    --sc-radius-dialog: 10px;
    --sc-radius-cover: 10px;
    --sc-radius-panel: 8px;
    --sc-radius-control: 8px;
    --sc-radius-row: 6px;
    --sc-radius-pill: 99px;
    --sc-dot-radius: 2px;

    /* Technical typography */
    --sc-font-display: "Michroma", "Syncopate", system-ui, sans-serif;
    --sc-font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  :host([kiosk]) {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: var(--sc-surface);
    width: 100vw;
    height: 100vh;
    height: 100dvh;
  }
  * {
    box-sizing: border-box;
  }
  ha-card,
  dialog {
    color: var(--sc-text);
    background: var(--sc-card-bg);
    background-size: var(--sc-card-bg-size);
    -webkit-backdrop-filter: blur(28px) saturate(150%);
    backdrop-filter: blur(28px) saturate(150%);
    box-shadow: var(--sc-card-shadow);
    font: 500 15px/1.45 var(--sc-font-body);
    border: 1px solid var(--sc-accent-border);
    border-radius: var(--sc-radius-card);
    transition:
      border-color 0.35s ease,
      box-shadow 0.35s ease;
  }
  dialog {
    background: var(--sc-dialog-bg);
    border-radius: var(--sc-radius-dialog);
  }
  ha-card {
    --ha-card-background: transparent;
    --ha-card-border-color: var(--sc-accent-border);
    --ha-card-box-shadow: none;
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    min-height: clamp(440px, 68cqw, 560px);
    padding: 12px 16px 14px;
    overflow: hidden;
  }
  :host([data-theme="dark-technical"]) ha-card {
    background-color: var(--sc-surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
  :host([data-theme="dark-technical"]) dialog {
    -webkit-backdrop-filter: blur(18px);
    backdrop-filter: blur(18px);
  }
  :host(:fullscreen) ha-card,
  ha-card.kiosk {
    height: 100%;
    min-height: 0;
    gap: 12px;
    border-radius: 0;
    border: none;
    padding: 10px 16px 14px;
    overflow: hidden;
  }
  .viz-bg,
  .scrim {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .viz-bg {
    z-index: 0;
    opacity: 0.92;
    contain: layout paint;
  }
  .viz-bg sonos-visualizer-canvas {
    position: absolute;
    inset: 0;
  }
  .scrim {
    z-index: 1;
    background:
      radial-gradient(
        circle at 50% 46%,
        rgba(10, 9, 20, 0.42) 0%,
        rgba(10, 9, 20, 0.08) 54%,
        rgba(10, 9, 20, 0.28) 100%
      ),
      linear-gradient(
        to bottom,
        rgba(10, 9, 20, 0.36) 0%,
        transparent 12%,
        transparent 78%,
        rgba(10, 9, 20, 0.74) 100%
      );
  }
  :host([data-theme="dark-technical"]) .scrim {
    background:
      radial-gradient(
        circle at 50% 44%,
        rgba(5, 7, 10, 0.28) 0%,
        rgba(5, 7, 10, 0.06) 54%,
        rgba(5, 7, 10, 0.48) 100%
      ),
      linear-gradient(
        to bottom,
        rgba(5, 7, 10, 0.45) 0%,
        transparent 14%,
        transparent 76%,
        rgba(5, 7, 10, 0.82) 100%
      );
  }
  .card-header,
  .main,
  .dock {
    position: relative;
    z-index: 2;
  }
  .card-header {
    z-index: 4;
  }
  h2,
  h3,
  h4,
  p {
    margin: 0;
  }
  article header h2 {
    font-size: clamp(18px, 3cqw, 24px);
    letter-spacing: -0.03em;
    margin-right: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .overlay-index {
    display: none;
  }
  :host([data-theme="dark-technical"]) article header h2 {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    font-family: var(--sc-font-mono);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--sc-text-strong);
  }
  :host([data-theme="dark-technical"]) .overlay-index {
    display: inline;
    color: var(--sc-focus-ring);
    font-weight: 600;
  }
  .track-meta h2,
  h3 {
    font-size: clamp(17px, 3cqw, 22px);
    font-weight: 700;
    line-height: 1.22;
    letter-spacing: -0.02em;
    color: var(--sc-text-strong);
    text-shadow: 0 1px 8px rgba(0, 0, 0, 0.8);
  }
  :host([data-theme="dark-technical"]) .track-meta h2 {
    font-family: var(--sc-font-display);
    font-weight: 400;
    font-size: clamp(14px, 2.5cqw, 19px);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    text-shadow: none;
    background: linear-gradient(
      180deg,
      #ffffff 0%,
      #eef4fa 26%,
      #526478 52%,
      #dce6f0 74%,
      #6a7e93 100%
    );
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    -webkit-text-fill-color: transparent;
  }
  h4 {
    margin: 18px 0 6px;
  }
  .section-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--sc-text-dim);
    margin: 14px 0 6px;
  }
  :host([data-theme="dark-technical"]) .section-label {
    font-family: var(--sc-font-mono);
    font-weight: 600;
    font-size: 10.5px;
    letter-spacing: 0.12em;
    color: var(--sc-text-muted);
    padding-bottom: 4px;
    border-bottom: 1px solid var(--sc-border-hairline);
  }
  p,
  small,
  .progress {
    color: var(--sc-text-muted);
  }
  .muted-note {
    font-size: 13px;
    color: var(--sc-text-dim);
    padding: 8px 0;
  }
  small,
  .badge {
    font-size: 11px;
    letter-spacing: 0.04em;
    font-weight: 600;
  }
  header,
  .actions,
  button,
  .row,
  .filters,
  nav,
  .volume,
  .room-volume,
  .progress,
  .room {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .card-header {
    justify-content: space-between;
    gap: 6px;
    flex: none;
  }
  .actions {
    gap: 5px;
    flex-wrap: nowrap;
    min-width: 0;
  }
  button,
  .badge {
    color: inherit;
    background: linear-gradient(160deg, #ffffff13, #ffffff06);
    border: 1px solid #ffffff21;
    border-radius: var(--sc-radius-pill);
    padding: 10px;
    font: inherit;
  }
  :host([data-theme="dark-technical"]) button:not(.primary) {
    background: rgba(255, 255, 255, 0.03);
    border-color: rgba(210, 222, 236, 0.26);
    color: #cdd8e4;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    font-size: 11.5px;
    letter-spacing: 0.02em;
    max-width: 34%;
    min-width: 0;
    overflow: hidden;
    background: var(--sc-surface-chip);
    border-color: var(--sc-accent-border);
    color: var(--sc-text-badge);
    flex: none;
  }
  .badge-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :host([data-theme="dark-technical"]) .badge {
    font-family: var(--sc-font-mono);
    font-size: 10.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    border-color: rgba(210, 222, 236, 0.3);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }
  :host([data-theme="dark-technical"]) .actions > button,
  :host([data-theme="dark-technical"]) .more-btn {
    border-color: rgba(210, 222, 236, 0.28);
    color: #dce5ef;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }
  :host([data-theme="dark-technical"]) .badge.amber {
    color: var(--sc-amber);
    border-color: rgba(255, 198, 106, 0.45);
  }
  .badge .dot {
    width: 7px;
    height: 7px;
    border-radius: var(--sc-dot-radius);
    background: var(--sc-ok);
    box-shadow: 0 0 6px rgba(74, 222, 128, 0.7);
    flex: none;
  }
  .badge.amber .dot {
    background: var(--sc-amber);
    box-shadow: 0 0 6px rgba(255, 198, 106, 0.7);
  }
  .badge.other .dot {
    background: var(--sc-info);
    box-shadow: 0 0 6px rgba(125, 211, 252, 0.65);
  }
  .badge.idle .dot {
    background: var(--sc-text-dim);
    box-shadow: none;
  }
  .badge.unavailable .dot {
    background: var(--sc-danger);
    box-shadow: 0 0 6px rgba(248, 113, 113, 0.65);
  }
  .actions > button,
  .more-btn {
    position: relative;
    flex: none;
    min-width: 36px;
    min-height: 36px;
    height: 36px;
    padding: 0 10px;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
    background: var(--sc-surface-chip);
    border-color: var(--sc-border);
  }
  .actions > button svg,
  .more-btn svg {
    width: 18px;
    height: 18px;
  }
  .btn-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 120px;
    line-height: 1.3;
  }
  :host([data-theme="dark-technical"]) .btn-label {
    font-family: var(--sc-font-mono);
    font-size: 11px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .sleep-label {
    white-space: nowrap;
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    line-height: 1.3;
  }
  .more-wrap {
    position: relative;
    display: none;
    flex: none;
  }
  .more-dot {
    position: absolute;
    top: 5px;
    right: 5px;
    width: 6px;
    height: 6px;
    border-radius: var(--sc-dot-radius);
    background: var(--sc-accent-primary);
  }
  .more-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 10;
    min-width: 190px;
    padding: 6px;
    border-radius: var(--sc-radius-panel);
    background: var(--sc-surface-menu);
    border: 1px solid var(--sc-accent-border);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .more-menu button {
    width: 100%;
    justify-content: flex-start;
    border-radius: var(--sc-radius-row);
    border-color: transparent;
    background: transparent;
    padding: 8px 10px;
    font-size: 13px;
    min-height: 40px;
  }
  .more-menu button:hover:enabled {
    background: rgba(255, 255, 255, 0.1);
  }
  .count-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: var(--sc-radius-pill);
    background: var(--sc-accent-primary);
    color: var(--sc-accent-on-primary);
    font-size: 10px;
    font-weight: 800;
  }
  :host([data-theme="dark-technical"]) .count-badge {
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
  }
  button {
    cursor: pointer;
    justify-content: center;
    min-height: 36px;
    transition:
      background 0.16s,
      border-color 0.25s;
  }
  button:hover:enabled {
    background: #ffffff1a;
  }
  :host([data-theme="dark-technical"]) button:not(.primary):hover:enabled {
    background: linear-gradient(
      180deg,
      rgba(230, 238, 248, 0.14) 0%,
      rgba(155, 173, 192, 0.06) 100%
    );
    border-color: rgba(226, 236, 248, 0.5);
    color: #f5f8fc;
  }
  button:disabled {
    opacity: 0.38;
    cursor: default;
  }
  button[aria-pressed="true"] {
    color: var(--sc-accent-secondary);
    border-color: var(--sc-accent-primary);
    opacity: 1;
  }
  .actions > button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--sc-accent-primary) 16%, transparent);
  }
  :host([data-theme="dark-technical"]) button[aria-pressed="true"],
  :host([data-theme="dark-technical"]) .actions > button[aria-pressed="true"] {
    background: linear-gradient(
      180deg,
      rgba(235, 242, 250, 0.22) 0%,
      rgba(155, 173, 192, 0.1) 100%
    );
    border-color: rgba(230, 238, 248, 0.58);
    color: #f5f8fc;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
  }
  :focus-visible {
    outline: 2px solid var(--sc-focus-ring);
    outline-offset: 2px;
  }
  svg {
    width: 18px;
    height: 18px;
    flex: none;
  }
  .main {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin: 0;
  }
  .metadata {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 12px;
    width: 100%;
    min-width: 0;
  }
  .cover,
  .idle {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: var(--sc-radius-cover);
    background: var(--sc-surface);
    isolation: isolate;
  }
  .cover {
    z-index: 0;
    width: min(100%, clamp(240px, 52cqw, 390px));
    aspect-ratio: 1;
    border: 1px solid var(--sc-border-cover);
    box-shadow: var(--sc-cover-shadow);
    flex: none;
  }
  :host([data-theme="dark-technical"]) .cover {
    border: 2px solid rgba(226, 234, 244, 0.58);
  }
  :host(:fullscreen) ha-card .metadata,
  ha-card.kiosk .metadata {
    height: 100%;
  }
  :host(:fullscreen) ha-card .cover,
  ha-card.kiosk .cover {
    width: auto;
    max-width: calc(100vw - 32px);
    height: min(calc(100vw - 32px), max(140px, calc(100% - 62px)));
  }
  .cover svg {
    width: 28%;
    height: 28%;
    color: var(--sc-accent-primary);
  }
  .idle > img,
  .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: -1;
  }
  .idle > img {
    opacity: 0.4;
  }
  .idle {
    padding: 20px;
    min-width: 0;
    width: min(100%, 420px);
    min-height: 220px;
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
    gap: 14px;
    border: 1px solid var(--sc-border-subtle);
    background: var(--sc-surface-idle);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
  }
  .idle-wordmark {
    display: none;
  }
  :host([data-theme="dark-technical"]) .idle-wordmark {
    display: block;
    font-family: var(--sc-font-display);
    font-size: clamp(16px, 3cqw, 22px);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    text-align: center;
    background: linear-gradient(
      180deg,
      #f5f7fa 0%,
      #9fb0c3 55%,
      #e6ebf2 100%
    );
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .shelf {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 10px;
    width: 100%;
    margin-top: 8px;
  }
  .idle .shelf {
    margin-top: 4px;
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: clamp(92px, 35%, 130px);
    overflow-x: auto;
    scroll-snap-type: x proximity;
    padding: 2px;
  }
  .idle .shelf button {
    scroll-snap-align: start;
  }
  .shelf > button {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 6px;
    padding: 7px;
    border-radius: var(--sc-radius-panel);
    text-align: left;
    min-width: 0;
    min-height: 44px;
  }
  .shelf > button > img {
    position: static;
    width: 100%;
    aspect-ratio: 1;
    height: auto;
    border-radius: var(--sc-radius-row);
    object-fit: cover;
    opacity: 1;
    z-index: auto;
  }
  .shelf > button > span {
    font-size: 11px;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
  }
  .track-meta {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 480px;
    min-width: 0;
  }
  .track-meta p {
    margin-top: 3px;
    font-size: clamp(13px, 1.9cqw, 14.5px);
    color: var(--sc-text-subtitle);
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
  }
  :host([data-theme="dark-technical"]) .track-meta p {
    text-shadow: none;
  }
  .metadata div,
  .summary {
    min-width: 0;
  }
  .metadata h2,
  .metadata h3,
  .metadata p,
  .summary p,
  .summary strong {
    display: block;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }
  .dock {
    display: flex;
    flex-direction: column;
    gap: 10px;
    flex: none;
    width: 100%;
  }
  .progress {
    font: 11.5px var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--sc-text-progress);
    gap: 10px;
  }
  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    background: transparent;
    cursor: pointer;
    min-width: 0;
    width: 100%;
    height: 32px;
    margin: 0;
  }
  input[type="range"]:disabled {
    opacity: 0.4;
    cursor: default;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 5px;
    border-radius: 99px;
    background: linear-gradient(
      to right,
      var(--sc-accent-primary) var(--pct, 0%),
      rgba(255, 255, 255, 0.2) var(--pct, 0%)
    );
    transition: height 0.15s ease;
  }
  :host([data-theme="dark-technical"])
    input[type="range"]::-webkit-slider-runnable-track {
    background:
      linear-gradient(90deg, #7c90a4 0%, #c6d3e1 55%, #f4f7fb 100%) 0 0 /
        var(--pct, 0%) 100% no-repeat,
      rgba(210, 222, 236, 0.18);
  }
  input[type="range"]:not(:disabled):hover::-webkit-slider-runnable-track,
  input[type="range"]:not(:disabled):active::-webkit-slider-runnable-track,
  input[type="range"]:not(:disabled):focus-visible::-webkit-slider-runnable-track {
    height: 7px;
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--sc-text);
    border: 2px solid var(--sc-accent-primary);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);
    margin-top: -4.5px;
    transition:
      transform 0.15s ease,
      margin-top 0.15s ease;
  }
  input[type="range"]:not(:disabled):hover::-webkit-slider-thumb,
  input[type="range"]:not(:disabled):active::-webkit-slider-thumb,
  input[type="range"]:not(:disabled):focus-visible::-webkit-slider-thumb {
    transform: scale(1.18);
    margin-top: -3.5px;
  }
  input[type="range"]::-moz-range-track {
    height: 5px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.2);
    transition: height 0.15s ease;
  }
  input[type="range"]::-moz-range-progress {
    height: 5px;
    border-radius: 99px;
    background: var(--sc-accent-primary);
    transition: height 0.15s ease;
  }
  :host([data-theme="dark-technical"]) input[type="range"]::-moz-range-progress {
    background: linear-gradient(90deg, #7c90a4 0%, #c6d3e1 55%, #f4f7fb 100%);
  }
  input[type="range"]:not(:disabled):hover::-moz-range-track,
  input[type="range"]:not(:disabled):hover::-moz-range-progress,
  input[type="range"]:not(:disabled):active::-moz-range-track,
  input[type="range"]:not(:disabled):active::-moz-range-progress {
    height: 7px;
  }
  input[type="range"]::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--sc-text);
    border: 2px solid var(--sc-accent-primary);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);
    transition: transform 0.15s ease;
  }
  input[type="range"]:not(:disabled):hover::-moz-range-thumb,
  input[type="range"]:not(:disabled):active::-moz-range-thumb {
    transform: scale(1.18);
  }
  .controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 8px;
  }
  nav {
    grid-column: 2;
    justify-self: center;
    gap: clamp(8px, 1.8cqw, 16px);
  }
  nav button {
    position: relative;
    background: none;
    border: none;
    width: 38px;
    height: 38px;
    min-height: 38px;
    padding: 0;
  }
  :host([data-theme="dark-technical"]) nav button:not(.primary) {
    border: 1px solid rgba(210, 222, 236, 0.26);
    background: rgba(255, 255, 255, 0.03);
    color: #cdd8e4;
  }
  :host([data-theme="dark-technical"]) nav button:not(.primary):hover:enabled {
    border-color: rgba(226, 236, 248, 0.52);
    background: linear-gradient(
      180deg,
      rgba(230, 238, 248, 0.14) 0%,
      rgba(155, 173, 192, 0.06) 100%
    );
    color: #f5f8fc;
  }
  :host([data-theme="dark-technical"]) .primary {
    border-color: rgba(255, 255, 255, 0.65);
  }
  :host([data-theme="dark-technical"]) .vol-step,
  :host([data-theme="dark-technical"]) .mute-btn {
    border: 1px solid rgba(210, 222, 236, 0.26);
    background: rgba(255, 255, 255, 0.03);
    color: #cdd8e4;
  }
  :host([data-theme="dark-technical"]) .vol-step:hover:enabled,
  :host([data-theme="dark-technical"]) .mute-btn:hover:enabled {
    border-color: rgba(226, 236, 248, 0.52);
    background: linear-gradient(
      180deg,
      rgba(230, 238, 248, 0.14) 0%,
      rgba(155, 173, 192, 0.06) 100%
    );
    color: #f5f8fc;
  }
  nav button:active:enabled {
    transform: scale(0.92);
  }
  nav svg {
    width: 20px;
    height: 20px;
  }
  .primary {
    background: var(--sc-primary-bg);
    box-shadow: var(--sc-primary-shadow);
    padding: 10px 16px;
    color: var(--sc-accent-on-primary);
    font-weight: 750;
    transition:
      transform 0.12s ease,
      filter 0.15s ease,
      box-shadow 0.2s ease,
      background 0.16s,
      border-color 0.25s;
  }
  .primary:hover:enabled {
    background: var(--sc-primary-bg);
    filter: brightness(1.1);
    box-shadow: var(--sc-primary-shadow-hover);
  }
  .primary:active:enabled {
    transform: scale(0.95);
    filter: brightness(0.96);
  }
  .primary.play {
    width: 46px;
    height: 46px;
    min-height: 46px;
    padding: 0;
    margin: 0 4px;
  }
  .play svg {
    width: 24px;
    height: 24px;
  }
  .volume {
    grid-column: 3;
    justify-self: end;
    width: min(100%, 248px);
    gap: 8px;
  }
  .vol-step {
    position: relative;
    min-height: 34px;
    min-width: 34px;
    width: 34px;
    height: 34px;
    padding: 0;
    flex: none;
    background: rgba(255, 255, 255, 0.05);
    border-color: var(--sc-border-subtle);
  }
  .vol-step svg {
    width: 16px;
    height: 16px;
  }
  .mute-btn {
    position: relative;
    min-height: 34px;
    min-width: 34px;
    width: 34px;
    height: 34px;
    padding: 0;
    flex: none;
    background: none;
    border-color: transparent;
    color: var(--sc-text-muted);
  }
  .mute-btn svg {
    width: 18px;
    height: 18px;
  }
  .mute-btn:hover:enabled {
    background: #ffffff14;
    border-color: #ffffff21;
  }
  .mute-btn[aria-pressed="true"] {
    color: var(--sc-accent-secondary);
    border-color: var(--sc-accent-primary);
    background: linear-gradient(160deg, #ffffff13, #ffffff06);
  }
  .room-volume {
    width: 100%;
    gap: 8px;
  }
  .room-volume .vol-step,
  .room-volume .mute-btn {
    width: 36px;
    height: 36px;
    min-height: 36px;
  }
  .room-volume input[type="range"] {
    height: 32px;
  }
  .toast-stack {
    position: absolute;
    top: 56px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 3;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    max-width: calc(100% - 32px);
    pointer-events: none;
  }
  .toast-stack > .amber,
  .toast-stack [role="status"]:not(:empty),
  .toast-stack [role="alert"]:not(:empty) {
    margin: 0;
    padding: 6px 12px;
    border-radius: var(--sc-radius-pill);
    background: var(--sc-surface-toast);
    border: 1px solid var(--sc-border);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
    font-size: 12px;
    text-align: center;
    overflow-wrap: anywhere;
    pointer-events: auto;
  }
  .feedback {
    display: grid;
    gap: 4px;
  }
  .feedback:not(.visible) {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
    pointer-events: none;
  }
  .feedback p:empty {
    margin: 0;
    height: 0;
    overflow: hidden;
  }
  dialog .feedback.visible {
    margin-bottom: 10px;
  }
  .amber,
  [role="alert"] {
    color: var(--sc-amber);
  }
  [role="alert"]:not(:empty) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .alert-dismiss {
    min-height: 24px;
    min-width: 24px;
    width: 24px;
    height: 24px;
    padding: 0;
    border-color: transparent;
    background: transparent;
    color: inherit;
    flex: none;
  }
  .alert-dismiss svg {
    width: 14px;
    height: 14px;
  }
  [role="alert"],
  [role="status"] {
    margin-top: 8px;
    font-size: 12px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  dialog {
    width: min(540px, 94vw);
    padding: 0;
    max-height: 85dvh;
    overflow: hidden;
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    background: var(--sc-backdrop);
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
  }
  article {
    display: flex;
    flex-direction: column;
    max-height: 85dvh;
    padding: 0;
  }
  article header {
    position: relative;
    flex: none;
    padding: 20px 20px 14px;
    margin-bottom: 0;
    border-bottom: 1px solid var(--sc-border-header);
    touch-action: none;
  }
  .overlay-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 14px 20px 20px;
    overscroll-behavior: contain;
  }
  .drag-handle {
    position: absolute;
    top: 6px;
    left: 50%;
    transform: translateX(-50%);
    width: 36px;
    height: 4px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.28);
    pointer-events: none;
  }
  input[type="search"] {
    width: 100%;
    background: var(--sc-surface-input);
    color: var(--sc-text-strong);
    border: 1px solid var(--sc-border-input);
    border-radius: var(--sc-radius-control);
    font: inherit;
    padding: 12px 13px;
  }
  .filters {
    margin: 12px 0;
    flex-wrap: wrap;
    gap: 6px;
  }
  .filters button {
    text-transform: capitalize;
    font-size: 12px;
    min-height: 34px;
    padding: 6px 12px;
  }
  :host([data-theme="dark-technical"]) .filters button {
    font-family: var(--sc-font-mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .row,
  .room {
    border-radius: 0;
    padding: 10px 0;
    border: none;
    background: none;
    border-bottom: 1px solid var(--sc-border-hairline);
    text-align: left;
    width: 100%;
  }
  :host([data-theme="dark-technical"]) button.row {
    border-radius: var(--sc-radius-row);
    padding: 10px 8px;
    border: 1px solid transparent;
    border-bottom-color: var(--sc-border-hairline);
  }
  :host([data-theme="dark-technical"]) button.row:hover:enabled {
    border-color: rgba(210, 220, 235, 0.28);
    background: rgba(210, 220, 235, 0.06);
  }
  .row img {
    width: 42px;
    height: 42px;
    border-radius: 8px;
    object-fit: cover;
    flex: none;
  }
  :host([data-theme="dark-technical"]) .row img {
    border-radius: 6px;
  }
  .row button {
    min-width: 36px;
    min-height: 36px;
    padding: 8px;
  }
  .row .row-play {
    flex: 1;
    min-width: 0;
    justify-content: flex-start;
    gap: 10px;
    padding: 4px 6px 4px 0;
    border: none;
    border-radius: var(--sc-radius-row);
    background: transparent;
    text-align: left;
  }
  .row .row-play:hover:enabled {
    background: rgba(255, 255, 255, 0.08);
  }
  :host([data-theme="dark-technical"]) .row .row-play {
    border: 1px solid transparent;
    padding: 4px 8px;
  }
  :host([data-theme="dark-technical"]) .row .row-play:hover:enabled {
    background: rgba(210, 220, 235, 0.06);
    border-color: rgba(210, 220, 235, 0.24);
  }
  .row-play-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 99px;
    color: var(--sc-text-muted);
    flex: none;
  }
  .queue-index {
    width: 24px;
    flex: none;
    text-align: right;
    font-size: 12px;
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--sc-text-dim);
  }
  .vol-pct {
    min-width: 34px;
    text-align: right;
    font-size: 12px;
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--sc-text-muted);
    flex: none;
  }
  .summary {
    flex: 1;
  }
  .summary p {
    font-size: 12px;
  }
  .room {
    flex-wrap: wrap;
  }
  .room > button:first-child {
    margin-right: auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
    text-align: left;
  }
  .group-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .group-actions button {
    flex: 1 1 0;
    min-height: 42px;
    font-size: 13px;
    padding: 8px 14px;
  }
  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 14px;
    margin-bottom: 12px;
    border-radius: var(--sc-radius-panel);
    background: #ffffff0e;
    border: 1px solid var(--sc-accent-border);
  }
  .confirm p {
    flex: 1 1 180px;
    font-size: 13px;
    color: var(--sc-text);
  }
  .confirm button {
    min-height: 40px;
    padding: 8px 14px;
    font-size: 13px;
  }
  .sleep-active {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    margin-bottom: 12px;
    border-radius: var(--sc-radius-control);
    background: color-mix(in srgb, var(--sc-accent-primary) 12%, transparent);
    border: 1px solid
      color-mix(in srgb, var(--sc-accent-primary) 35%, transparent);
    font-size: 13px;
  }
  .sleep-active strong {
    color: var(--sc-accent-secondary);
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
  }
  .sleep-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .sleep-grid button {
    min-height: 46px;
    border-radius: var(--sc-radius-panel);
    font-size: 14px;
    padding: 10px 14px;
  }
  .custom-sleep {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .custom-sleep-field {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border-radius: var(--sc-radius-control);
    background: var(--sc-surface-input);
    border: 1px solid var(--sc-border-input);
  }
  .custom-sleep-field:focus-within {
    outline: 2px solid var(--sc-focus-ring);
    outline-offset: 2px;
    border-color: var(--sc-accent-primary);
  }
  .custom-sleep-field input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    color: var(--sc-text-strong);
    font: inherit;
    padding: 10px 0;
    outline: none;
  }
  .custom-sleep-field span {
    font-size: 12px;
    color: var(--sc-text-dim);
  }
  .custom-sleep button[type="submit"] {
    min-height: 42px;
    border-radius: var(--sc-radius-control);
    padding: 0 18px;
  }
  .cancel-sleep {
    width: 100%;
    min-height: 40px;
    border-radius: var(--sc-radius-control);
    background: transparent;
    color: var(--sc-danger);
    font-size: 13px;
  }

  /* Appearance overlay: Theme picker + Visualizer presets */
  .theme-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 10px;
  }
  .room-theme-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
  }
  .room-theme-toggle,
  .room-theme-clear {
    min-height: 32px;
    padding: 4px 12px;
    font-size: 12px;
    border-radius: var(--sc-radius-control);
  }
  .room-theme-toggle {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
  }
  .room-theme-clear {
    flex: none;
  }
  .room-theme-status {
    font-size: 12px;
    color: var(--sc-text-muted);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .section-label-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .auto-rotate-tag {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--sc-accent-secondary);
  }
  :host([data-theme="dark-technical"]) .room-theme-toggle,
  :host([data-theme="dark-technical"]) .room-theme-clear,
  :host([data-theme="dark-technical"]) .room-theme-status {
    font-family: var(--sc-font-mono);
    font-size: 11px;
    letter-spacing: 0.05em;
  }
  .theme-option {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    gap: 6px;
    padding: 10px 12px;
    border-radius: var(--sc-radius-panel);
    text-align: left;
    min-width: 0;
    min-height: 76px;
  }
  .theme-swatch {
    width: 100%;
    height: 36px;
    border-radius: var(--sc-radius-row);
    border: 1px solid var(--sc-border);
    overflow: hidden;
    position: relative;
  }
  .theme-swatch.album {
    background:
      radial-gradient(circle at 22% 30%, var(--accent-primary, #7c8aa6), transparent 65%),
      radial-gradient(circle at 82% 75%, var(--accent-secondary, #a7b6d4), transparent 65%),
      #0d0d16;
  }
  .theme-swatch.dark-technical {
    background:
      linear-gradient(rgba(210, 220, 235, 0.14) 1px, transparent 1px),
      linear-gradient(90deg, rgba(210, 220, 235, 0.14) 1px, transparent 1px),
      linear-gradient(135deg, #05070a 0%, #10161e 100%);
    background-size: 12px 12px, 12px 12px, 100% 100%;
  }
  .theme-swatch.dark-technical::after {
    content: "";
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 8px;
    height: 3px;
    border-radius: 99px;
    background: linear-gradient(90deg, #f5f7fa, #9fb0c3, #e6ebf2);
  }
  .theme-option strong {
    font-size: 13px;
    line-height: 1.25;
  }
  .theme-option small {
    font-size: 11px;
    font-weight: 400;
    color: var(--sc-text-muted);
    line-height: 1.3;
  }
  .previews {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .previews button {
    border-radius: var(--sc-radius-panel);
    display: block;
    min-width: 0;
    font-size: 13px;
  }
  .previews sonos-visualizer-canvas {
    height: 85px;
    margin-bottom: 8px;
  }
  .beat-sync {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: var(--sc-radius-panel);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid var(--sc-border-hairline);
  }
  .beat-sync-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .beat-tap {
    flex: 1 1 140px;
    min-height: 40px;
    padding: 8px 14px;
    border-radius: var(--sc-radius-control);
    font-size: 13px;
    font-weight: 600;
  }
  .beat-readout {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    min-width: 78px;
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    line-height: 1.25;
  }
  .beat-readout strong {
    font-size: 13px;
    color: var(--sc-text-strong);
  }
  .beat-readout small {
    font-size: 10.5px;
    color: var(--sc-text-dim);
  }
  .beat-reset {
    min-height: 36px;
    padding: 6px 12px;
    border-radius: var(--sc-radius-control);
    font-size: 12px;
  }
  .beat-nudge {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .beat-nudge button {
    flex: none;
    min-height: 34px;
    padding: 4px 10px;
    border-radius: var(--sc-radius-control);
    font-family: var(--sc-font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 11.5px;
  }
  .beat-nudge input[type="range"] {
    flex: 1;
    min-width: 0;
  }
  :host([data-theme="dark-technical"]) .beat-sync {
    background: rgba(10, 14, 19, 0.72);
    border-color: var(--sc-border);
  }
  :host([data-theme="dark-technical"]) .beat-tap,
  :host([data-theme="dark-technical"]) .beat-reset {
    font-family: var(--sc-font-mono);
    font-size: 11.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  /* Keep comfortable non-overlapping 44px touch targets on coarse pointers */
  @media (pointer: coarse) {
    .actions {
      gap: 8px;
    }
    .actions > button::after,
    .more-btn::after {
      content: "";
      position: absolute;
      inset: -4px;
    }
    nav {
      gap: clamp(10px, 2cqw, 16px);
    }
    nav button::after {
      content: "";
      position: absolute;
      inset: -3px;
    }
    .volume {
      gap: 10px;
    }
    .vol-step::after,
    .mute-btn::after {
      content: "";
      position: absolute;
      inset: -5px;
    }
  }
  @container (width < 580px) {
    .controls {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .volume {
      width: min(100%, 300px);
      justify-content: center;
    }
    .actions > button .btn-label {
      display: none;
    }
    .cover {
      width: min(100%, clamp(240px, 84cqw, 340px));
      border-radius: var(--sc-radius-cover);
    }
    .track-meta h2,
    h3 {
      font-size: 17px;
    }
    :host([data-theme="dark-technical"]) .track-meta h2 {
      font-size: 14px;
    }
    .primary.play {
      width: 42px;
      height: 42px;
      min-height: 42px;
    }
  }
  @container (width < 420px) {
    .actions > .secondary-action {
      display: none;
    }
    .more-wrap {
      display: block;
    }
    .actions {
      gap: 4px;
    }
    .actions > button,
    .more-btn {
      min-width: 32px;
      height: 32px;
      min-height: 32px;
      padding: 0 7px;
    }
    .actions > button svg,
    .more-btn svg {
      width: 16px;
      height: 16px;
    }
    .badge {
      padding: 0 8px;
      max-width: 34%;
    }
    .shelf {
      grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
    }
  }
  @media (height < 640px) {
    :host(:fullscreen) ha-card,
    ha-card.kiosk {
      padding: 6px 12px 10px;
    }
    :host(:fullscreen) ha-card .cover,
    ha-card.kiosk .cover {
      height: min(calc(100vw - 24px), max(120px, calc(100% - 52px)));
    }
  }
  @media (prefers-reduced-transparency: reduce) {
    ha-card,
    dialog,
    .idle,
    .badge,
    .actions > button,
    .more-btn {
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }
    ha-card,
    dialog {
      background: var(--sc-surface-solid);
    }
    dialog::backdrop {
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      background: var(--sc-backdrop-solid);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    ha-card,
    dialog,
    button {
      transition: none;
    }
  }
`;
