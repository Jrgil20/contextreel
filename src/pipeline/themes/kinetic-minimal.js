import { defineTheme } from "./schema.js";

/** Keynote slides: pure white or black, one heavy sentence and a lot of empty space. */
export default defineTheme({
  id: "kinetic-minimal",
  label: "Kinetic Minimal",
  moods: { technical: 0.2, editorial: 0.6, hype: 0.5, minimal: 1 },
  palette: {
    bg: "#ffffff", surface: "#f2f2f4", textPrimary: "#0a0a0a", textSecondary: "#5e5e66",
    accent: "#0a55f0", accentContrast: "#ffffff", accentAlt: "#d0216b", positive: "#0f6e37", negative: "#bd1c2b",
  },
  typography: {
    displayFont: "interTight", bodyFont: "interTightText", monoFont: "monoText", emphasisFont: "interTight", defaultTilt: 0, letterSpacing: -0.035,
    uppercase: false, layout: "block", align: "center", maxScale: 0.16, emphasis: "color",
  },
  shape: { radius: 40, borderWidth: 0, borderColor: "transparent", shadow: "none", frame: "plain" },
  motion: { springConfig: { stiffness: 210, damping: 20 }, transitionStyle: "morph", entrance: "fade-scale", energy: 0.1, depth: false, celebrate: false },
  decor: { backdrop: "none", wave: "dots" },
  subtitleStyle: { default: "clean-shadow", allowed: ["clean-shadow", "karaoke"] },
  tones: { hook: "base", cta: "invert", body: ["invert", "base"] },
});
