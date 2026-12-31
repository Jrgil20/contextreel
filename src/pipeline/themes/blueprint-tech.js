import { defineTheme } from "./schema.js";

/** A cyanotype drawing: millimetre grid, thin outlines and annotated coordinates. */
export default defineTheme({
  id: "blueprint-tech",
  label: "Blueprint Tech",
  moods: { technical: 0.95, editorial: 0.15, hype: 0.1, minimal: 0.2 },
  palette: {
    bg: "#0c3a78", surface: "#0a3168", textPrimary: "#eef6ff", textSecondary: "#b9d5f5",
    accent: "#ffd95a", accentContrast: "#0a2a58", accentAlt: "#8be6ff", positive: "#8ff0b4", negative: "#ffb9a8",
  },
  typography: {
    displayFont: "saira", bodyFont: "saira", monoFont: "plexMono", emphasisFont: "saira", defaultTilt: 0, letterSpacing: 0,
    uppercase: false, layout: "block", align: "left", maxScale: 0.15, emphasis: "box",
  },
  shape: { radius: 0, borderWidth: 2, borderColor: "#eef6ff", shadow: "none", frame: "callout" },
  motion: { springConfig: { stiffness: 140, damping: 28 }, transitionStyle: "slide", entrance: "draw", energy: 0.15, depth: false, celebrate: false },
  decor: { backdrop: "blueprint", wave: "line" },
  subtitleStyle: { default: "documentary-bar", allowed: ["documentary-bar", "pill"] },
  tones: { hook: "base", cta: "base", body: ["base"] },
});
