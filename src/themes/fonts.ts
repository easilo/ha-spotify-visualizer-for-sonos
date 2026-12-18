/// <reference types="vite/client" />
import michroma400 from "../assets/fonts/michroma-400-latin.woff2?inline";
import ibmPlexMono400 from "../assets/fonts/ibm-plex-mono-400-latin.woff2?inline";
import ibmPlexMono600 from "../assets/fonts/ibm-plex-mono-600-latin.woff2?inline";

const FONT_STYLE_ID = "spotify-sonos-card-fonts";

const FONT_FACE_CSS = `@font-face {
  font-family: "Michroma";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("${michroma400}") format("woff2");
}
@font-face {
  font-family: "IBM Plex Mono";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("${ibmPlexMono400}") format("woff2");
}
@font-face {
  font-family: "IBM Plex Mono";
  font-style: normal;
  font-weight: 600;
  font-display: swap;
  src: url("${ibmPlexMono600}") format("woff2");
}`;

export function ensureDarkTechnicalFonts(): void {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(FONT_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = FONT_STYLE_ID;
  style.textContent = FONT_FACE_CSS;
  document.head.appendChild(style);
}
