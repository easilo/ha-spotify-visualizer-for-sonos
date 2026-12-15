import { svg } from "lit";
export const icon = (path: string) =>
  svg`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d=${path}/></svg>`;
