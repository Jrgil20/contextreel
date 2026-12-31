import { defineTheme } from "./schema.js";

/** Loud posters: condensed capitals, flat colour fields and hard cuts. */
export default defineTheme({
  id: "brutalist-signal",
  label: "Brutalist Signal",
  moods: { technical: 0.35, editorial: 0.2, hype: 1, minimal: 0 },
  palette: {
    bg: "#0b0a09", surface: "#2a2724", textPrimary: "#f6f0e6", textSecondary: "#cfc6b8",
    accent: "#ff5a1f", accentContrast: "#0b0a09", accentAlt: "#d7ff3e", positive: "#b9f227", negative: "#ff8a66",
  },
  typography: {
    displayFont: "anton", bodyFont: "inter", monoFont: "mono", emphasisFont: "anton", defaultTilt: -2, letterSpacing: 0,
    uppercase: true, layout: "poster", align: "left", maxScale: 0.6, emphasis: "signal",
  },
  shape: { radius: 0, borderWidth: 4, borderColor: "#f6f0e6", shadow: "none", frame: "window" },
  motion: { springConfig: { stiffness: 420, damping: 26 }, transitionStyle: "hard-cut", entrance: "slam", energy: 1, depth: true, celebrate: true },
  decor: { backdrop: "none", wave: "bars" },
  subtitleStyle: { default: "pill", allowed: ["pill", "karaoke"] },
  tones: { hook: "accent", cta: "accent", body: ["pop", "base", "invert"] },
});
