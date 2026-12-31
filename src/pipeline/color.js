/** Colour and WCAG contrast helpers. */

export function hexToRgb(hex) {
  const raw = String(hex || "").trim().replace(/^#/, "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * k,
    g: ca.g + (cb.g - ca.g) * k,
    b: ca.b + (cb.b - ca.b) * k,
  });
}

export function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

export function minContrast(color, backgrounds) {
  return Math.min(...backgrounds.map((bg) => contrastRatio(color, bg)));
}

/** Adjust a foreground color toward black/white until it reaches `min` contrast on every background. */
export function adjustForContrast(color, backgrounds, min = 4.5) {
  const bgs = backgrounds.filter(Boolean);
  if (!hexToRgb(color) || !bgs.length) return color;
  if (minContrast(color, bgs) >= min - 1e-6) return color;
  // Medium backgrounds (a grey, an orange) read better with black well before they look light.
  const target = minContrast("#000000", bgs) >= minContrast("#ffffff", bgs) ? "#000000" : "#ffffff";
  let lo = 0;
  let hi = 1;
  let best = target;
  for (let i = 0; i < 28; i += 1) {
    const mid = (lo + hi) / 2;
    const candidate = mixHex(color, target, mid);
    if (minContrast(candidate, bgs) >= min - 1e-6) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export function bestTextOn(background, candidates = ["#0b1020", "#ffffff"]) {
  let best = candidates[0];
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, background);
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return { color: best, ratio: bestRatio };
}
