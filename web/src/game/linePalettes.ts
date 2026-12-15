/** One colour of the game in three tones. */
export type Palette = { light: string; main: string; dark: string };

// Colours of the 12 leaf and 12 fruit alleles, keyed by allele id (light, main, dark). main = the locked colour of the requirements, 2.2.
export const LEAF_ART: Record<string, Palette> = {
  forest: { light: "#5b8c3a", main: "#2f6b2a", dark: "#1c2e0a" },
  leaf: { light: "#86c96a", main: "#4b9a34", dark: "#234d18" },
  lime: { light: "#d9f99d", main: "#8cc63f", dark: "#3f6212" },
  olive: { light: "#e7e5a4", main: "#7d8a2e", dark: "#3f4312" },
  teal: { light: "#99f6e4", main: "#2a9d8f", dark: "#134e4a" },
  golden: { light: "#fde68a", main: "#d8b030", dark: "#713f12" },
  autumn: { light: "#fed7aa", main: "#d9762b", dark: "#7c2d12" },
  sky: { light: "#bae6fd", main: "#5aa9e6", dark: "#075985" },
  silver: { light: "#f1f5f9", main: "#b8c4cc", dark: "#64748b" },
  crimson: { light: "#fecaca", main: "#b3263a", dark: "#7f1d1d" },
  purple: { light: "#e9d5ff", main: "#7b4bc4", dark: "#581c87" },
  midnight: { light: "#c7d2fe", main: "#2b2f6b", dark: "#1e1b4b" },
};
export const FRUIT_ART: Record<string, Palette> = {
  red: { light: "#fda4af", main: "#d6392f", dark: "#881337" },
  orange: { light: "#fed7aa", main: "#f08a1c", dark: "#9a3412" },
  yellow: { light: "#fef08a", main: "#f2d13a", dark: "#a16207" },
  lime: { light: "#d9f99d", main: "#a8d92a", dark: "#3f6212" },
  pink: { light: "#fbcfe8", main: "#f27fa5", dark: "#9d174d" },
  coral: { light: "#ffd0c2", main: "#ff7f60", dark: "#9f1239" },
  teal: { light: "#99f6e4", main: "#20b2aa", dark: "#134e4a" },
  blue: { light: "#bfdbfe", main: "#3b5bdb", dark: "#1e3a8a" },
  purple: { light: "#e9d5ff", main: "#7a3fb5", dark: "#581c87" },
  black: { light: "#a3a3a3", main: "#2a2230", dark: "#000000" },
  white_pearl: { light: "#ffffff", main: "#f2eee6", dark: "#94a3b8" },
  gold: { light: "#fef08a", main: "#e8b923", dark: "#b45309" },
};
