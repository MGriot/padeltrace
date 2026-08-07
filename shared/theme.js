// Presentation only -- not part of match/scoring state, so it stays out of engine.js.
export const THEMES = {
  dark: { bg: 0x000000, text: 0xffffff, dim: 0x8a8a8a, divider: 0x262626 },
  light: { bg: 0xf2f2f0, text: 0x141414, dim: 0x707070, divider: 0xd6d6d0 },
};

export const ACCENTS = {
  amber: 0xffc107,
  green: 0x43a047,
  blue: 0x2196f3,
  red: 0xef5350,
  purple: 0xab47bc,
};

// Picks black or white, whichever reads better on a given background color
// (standard perceptual-luminance threshold) -- used where text sits
// directly on a raw accent color rather than a dimmed tint.
export function contrastText(colorHex) {
  const r = (colorHex >> 16) & 0xff;
  const g = (colorHex >> 8) & 0xff;
  const b = colorHex & 0xff;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 140 ? 0x000000 : 0xffffff;
}

export function getPalette(settings = {}) {
  const theme = THEMES[settings.theme] || THEMES.dark;
  const accent = ACCENTS[settings.accentColor] || ACCENTS.amber;
  return { ...theme, accent };
}

// A team's chosen accent color is too bright to use as a full-screen
// background on its own (would wash out white text), so blend it toward
// black (dark theme) or white (light theme) instead of using it raw.
// `boost` brightens the mix further -- used to visibly highlight whichever
// half is currently serving, rather than relying only on the name-color
// change (which was reported as too subtle to count as a real "highlight").
export function tintBackground(colorHex, theme, boost = false) {
  const r = (colorHex >> 16) & 0xff;
  const g = (colorHex >> 8) & 0xff;
  const b = colorHex & 0xff;
  const darkMix = boost ? 0.36 : 0.22;
  const lightMix = boost ? 0.52 : 0.35;
  const mix = theme === 'light'
    ? (c) => Math.round(c * lightMix + 255 * (1 - lightMix))
    : (c) => Math.round(c * darkMix);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}
