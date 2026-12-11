import {
  argbFromHex,
  hexFromArgb,
  themeFromSourceColor,
} from "@material/material-color-utilities";

import { THEMES } from "./theme-list";

function vars(theme: ReturnType<typeof themeFromSourceColor>, dark: boolean) {
  const { primary, secondary, tertiary, neutral, neutralVariant, error } =
    theme.palettes;
  const h = (p: { tone(t: number): number }, t: number) => hexFromArgb(p.tone(t));
  const L = !dark;
  const out: Record<string, string> = {
    primary: h(primary, L ? 40 : 80),
    "on-primary": h(primary, L ? 100 : 20),
    "primary-container": h(primary, L ? 90 : 30),
    "on-primary-container": h(primary, L ? 10 : 90),
    "primary-fixed": h(primary, 90),
    "primary-fixed-dim": h(primary, 80),
    secondary: h(secondary, L ? 40 : 80),
    "on-secondary": h(secondary, L ? 100 : 20),
    "secondary-container": h(secondary, L ? 90 : 30),
    "on-secondary-container": h(secondary, L ? 10 : 90),
    tertiary: h(tertiary, L ? 40 : 80),
    "on-tertiary": h(tertiary, L ? 100 : 20),
    "tertiary-container": h(tertiary, L ? 90 : 30),
    "on-tertiary-container": h(tertiary, L ? 10 : 90),
    error: h(error, L ? 40 : 80),
    "on-error": h(error, L ? 100 : 20),
    "error-container": h(error, L ? 90 : 30),
    "on-error-container": h(error, L ? 10 : 90),
    surface: h(neutral, L ? 98 : 6),
    "surface-dim": h(neutral, L ? 87 : 6),
    "surface-bright": h(neutral, L ? 98 : 24),
    "surface-container-lowest": h(neutral, L ? 100 : 4),
    "surface-container-low": h(neutral, L ? 96 : 10),
    "surface-container": h(neutral, L ? 94 : 12),
    "surface-container-high": h(neutral, L ? 92 : 17),
    "surface-container-highest": h(neutral, L ? 90 : 22),
    "on-surface": h(neutral, L ? 10 : 90),
    "on-surface-variant": h(neutralVariant, L ? 30 : 80),
    "surface-variant": h(neutralVariant, L ? 90 : 30),
    outline: h(neutralVariant, L ? 50 : 60),
    "outline-variant": h(neutralVariant, L ? 80 : 30),
    "inverse-surface": h(neutral, L ? 20 : 90),
    "inverse-on-surface": h(neutral, L ? 95 : 20),
    "inverse-primary": h(primary, L ? 80 : 40),
  };
  return Object.entries(out)
    .map(([k, v]) => `--md-${k}:${v};`)
    .join("");
}

export function buildThemeCss(): string {
  let css = "";
  for (const t of THEMES) {
    const theme = themeFromSourceColor(argbFromHex(t.seed));
    css += `:root[data-theme="${t.id}"]{color-scheme:light;${vars(theme, false)}}`;
    css += `:root[data-theme="${t.id}"][data-mode="dark"]{color-scheme:dark;${vars(theme, true)}}`;
  }
  return css;
}

