import { defineTheme } from "./schema.js";

/** Product UI at night: hairline borders, soft glows and calm springs. */
export default defineTheme({
  id: "linear-dark",
  label: "Linear Dark",
  moods: { technical: 1, editorial: 0.1, hype: 0.3, minimal: 0.55 },
  palette: {
    bg: "#09090b", surface: "#141418", textPrimary: "#f7f8f8", textSecondary: "#a5a8b4",
    accent: "#8b93ff", accentContrast: "#09090b", accentAlt: "#3fd8f2", positive: "#4cd98a", negative: "#ff7b81",
  },
  typography: {
    displayFont: "geist", bodyFont: "geistText", monoFont: "monoText", emphasisFont: "geist", defaultTilt: 0, letterSpacing: -0.03,
    uppercase: false, layout: "block", align: "center", maxScale: 0.135, emphasis: "color",
  },
  shape: { radius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", shadow: "0 30px 70px rgba(0,0,0,.55)", frame: "window" },
  motion: { springConfig: { stiffness: 170, damping: 26 }, transitionStyle: "fade-scale", entrance: "rise", energy: 0.15, depth: false, celebrate: false },
  decor: { backdrop: "glow", wave: "line" },
  subtitleStyle: { default: "clean-shadow", allowed: ["clean-shadow", "pill"] },
  tones: { hook: "base", cta: "base", body: ["base"] },
});
