import { css } from "lit";
export const styles = css`
  :host {
    display: block;
    container-type: inline-size;
    color-scheme: dark;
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
      radial-gradient(ellipse at top left, var(--accent-glow), transparent 58%),
      rgba(12, 12, 23, 0.71);
    -webkit-backdrop-filter: blur(28px) saturate(150%);
    backdrop-filter: blur(28px) saturate(150%);
    box-shadow:
      inset 0 1px 0 #ffffff26,
      inset 0 -1px 0 #ffffff08,
      0 18px 56px #0003;
    font: 500 15px/1.45 var(--primary-font-family, system-ui);
    border: 1px solid #ffffff2b;
    border-radius: 24px;
  }
  ha-card {
    display: block;
    padding: clamp(16px, 3cqw, 36px);
    overflow: hidden;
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
  label,
  .controls,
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
  .badge {
    padding: 8px 15px;
    font-size: 12px;
    letter-spacing: 0.04em;
    text-transform: none;
    max-width: 32%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    cursor: pointer;
    justify-content: center;
    min-height: 42px;
    transition: background 0.16s;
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
  .cover svg {
    width: 28%;
    height: 28%;
    color: var(--accent-primary);
  }
  .idle img,
  .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: -1;
  }
  .idle img {
    opacity: 0.4;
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
    border: 1px solid #ffffff21;
    background: linear-gradient(155deg, #ffffff0b, #ffffff02), #08081388;
    box-shadow: inset 0 1px 0 #ffffff0e;
  }
  .screen {
    position: relative;
    margin: 8px 18px;
    mix-blend-mode: screen;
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
    height: 22px;
    margin: 0;
  }
  .controls {
    position: relative;
    justify-content: center;
    margin: 14px 0;
  }
  nav {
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
  label {
    position: absolute;
    right: 0;
    width: 21%;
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
  .room button:first-child {
    margin-right: auto;
  }
  .previews {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 20px;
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
      height: 148px;
      aspect-ratio: auto;
    }
    .visual {
      grid-template-rows: auto 180px auto;
    }
    .controls {
      flex-direction: column;
      gap: 16px;
    }
    label {
      position: static;
      width: min(90%, 340px);
    }
    .edge,
    .output {
      padding: 12px 15px;
    }
    header {
      gap: 5px;
    }
    footer small {
      display: none;
    }
    .play.primary {
      width: 52px;
      height: 52px;
    }
  }
  @container (width < 400px) {
    header {
      flex-wrap: wrap;
    }
    .badge {
      font-size: 10px;
      padding: 7px;
      max-width: 30%;
    }
    nav button {
      padding: 6px;
    }
    .edge {
      letter-spacing: 0.07em;
    }
  }
`;
