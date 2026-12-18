import { css } from "lit";
export const styles = css`
  :host {
    display: block;
    container-type: inline-size;
    color-scheme: dark;
    --sc-surface: #0d0d16;
    --sc-surface-input: #101016;
    --sc-surface-chip: rgba(16, 16, 28, 0.72);
    --sc-surface-menu: rgba(16, 16, 28, 0.96);
    --sc-text: #fbfafe;
    --sc-text-muted: #b9b7c9;
    --sc-text-dim: #9c9aad;
    --sc-border: rgba(255, 255, 255, 0.18);
    --sc-ok: #4ade80;
    --sc-amber: #ffc66a;
    --sc-info: #7dd3fc;
    --sc-danger: #f87171;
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
    background:
      linear-gradient(
        135deg,
        #ffffff16,
        transparent 35%,
        #ffffff04 78%,
        #ffffff0d
      ),
      radial-gradient(ellipse at top left, var(--accent-glow), transparent 64%),
      radial-gradient(
        ellipse at bottom right,
        var(--accent-glow-secondary, transparent),
        transparent 68%
      ),
      var(--accent-tint, rgba(12, 12, 23, 0.88));
    -webkit-backdrop-filter: blur(28px) saturate(150%);
    backdrop-filter: blur(28px) saturate(150%);
    box-shadow:
      inset 0 1px 0 #ffffff26,
      inset 0 -1px 0 #ffffff08,
      0 18px 56px #0004,
      0 0 40px -12px var(--accent-glow);
    font: 500 15px/1.45 var(--primary-font-family, system-ui);
    border: 1px solid var(--accent-border, #ffffff2b);
    border-radius: 24px;
    transition:
      border-color 0.35s ease,
      box-shadow 0.35s ease;
  }
  ha-card {
    --ha-card-background: transparent;
    --ha-card-border-color: var(--accent-border, #ffffff2b);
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
  .track-meta h2,
  h3 {
    font-size: clamp(17px, 3cqw, 22px);
    font-weight: 700;
    line-height: 1.22;
    letter-spacing: -0.02em;
    color: #ffffff;
    text-shadow: 0 1px 8px rgba(0, 0, 0, 0.8);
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
    border-radius: 99px;
    padding: 10px;
    font: inherit;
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
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    background: var(--sc-surface-chip);
    border-color: var(--accent-border, #ffffff21);
    color: #dad8e8;
    flex: none;
  }
  .badge .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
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
  .sleep-label {
    white-space: nowrap;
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
    border-radius: 50%;
    background: var(--accent-primary);
  }
  .more-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 10;
    min-width: 190px;
    padding: 6px;
    border-radius: 14px;
    background: rgba(16, 16, 28, 0.96);
    border: 1px solid var(--accent-border, #ffffff2b);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .more-menu button {
    width: 100%;
    justify-content: flex-start;
    border-radius: 10px;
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
    border-radius: 99px;
    background: var(--accent-primary);
    color: var(--accent-on-primary, #090810);
    font-size: 10px;
    font-weight: 800;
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
  button:disabled {
    opacity: 0.38;
    cursor: default;
  }
  button[aria-pressed="true"] {
    color: var(--accent-secondary);
    border-color: var(--accent-primary);
    opacity: 1;
  }
  .actions > button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--accent-primary) 16%, transparent);
  }
  :focus-visible {
    outline: 2px solid var(--accent-secondary);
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
    border-radius: 20px;
    background: #0d0d16;
    isolation: isolate;
  }
  .cover {
    z-index: 0;
    width: min(100%, clamp(240px, 52cqw, 390px));
    aspect-ratio: 1;
    border: 1px solid rgba(255, 255, 255, 0.22);
    box-shadow:
      0 10px 28px rgba(0, 0, 0, 0.42),
      0 0 40px -10px var(--accent-glow);
    flex: none;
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
    color: var(--accent-primary);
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
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(13, 13, 22, 0.72);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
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
    border-radius: 14px;
    text-align: left;
    min-width: 0;
    min-height: 44px;
  }
  .shelf > button > img {
    position: static;
    width: 100%;
    aspect-ratio: 1;
    height: auto;
    border-radius: 10px;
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
    color: rgba(255, 255, 255, 0.86);
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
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
    font:
      11.5px ui-monospace,
      monospace;
    color: rgba(255, 255, 255, 0.78);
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
      var(--accent-primary) var(--pct, 0%),
      rgba(255, 255, 255, 0.2) var(--pct, 0%)
    );
    transition: height 0.15s ease;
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
    background: #fbfafe;
    border: 2px solid var(--accent-primary);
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
    background: var(--accent-primary);
    transition: height 0.15s ease;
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
    background: #fbfafe;
    border: 2px solid var(--accent-primary);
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
  nav button:active:enabled {
    transform: scale(0.92);
  }
  nav svg {
    width: 20px;
    height: 20px;
  }
  .primary {
    background: var(--accent-primary);
    box-shadow: 0 3px 18px var(--accent-glow);
    padding: 10px 16px;
    color: var(--accent-on-primary, #090810);
    font-weight: 750;
    transition:
      transform 0.12s ease,
      filter 0.15s ease,
      box-shadow 0.2s ease,
      background 0.16s,
      border-color 0.25s;
  }
  .primary:hover:enabled {
    background: var(--accent-primary);
    filter: brightness(1.1);
    box-shadow: 0 4px 22px var(--accent-glow);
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
    border-color: rgba(255, 255, 255, 0.14);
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
    color: #b9b7c9;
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
    color: var(--accent-secondary);
    border-color: var(--accent-primary);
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
    border-radius: 99px;
    background: rgba(12, 12, 23, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.16);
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
    background: #06050bbf;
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
    border-bottom: 1px solid #ffffff12;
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
    color: white;
    border: 1px solid #ffffff30;
    border-radius: 12px;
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
  .row,
  .room {
    border-radius: 0;
    padding: 10px 0;
    border: none;
    background: none;
    border-bottom: 1px solid #ffffff14;
    text-align: left;
    width: 100%;
  }
  .row img {
    width: 42px;
    height: 42px;
    border-radius: 8px;
    object-fit: cover;
    flex: none;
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
    border-radius: 10px;
    background: transparent;
    text-align: left;
  }
  .row .row-play:hover:enabled {
    background: rgba(255, 255, 255, 0.08);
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
    font-variant-numeric: tabular-nums;
    color: var(--sc-text-dim);
  }
  .vol-pct {
    min-width: 34px;
    text-align: right;
    font-size: 12px;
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
    border-radius: 14px;
    background: #ffffff0e;
    border: 1px solid var(--accent-border, #ffffff24);
  }
  .confirm p {
    flex: 1 1 180px;
    font-size: 13px;
    color: #fbfafe;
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
    border-radius: 12px;
    background: color-mix(in srgb, var(--accent-primary) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent-primary) 35%, transparent);
    font-size: 13px;
  }
  .sleep-active strong {
    color: var(--accent-secondary);
    font-family: ui-monospace, monospace;
  }
  .sleep-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .sleep-grid button {
    min-height: 46px;
    border-radius: 14px;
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
    border-radius: 12px;
    background: var(--sc-surface-input);
    border: 1px solid #ffffff30;
  }
  .custom-sleep-field:focus-within {
    outline: 2px solid var(--accent-secondary);
    outline-offset: 2px;
    border-color: var(--accent-primary);
  }
  .custom-sleep-field input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    color: #fff;
    font: inherit;
    padding: 10px 0;
    outline: none;
  }
  .custom-sleep-field span {
    font-size: 12px;
    color: #9c9aad;
  }
  .custom-sleep button[type="submit"] {
    min-height: 42px;
    border-radius: 12px;
    padding: 0 18px;
  }
  .cancel-sleep {
    width: 100%;
    min-height: 40px;
    border-radius: 12px;
    background: transparent;
    color: #f87171;
    font-size: 13px;
  }
  .previews {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .previews button {
    border-radius: 14px;
    display: block;
    min-width: 0;
    font-size: 13px;
  }
  .previews sonos-visualizer-canvas {
    height: 85px;
    margin-bottom: 8px;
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
      border-radius: 18px;
    }
    .track-meta h2,
    h3 {
      font-size: 17px;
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
      background: #12121d;
    }
    dialog::backdrop {
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      background: #06050be6;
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
