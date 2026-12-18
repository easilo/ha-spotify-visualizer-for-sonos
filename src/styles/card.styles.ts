import { css } from "lit";
export const styles = css`
  :host {
    display: block;
    container-type: inline-size;
    color-scheme: dark;
  }
  :host([kiosk]) {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: #0d0d16;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
  }
  * {
    box-sizing: border-box;
  }
  ha-card,
  dialog {
    color: #fbfafe;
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
  .dock,
  ha-card > .feedback,
  ha-card > .amber {
    position: relative;
    z-index: 2;
  }
  h2,
  h3,
  h4,
  p {
    margin: 0;
  }
  h2 {
    font-size: clamp(18px, 3cqw, 24px);
    letter-spacing: -0.03em;
    margin-right: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  h3 {
    font-size: 17px;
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
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #9c9aad;
    margin: 14px 0 6px;
  }
  p,
  small,
  .progress {
    color: #b9b7c9;
  }
  small,
  .badge {
    font-size: 10px;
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
    font-size: 11px;
    letter-spacing: 0.02em;
    max-width: 34%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    border-color: var(--accent-border, #ffffff21);
    -webkit-backdrop-filter: blur(12px);
    backdrop-filter: blur(12px);
    color: #dad8e8;
    flex: none;
  }
  .badge .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #4ade80;
    box-shadow: 0 0 6px rgba(74, 222, 128, 0.7);
    flex: none;
  }
  .badge.amber .dot {
    background: #ffc66a;
    box-shadow: 0 0 6px rgba(255, 198, 106, 0.7);
  }
  .actions > button {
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
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.18);
    -webkit-backdrop-filter: blur(12px);
    backdrop-filter: blur(12px);
  }
  .actions > button svg {
    width: 18px;
    height: 18px;
  }
  .btn-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 120px;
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
    color: #090810;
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
    font-size: 12.5px;
    color: rgba(255, 255, 255, 0.86);
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
  }
  .metadata div,
  .summary {
    min-width: 0;
  }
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
      11px ui-monospace,
      monospace;
    color: rgba(255, 255, 255, 0.78);
    gap: 10px;
  }
  input[type="range"] {
    accent-color: var(--accent-primary);
    cursor: pointer;
    min-width: 0;
    width: 100%;
    height: 18px;
    margin: 0;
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
    gap: clamp(2px, 1cqw, 10px);
  }
  nav button {
    position: relative;
    background: none;
    border: none;
    width: 28px;
    height: 28px;
    min-height: 28px;
    padding: 0;
  }
  nav svg {
    width: 17px;
    height: 17px;
  }
  .primary,
  .primary:hover:enabled {
    background: var(--accent-primary);
    box-shadow: 0 3px 18px var(--accent-glow);
    padding: 10px 16px;
    color: #090810;
    font-weight: 750;
  }
  .primary.play {
    width: 36px;
    height: 36px;
    min-height: 36px;
    padding: 0;
    margin: 0 2px;
  }
  .play svg {
    width: 20px;
    height: 20px;
  }
  .volume {
    grid-column: 3;
    justify-self: end;
    width: min(100%, 210px);
    gap: 4px;
  }
  .vol-step {
    position: relative;
    min-height: 24px;
    width: 24px;
    height: 24px;
    padding: 0;
    flex: none;
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.14);
  }
  .vol-step svg {
    width: 14px;
    height: 14px;
  }
  .mute-btn {
    position: relative;
    min-height: 24px;
    width: 24px;
    height: 24px;
    padding: 0;
    flex: none;
    background: none;
    border-color: transparent;
    color: #b9b7c9;
  }
  .mute-btn svg {
    width: 15px;
    height: 15px;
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
  .feedback {
    display: grid;
    gap: 4px;
  }
  .feedback:empty,
  [role="alert"]:empty,
  [role="status"]:empty {
    display: none;
    margin: 0;
  }
  .amber,
  [role="alert"] {
    color: #ffc66a;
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
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    background: #06050bbf;
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
  }
  article {
    padding: 20px;
  }
  article header {
    margin-bottom: 16px;
    touch-action: none;
  }
  input[type="search"] {
    width: 100%;
    background: #101016;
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
    background: #101016;
    border: 1px solid #ffffff30;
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
  /* Keep comfortable invisible 44px touch targets on coarse pointers */
  @media (pointer: coarse) {
    .actions > button::after,
    nav button::after,
    .vol-step::after,
    .mute-btn::after {
      content: "";
      position: absolute;
      inset: -8px;
    }
  }
  @container (width < 580px) {
    .controls {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .volume {
      width: min(100%, 280px);
      justify-content: center;
    }
    .actions > button .btn-label {
      display: none;
    }
    .cover {
      width: min(100%, clamp(240px, 84cqw, 340px));
      border-radius: 18px;
    }
    h3 {
      font-size: 15px;
    }
    .primary.play {
      width: 34px;
      height: 34px;
      min-height: 34px;
    }
  }
  @container (width < 400px) {
    .actions {
      gap: 4px;
    }
    .actions > button {
      min-width: 30px;
      height: 30px;
      min-height: 30px;
      padding: 0 6px;
    }
    .actions > button svg {
      width: 16px;
      height: 16px;
    }
    .badge {
      padding: 0 8px;
      max-width: 30%;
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
    .actions > button {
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
