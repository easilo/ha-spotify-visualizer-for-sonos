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
      var(--accent-tint, rgba(12, 12, 23, 0.8));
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
    display: block;
    padding: clamp(16px, 3cqw, 36px);
    overflow: hidden;
  }
  :host(:fullscreen) ha-card,
  ha-card.kiosk {
    display: flex;
    flex-direction: column;
    height: 100%;
    border-radius: 0;
    border: none;
    padding: clamp(16px, 3vw, 36px);
    overflow: auto;
  }
  :host(:fullscreen) ha-card .main,
  ha-card.kiosk .main {
    flex: 1;
    margin: clamp(10px, 2dvh, 26px) 0;
  }
  :host(:fullscreen) ha-card .visual,
  ha-card.kiosk .visual {
    grid-template-rows: auto minmax(min(25dvh, 220px), 1fr) auto;
  }
  @container (width >= 760px) {
    ha-card.kiosk .metadata {
      align-self: center;
    }
    ha-card.kiosk .cover {
      width: min(100%, max(180px, 100dvh - 420px));
    }
    ha-card.kiosk .idle {
      aspect-ratio: auto;
    }
  }
  @media (height < 700px) {
    ha-card.kiosk {
      padding: 12px 18px;
    }
    ha-card.kiosk .controls {
      margin: 6px 0;
    }
    ha-card.kiosk footer {
      margin-top: 6px;
      padding-top: 6px;
    }
    ha-card.kiosk .visual {
      grid-template-rows: auto minmax(90px, 1fr) auto;
    }
  }
  h2,
  h3,
  h4,
  p {
    margin: 0;
  }
  h2 {
    font-size: clamp(18px, 3cqw, 28px);
    letter-spacing: -0.04em;
    margin-right: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  h3 {
    font-size: clamp(19px, 3.1cqw, 36px);
    line-height: 1.22;
    letter-spacing: -0.035em;
    margin-bottom: 5px;
  }
  h4 {
    margin: 20px 0 8px;
  }
  p,
  small,
  .progress,
  footer {
    color: #b9b7c9;
  }
  small,
  .edge,
  .badge {
    font-size: 10px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    font-weight: 700;
  }
  header,
  button,
  .row,
  .filters,
  nav,
  .volume,
  .room-volume,
  footer,
  .progress,
  .room {
    display: flex;
    align-items: center;
    gap: 10px;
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
  header > button {
    flex: none;
    min-width: 42px;
  }
  .badge {
    padding: 8px 14px;
    font-size: 12px;
    letter-spacing: 0.04em;
    text-transform: none;
    max-width: 28%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    border-color: var(--accent-border, #ffffff21);
  }
  button {
    cursor: pointer;
    justify-content: center;
    min-height: 42px;
    transition: background 0.16s, border-color 0.25s;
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
  :focus-visible {
    outline: 2px solid var(--accent-secondary);
    outline-offset: 2px;
  }
  svg {
    width: 20px;
    height: 20px;
    flex: none;
  }
  .main {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 4%;
    margin: 26px 0;
  }
  .cover,
  .idle,
  .visual {
    overflow: hidden;
    border-radius: 18px;
    background: #0d0d16;
  }
  .cover,
  .idle {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    isolation: isolate;
  }
  .cover {
    box-shadow: 0 12px 32px -6px var(--accent-glow);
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
    padding: 16px;
    min-width: 0;
    width: 100%;
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
    gap: 12px;
  }
  .shelf {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: 10px;
    width: 100%;
    margin-top: 12px;
  }
  .idle .shelf {
    margin-top: 4px;
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: clamp(92px, 35%, 140px);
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
    gap: 8px;
    padding: 8px;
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
  .idle .shelf > button > img {
    max-height: 13dvh;
  }
  .shelf > button > span {
    font-size: 12px;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
  }
  .metadata > div:last-child {
    margin-top: 16px;
  }
  .metadata div,
  .summary,
  .output div {
    min-width: 0;
  }
  .metadata h3,
  .metadata p,
  .summary p,
  .summary strong,
  .output div {
    display: block;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }
  .visual {
    display: grid;
    grid-template-rows: auto minmax(150px, 1fr) auto;
    border: 1px solid var(--accent-border, #ffffff21);
    background:
      linear-gradient(155deg, #ffffff0b, #ffffff02),
      radial-gradient(ellipse at top right, var(--accent-glow-secondary, transparent), transparent 65%),
      #08081399;
    box-shadow: inset 0 1px 0 #ffffff0e;
  }
  .screen {
    position: relative;
    margin: 8px 18px;
    mix-blend-mode: screen;
    contain: layout paint;
  }
  .screen sonos-visualizer-canvas {
    position: absolute;
    inset: 0;
  }
  .edge,
  .output {
    border: none;
    border-radius: 0;
    background: none;
    justify-content: start;
    padding: 16px 20px;
    text-align: left;
  }
  .edge span {
    margin-left: auto;
    color: var(--accent-secondary);
  }
  .edge svg,
  .output svg {
    color: var(--accent-primary);
  }
  .output {
    border-top: 1px solid #ffffff10;
    gap: 14px;
  }
  .output small {
    display: block;
    margin-top: 3px;
  }
  .progress {
    font:
      12px ui-monospace,
      monospace;
    gap: 14px;
  }
  input[type="range"] {
    accent-color: var(--accent-primary);
    cursor: pointer;
    min-width: 0;
    width: 100%;
    height: 36px;
    margin: 0;
  }
  .controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    margin: 14px 0;
  }
  nav {
    grid-column: 2;
    justify-self: center;
    gap: clamp(2px, 1.6cqw, 20px);
  }
  nav button {
    background: none;
    border: none;
  }
  nav svg {
    width: 25px;
    height: 25px;
  }
  .primary,
  .primary:hover:enabled {
    background: var(--accent-primary);
    box-shadow: 0 4px 24px var(--accent-glow);
    padding: 12px 18px;
    color: #090810;
    font-weight: 750;
  }
  .primary.play {
    width: 60px;
    height: 60px;
  }
  .play svg {
    width: 32px;
    height: 32px;
  }
  .volume {
    grid-column: 3;
    justify-self: end;
    width: min(100%, 300px);
    gap: 6px;
  }
  .vol-step {
    min-height: 44px;
    width: 44px;
    height: 44px;
    padding: 0;
    flex: none;
  }
  .vol-step svg {
    width: 18px;
    height: 18px;
  }
  .mute-btn {
    min-height: 44px;
    width: 44px;
    height: 44px;
    padding: 0;
    flex: none;
    background: none;
    border-color: transparent;
    color: #b9b7c9;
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
  footer {
    border-top: 1px solid #ffffff12;
    justify-content: space-between;
    font-size: 12px;
    padding-top: 16px;
    margin-top: 22px;
  }
  footer span {
    color: var(--accent-secondary);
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
    margin-top: 10px;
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
    backdrop-filter: blur(8px);
  }
  article {
    padding: 22px;
  }
  article header {
    margin-bottom: 18px;
    touch-action: none;
  }
  input[type="search"] {
    width: 100%;
    background: #101016;
    color: white;
    border: 1px solid #ffffff30;
    border-radius: 12px;
    font: inherit;
    padding: 13px;
  }
  .filters {
    margin: 14px 0;
    flex-wrap: wrap;
    gap: 6px;
  }
  .filters button {
    text-transform: capitalize;
    font-size: 13px;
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
    width: 44px;
    height: 44px;
    border-radius: 8px;
  }
  .summary {
    flex: 1;
  }
  .summary p {
    font-size: 13px;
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
    min-height: 44px;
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
    min-height: 44px;
    padding: 8px 14px;
    font-size: 13px;
  }
  .sleep-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .sleep-grid button {
    min-height: 48px;
    border-radius: 14px;
    font-size: 14px;
    padding: 12px 14px;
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
  @container (width < 760px) {
    .main {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      margin: 18px 0;
    }
    .metadata {
      display: grid;
      grid-template-columns: min(26%, 120px) minmax(0, 1fr);
      align-items: center;
      gap: 16px;
    }
    .metadata > div:last-child {
      margin: 0;
    }
    .idle {
      width: 100%;
      min-height: 148px;
      height: auto;
      aspect-ratio: auto;
    }
    .visual {
      grid-template-rows: auto 180px auto;
    }
    .controls {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .volume {
      width: min(100%, 340px);
    }
    .edge,
    .output {
      padding: 12px 15px;
    }
    header {
      gap: 6px;
    }
    .badge {
      max-width: 24%;
      padding: 6px 10px;
      font-size: 11px;
    }
    footer small {
      display: none;
    }
    .play.primary {
      width: 52px;
      height: 52px;
    }
  }
  @container (width < 560px) {
    header {
      flex-wrap: wrap;
      gap: 6px;
    }
    .badge {
      max-width: 40%;
    }
  }
  @container (width < 400px) {
    header {
      flex-wrap: wrap;
    }
    .badge {
      font-size: 10px;
      padding: 6px 8px;
      max-width: 42%;
    }
    .shelf {
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    }
    nav button {
      padding: 6px;
    }
    .edge {
      letter-spacing: 0.07em;
    }
  }
  @media (prefers-reduced-transparency: reduce) {
    ha-card,
    dialog {
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      background: #12121d;
    }
    dialog::backdrop {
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
