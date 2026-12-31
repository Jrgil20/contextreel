import { defineTheme } from "./schema.js";

/** A phosphor screen: monospace everywhere, square corners, text that is typed instead of moved. */
export default defineTheme({
  id: "terminal-noir",
  label: "Terminal Noir",
  moods: { technical: 0.85, editorial: 0, hype: 0.4, minimal: 0.1 },
  palette: {
    bg: "#06100b", surface: "#0c1a12", textPrimary: "#d8f7e2", textSecondary: "#83b797",
    accent: "#52f28d", accentContrast: "#06100b", accentAlt: "#ffb547", positive: "#52f28d", negative: "#ff8b70",
  },
  typography: {
    displayFont: "mono", bodyFont: "monoText", monoFont: "monoText", emphasisFont: "mono", defaultTilt: 0, letterSpacing: -0.04,
    uppercase: false, layout: "block", align: "left", maxScale: 0.115, emphasis: "plate",
  },
  shape: { radius: 0, borderWidth: 2, borderColor: "#2f6b47", shadow: "none", frame: "ascii" },
  motion: { springConfig: { stiffness: 900, damping: 60 }, transitionStyle: "hard-cut", entrance: "type", energy: 0.25, depth: false, celebrate: false },
  decor: { backdrop: "scanlines", wave: "blocks" },
  subtitleStyle: { default: "karaoke", allowed: ["karaoke", "documentary-bar"] },
  tones: { hook: "base", cta: "base", body: ["base"] },
});
