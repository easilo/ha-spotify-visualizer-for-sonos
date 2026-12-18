export type ThemeId = "album" | "dark-technical";

export interface ThemeEntry {
  id: ThemeId;
  label: string;
  description: string;
}

export const themes: readonly ThemeEntry[] = [
  {
    id: "album",
    label: "Album",
    description: "Colors extracted from cover art",
  },
  {
    id: "dark-technical",
    label: "Dark Technical",
    description: "Blueprint grid & chrome accents",
  },
];

export const DEFAULT_THEME: ThemeId = "album";

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && themes.some((t) => t.id === value);
}
