import { defineTheme } from "./schema.js";

/** A printed page: bone paper, black ink, one vermilion and a visible column grid. */
export default defineTheme({
  id: "swiss-editorial",
  label: "Swiss Editorial",
  moods: { technical: 0.15, editorial: 1, hype: 0.1, minimal: 0.5 },
  palette: {
    bg: "#f4f1ea", surface: "#e9e4d9", textPrimary: "#111111", textSecondary: "#55514a",
    accent: "#bf2a12", accentContrast: "#ffffff", accentAlt: "#002fa7", positive: "#1c6237", negative: "#a82410",
  },
  typography: {
    displayFont: "serif", bodyFont: "grotesk", monoFont: "monoText", emphasisFont: "serifItalic", defaultTilt: 0, letterSpacing: -0.015,
    uppercase: false, layout: "block", align: "left", maxScale: 0.2, emphasis: "italic",
  },
  shape: { radius: 0, borderWidth: 1.5, borderColor: "#111111", shadow: "none", frame: "plain" },
  motion: { springConfig: { stiffness: 120, damping: 24 }, transitionStyle: "wipe", entrance: "mask", energy: 0.1, depth: false, celebrate: false },
  decor: { backdrop: "columns", wave: "dots" },
  subtitleStyle: { default: "documentary-bar", allowed: ["documentary-bar", "clean-shadow"] },
  tones: { hook: "base", cta: "base", body: ["base", "accent", "base"] },
});
