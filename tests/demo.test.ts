// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { scorePalette } from "../src/state/color-extractor";
import type { SpotifySonosCard } from "../src/card";
import page from "../index.html?raw";

it("starts the demo, opens the preset picker and switches simulated sources", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const doc = new DOMParser().parseFromString(page, "text/html");
  document.body.append(...doc.querySelectorAll("header,spotify-sonos-card"));
  await import("../demo");
  const card = document.querySelector<SpotifySonosCard>("spotify-sonos-card")!;
  await card.updateComplete;
  const root = card.shadowRoot!;
  expect(root.textContent).toContain("Neon Tides");
  const select = document.querySelector<HTMLSelectElement>("#artwork")!;
  expect(select.options).toHaveLength(8);
  const first = root.querySelector("img")!.src;
  select.value = "1";
  select.dispatchEvent(new Event("change"));
  await card.updateComplete;
  expect(root.textContent).toContain("Lunar Arcade");
  expect(root.querySelector("img")!.src).not.toBe(first);
  expect(decodeURIComponent(root.querySelector("img")!.src)).toContain(
    "hsl(183,",
  );
  const ctx = createCanvas(24, 24).getContext("2d");
  const colors = new Set<string>();
  for (const option of Array.from(select.options)) {
    select.value = option.value;
    select.dispatchEvent(new Event("change"));
    await card.updateComplete;
    const svg = decodeURIComponent(
      root.querySelector("img")!.src.split(",")[1],
    );
    ctx.drawImage(await loadImage(Buffer.from(svg)), 0, 0, 24, 24);
    colors.add(scorePalette(ctx.getImageData(0, 0, 24, 24).data).primary);
  }
  expect(colors.size).toBe(8);
  const themeSelect = document.querySelector<HTMLSelectElement>("#theme")!;
  expect(themeSelect.value).toBe("dark-technical");
  expect(card.dataset.theme).toBe("dark-technical");
  root.querySelector<HTMLButtonElement>('[aria-label="Appearance"]')!.click();
  await card.updateComplete;
  expect(root.querySelectorAll(".theme-option")).toHaveLength(2);
  expect(root.querySelectorAll(".previews button")).toHaveLength(6);
  root.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click();
  const controls = document.querySelectorAll("button");
  controls[1].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Sonos · TV");
  controls[2].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Search Spotify");
  controls[3].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Local Queue");
  card.remove();
  vi.restoreAllMocks();
});
