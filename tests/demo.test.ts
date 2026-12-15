// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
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
  root.querySelector<HTMLButtonElement>(".edge")!.click();
  await card.updateComplete;
  expect(root.querySelectorAll(".previews button")).toHaveLength(6);
  root.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click();
  const controls = document.querySelectorAll("button");
  controls[1].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Sonos · TV");
  controls[2].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Ready to play");
  controls[3].click();
  await card.updateComplete;
  expect(root.textContent).toContain("Sonos Local Queue");
  card.remove();
  vi.restoreAllMocks();
});
