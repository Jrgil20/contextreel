import { contrastRatio, hexToRgb, isDanglingWord, IMPACTO_VOICE_LEAD as VOICE_LEAD, mixHex, round2 } from "../quality.js";
import { defaultEffect } from "./effects.js";
import { ACCENT_GAP, ACCENTED, fitLine, fitPoster, impactoBoxes, textEms, upper } from "./layout.js";
import { alignWords, plain, syncToVoice } from "./voice-sync.js";

const INK = "#0b0a09";

function distance(a, b) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
}

/** Four flat themes derived from the brand palette; text always sits on a contrasting colour. */
export function buildThemes(palette) {
  const ink = (bg) => (contrastRatio(INK, bg) >= contrastRatio("#ffffff", bg) ? INK : "#ffffff");
  const pop = ["#d7ff3e", "#7df9ff", "#ffd23e"].find((color) => distance(color, palette.accent) > 150 && distance(color, palette.ground) > 150) || "#ffffff";
  const light = palette.dark ? "#f6f0e6" : "#17130f";
  const accentInk = ink(palette.accent);
  const themes = {
    noche: { bg: palette.ground, fg: palette.text, hot: palette.accent, hotInk: accentInk, soft: mixHex(palette.ground, palette.text, 0.14) },
    acento: { bg: palette.accent, fg: accentInk, hot: accentInk, hotInk: palette.accent, soft: mixHex(palette.accent, accentInk, 0.14) },
    pop: { bg: pop, fg: ink(pop), hot: ink(pop), hotInk: pop, soft: mixHex(pop, ink(pop), 0.14) },
    claro: { bg: light, fg: ink(light), hot: ink(light), hotInk: light, soft: mixHex(light, ink(light), 0.14) },
  };
  for (const theme of Object.values(themes)) {
    // Second highlight and caption plate, chosen so both stand out on this background.
    theme.pop = contrastRatio(pop, theme.bg) >= 3 ? pop : theme.hot;
    theme.plate = contrastRatio("#f6f0e6", theme.bg) >= contrastRatio(INK, theme.bg) ? "#f6f0e6" : INK;
    theme.plateInk = theme.plate === INK ? "#f6f0e6" : INK;
  }
  return { ...themes, pop_: pop, accent: palette.accent };
}

const THEME_FOR = { vacio: "noche", muro: "noche", pila: "noche", onda: "noche", terminal: "pop", tunel: "noche", metrics: "noche", bars: "noche", buscar: "acento" };

function themeName(type, index, previous) {
  if (index === 0) return "acento";
  if (THEME_FOR[type]) return THEME_FOR[type];
  return ["pop", "claro", "acento"].filter((name) => name !== previous)[index % 2];
}

function captionChunks(words, format, preset) {
  const { w: width, h: height } = impactoBoxes(format, preset, true).caption;
  const chunks = [];
  let current = [];
  const size = (list) => fitLine(list.map((w) => w.t).join(" "), width - height * 0.5, height * 0.6, "inter");
  const push = () => {
    if (!current.length) return;
    // Never end a caption on "de", "y"…: that word opens the next one.
    const carry = [];
    while (current.length > 1 && isDanglingWord(current.at(-1).t)) carry.unshift(current.pop());
    chunks.push(current);
    current = carry;
  };
  for (const word of words) {
    if (current.length && (current.length >= 4 || size([...current, word]) < height * 0.42)) push();
    current.push(word);
    if (/[.,;:!?…]["»”)]*$/u.test(word.t)) push();
  }
  if (current.length) chunks.push(current);
  return chunks.map((list) => {
    const px = size(list);
    const gap = textEms(" ", "inter") * px;
    const total = list.reduce((sum, w) => sum + textEms(w.t, "inter") * px, 0) + gap * (list.length - 1);
    let x = 0;
    const placed = list.map((w) => {
      const item = { t: w.t, x: round2(x), w: round2(textEms(w.t, "inter") * px), start: w.start };
      x += textEms(w.t, "inter") * px + gap;
      return item;
    });
    return { size: round2(px), width: round2(total), words: placed, start: list[0].start, end: list.at(-1).end };
  });
}

const splitWords = (value) => String(value).split(/\s+/).filter(Boolean);

/** `*word*` marks the word to highlight; without marks the longest word is used. */
export function parseEmphasis(headline) {
  const words = splitWords(headline);
  let marked = -1;
  let inside = false;
  const hot = [];
  const clean = words.map((word, i) => {
    const opens = word.startsWith("*");
    const closes = /\*[.,;:!?…]*$/u.test(word) && word.length > 1;
    if (opens) inside = true;
    if (inside) hot.push(i);
    if (closes) inside = false;
    if (opens || closes) marked = i;
    return word.replaceAll("*", "");
  });
  if (marked < 0) {
    let longest = 0;
    clean.forEach((word, i) => {
      if (word.length >= clean[longest].length) longest = i;
    });
    return { words: clean, hot: clean.length > 1 ? [longest] : [] };
  }
  return { words: clean, hot };
}

/**
 * Turn the measured timeline into a storyboard: effect, colours, exact text positions and the
 * moment of every hit. The browser script and the soundtrack both read it, so they stay in sync.
 */
export function direct({ timeline, palette, format, preset = null, brief, voices = {} }) {
  const themes = buildThemes(palette);
  const { width: W, height: H } = format;
  const unit = Math.min(W, H) / 720;
  const sounds = [];
  const sound = (t, type, gain = 1) => sounds.push({ t: round2(Math.max(0, t)), type, gain });
  const count = timeline.scenes.length;
  let previous = null;

  const scenes = timeline.scenes.map((scene, index) => {
    const S = scene.start;
    const E = scene.end;
    const last = index === count - 1;
    const visual = scene.visual || defaultEffect(scene, index, count);
    const type = visual.type;
    const name = ["noche", "acento", "pop", "claro"].includes(scene.color) ? scene.color : themeName(type, index, previous);
    previous = name;
    const theme = themes[name];
    const voice = voices[scene.id];
    const speech = scene.audioDuration || E - S - VOICE_LEAD - 0.12;
    const spoken = alignWords(scene.voice, speech, voice?.envelope).map((word) => ({
      ...word,
      start: S + VOICE_LEAD + word.start,
      end: S + VOICE_LEAD + word.end,
    }));
    const { words: shown, hot } = parseEmphasis(scene.headline);
    const sync = syncToVoice(shown, spoken, { from: S + 0.04, until: S + (E - S) * 0.45 });
    const listed = (visual.items || []).map((item) => item.text || "").join(" ");
    const readable = type === "rafaga" ? syncToVoice(splitWords(listed), spoken, { from: S, until: E }).coverage : sync.coverage;
    if (sync.coverage < 0.7) {
      // The voice says more than the headline: show it at once and let the captions follow the voice.
      sync.times = shown.map((_, i) => S + 0.06 + i * Math.min(0.12, 0.6 / shown.length));
    }
    // A caption that only repeats the headline is noise.
    const onScreen = new Set(shown.map(plain));
    const chunks = spoken.length && readable < 0.7 ? captionChunks(spoken, format, preset).filter((chunk) => chunk.words.some((word) => !onScreen.has(plain(word.t)))) : [];
    const withCaption = chunks.length > 0;
    const { main, caption } = impactoBoxes(format, preset, withCaption);
    const portrait = H > W;

    const placed = (words) =>
      words.map((word, i) => {
        const isHot = hot.includes(i);
        const next = words[i + 1];
        const joins = (other, j) => Boolean(isHot && other && hot.includes(j) && other.line === word.line && other.part === word.part);
        return {
          t: word.t,
          x: round2(word.x),
          y: round2(word.y),
          w: round2(word.w),
          size: round2(word.size),
          cap: round2(word.cap),
          accent: round2(ACCENTED.test(word.t) ? word.size * ACCENT_GAP : 0),
          hot: isHot,
          // Neighbouring highlighted words share one plate.
          ...(joins(words[i - 1], i - 1) ? { joined: true } : {}),
          ...(joins(next, i + 1) ? { reach: round2(next.x - word.x - word.w) } : {}),
          // Land slightly before the word is heard: the eye needs the head start.
          at: round2(Math.max(S + 0.02, sync.times[i] - 0.06)),
        };
      });
    const poster = (box, options) => {
      const layout = fitPoster(shown, box, options);
      return {
        ...layout,
        words: placed(layout.words),
      };
    };
    // Column split for wide formats, rows for the rest.
    const split = (ratio) => {
      const gap = main.h * 0.045;
      if (!portrait && W > H * 1.2) {
        const w = main.w * 0.46;
        return [{ ...main, w }, { x: main.x + w + W * 0.03, y: main.y, w: main.w - w - W * 0.03, h: main.h }];
      }
      const h = main.h * ratio;
      return [{ ...main, h }, { ...main, y: main.y + h + gap, h: main.h - h - gap }];
    };

    const out = {
      id: scene.id,
      type,
      start: S,
      end: E,
      last,
      theme,
      themeName: name,
      kick: index > 0,
      enter: index === 0 ? "none" : ["flash", "barras", "zoom"][index % 3],
      captions: withCaption ? { box: caption, chunks } : null,
    };
    const hits = (words, gain = 0.5) => {
      let lastHit = -1;
      for (const word of words) {
        if (word.at - lastHit < 0.12) continue;
        sound(word.at + 0.05, word.hot ? "golpe" : "toque", gain);
        lastHit = word.at;
      }
    };
    if (index > 0) {
      sound(S - 0.22, "paso", 0.5);
      sound(S, "golpe", 0.8);
    } else sound(0.03, "impacto", 0.8);

    if (type === "golpe" || !type) {
      out.poster = poster(main);
      out.exit = visual.exit === "derrumbe" ? "derrumbe" : null;
      hits(out.poster.words);
      if (out.exit) sound(E - 0.45, "caida", 0.6);
    } else if (type === "pila") {
      const [head, body] = split(0.27);
      out.poster = poster(head);
      hits(out.poster.words, 0.35);
      const n = visual.items.length;
      const rowH = Math.min(body.h / n, 118 * unit);
      const size = Math.min(...visual.items.map((item) => fitLine(item.text, body.w - rowH * 0.7, rowH * 0.36, "inter")));
      const from = S + Math.min(0.35, (E - S) * 0.15);
      const step = Math.min(0.42, ((E - S) * 0.72 - 0.35) / n);
      out.rows = visual.items.map((item, i) => {
        const at = round2(from + i * step);
        sound(at + 0.08, "burbuja", 0.5 + i * 0.08);
        return { t: item.text, tag: item.tag || (visual.label ? `${visual.label} ${i + 1}` : ""), y: round2(body.y + i * rowH), h: round2(rowH * 0.93), size: round2(size), at };
      });
      out.body = body;
      sound(E - 0.3, "caida", 0.5);
    } else if (type === "vacio") {
      const words = shown.length;
      const half = Math.ceil(words / 2);
      const radius = Math.min(main.w, main.h) * 0.26;
      const gap = radius * 2.15;
      const zone = (main.h - gap) / 2;
      const full = [shown.slice(0, half), shown.slice(half)];
      const center = { x: W / 2, y: main.y + main.h / 2 };
      const parts = full.map((list, part) =>
        list.length ? fitPoster(list, { x: main.x, y: part ? main.y + zone + gap : main.y, w: main.w, h: zone }, { align: "center", valign: part ? "top" : "bottom", maxLines: 2 }).words : [],
      );
      out.poster = { words: placed(parts.flatMap((list, part) => list.map((word) => ({ ...word, part })))) };
      out.hole = { ...center, r: round2(radius) };
      hits(out.poster.words, 0.4);
      sound(S + 0.05, "subida", Math.min(1, (E - S) / 2));
      sounds.at(-1).length = round2(E - S - 0.12);
      if (!last) sound(E, "impacto", 1);
    } else if (type === "muro") {
      const settle = round2(S + (E - S) * 0.44);
      out.settle = settle;
      out.banner = round2(S + (E - S) * 0.6);
      if (visual.value) {
        const px = Math.min(fitLine(visual.value, main.w * 0.92, main.h * 0.62), 640 * unit);
        out.value = { t: visual.value, size: round2(px), y: round2(main.y + main.h * 0.1) };
        if (visual.label) {
          const label = upper(visual.label);
          const ls = fitLine(label, main.w * 0.8, px * 0.34);
          out.label = { t: label, size: round2(ls), y: round2(out.value.y + px * 1.03) };
        }
      }
      const cols = portrait ? 3 : W > H ? 6 : 4;
      const rows = Math.ceil(visual.items.length / cols);
      const cw = main.w / cols;
      const ch = Math.min(main.h / rows, cw * 0.36);
      out.wall = { cx: W / 2, cy: round2(main.y + main.h / 2), cols, rows, cw: round2(cw), ch: round2(ch), items: visual.items.map((item) => item.text) };
      out.cardSize = round2(Math.min(ch * 0.27, cw * 0.082));
      const bannerBox = { x: main.x + main.w * 0.03, y: main.y + main.h * 0.34, w: main.w * 0.94, h: main.h * 0.32 };
      out.poster = fitPoster(shown, bannerBox, { align: "center", maxLines: 2 });
      out.poster.words = out.poster.words.map((word) => ({ ...word, at: out.banner }));
      out.bannerBox = { x: bannerBox.x, y: round2(out.poster.top - 26 * unit), w: bannerBox.w, h: round2(out.poster.height + 52 * unit) };
      sound(S + 0.02, "impacto", 0.9);
      sound(settle, "paso", 0.7);
      sound(out.banner + 0.05, "golpe", 0.9);
    } else if (type === "terminal") {
      const [head, body] = split(0.25);
      out.poster = poster(head);
      hits(out.poster.words, 0.3);
      const longest = Math.max(...visual.items.map((item) => textEms(item.text, "mono")));
      const pad = body.w * 0.055;
      const size = Math.min((body.w - pad * 2) / longest, (body.h * 0.8) / (visual.items.length * 1.75), 46 * unit);
      const lineH = size * 1.7;
      const h = Math.min(body.h, lineH * visual.items.length + pad * 2 + 46 * unit);
      out.term = { x: body.x, y: round2(body.y), w: body.w, h: round2(h), pad: round2(pad), size: round2(size), lineH: round2(lineH), title: visual.title };
      const from = S + 0.35;
      const until = S + Math.max(0.9, (E - S) * 0.78);
      const effort = visual.items.map((item) => (item.command ? item.text.length : 5));
      const total = effort.reduce((a, b) => a + b, 0);
      let at = from;
      out.lines = visual.items.map((item, i) => {
        const slot = ((until - from) * effort[i]) / total;
        const step = item.command ? Math.min(0.075, (slot * 0.9) / item.text.length) : 0;
        const line = { t: item.text, command: item.command, at: round2(at), step: Number(step.toFixed(4)) };
        if (item.command) for (let c = 2; c < item.text.length; c += 2) sound(at + c * step, "tecla", 0.5);
        else sound(at, "campana", 0.35);
        at += slot;
        return line;
      });
    } else if (type === "rafaga") {
      const n = visual.items.length;
      const tokens = splitWords(visual.items.map((item) => item.text).join(" "));
      const synced = syncToVoice(tokens, spoken, { from: S, until: E });
      let token = 0;
      const starts = visual.items.map((item, i) => {
        const at = synced.coverage ? synced.times[token] - 0.08 : S + ((E - S) * i) / n;
        token += splitWords(item.text).length;
        return i === 0 ? S : at;
      });
      for (let i = 1; i < n; i += 1) starts[i] = Math.min(E - 0.3 * (n - i), Math.max(starts[i], starts[i - 1] + 0.3));
      const cycle = ["acento", "claro", "pop"];
      out.beats = visual.items.map((item, i) => {
        const box = { x: main.x, y: main.y + main.h * 0.16, w: main.w, h: main.h * 0.5 };
        const label = upper(item.text);
        const size = Math.min(fitLine(label, box.w * 0.96, 380 * unit), box.h * 0.9);
        if (i) sound(starts[i], "golpe", 0.8);
        if (i) sound(starts[i] - 0.15, "paso", 0.35);
        return {
          t: label, tag: item.tag || "", size: round2(size), w: round2(textEms(label) * size),
          y: round2(box.y + box.h / 2), tagY: round2(box.y + box.h / 2 + size * 0.62 + 30 * unit),
          tagSize: round2(Math.min(30 * unit, (main.w * 0.8) / Math.max(1, textEms(item.tag || "a", "mono")))),
          at: round2(starts[i]), end: round2(i === n - 1 ? E : starts[i + 1]), theme: themes[cycle[i % 3]],
        };
      });
      out.poster = { words: [] };
    } else if (type === "onda") {
      const [head, body] = split(0.6);
      out.poster = poster(head);
      hits(out.poster.words, 0.4);
      const bars = 56;
      const env = voice?.envelope;
      out.wave = {
        ...body,
        real: Boolean(env),
        from: round2(S + VOICE_LEAD),
        to: round2(S + VOICE_LEAD + speech),
        // The bars are the actual voice of the scene; without voice, a drawn pulse.
        levels: Array.from({ length: bars }, (_, i) => {
          if (!env) return round2(0.25 + 0.6 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.41)));
          const a = Math.floor((i * env.length) / bars);
          const b = Math.max(a + 1, Math.floor(((i + 1) * env.length) / bars));
          return round2(Math.max(0.05, Math.max(...env.subarray(a, b)) ** 0.65));
        }),
      };
    } else if (type === "tunel") {
      // The frame inside the frame repeats the headline, so it only needs to be laid out once.
      // Scaling around `portal` puts each copy in the free half of the previous one.
      const wide = W > H * 1.2;
      const ratio = 0.46;
      out.portal = wide ? { ratio, x: round2(W * 0.92), y: round2(H * 0.5) } : { ratio, x: W / 2, y: round2(H * (portrait ? 0.86 : 0.97)) };
      const free = wide ? { ...main, w: out.portal.x * (1 - ratio) - main.x - W * 0.03 } : { ...main, h: out.portal.y * (1 - ratio) - main.y - H * 0.02 };
      out.poster = poster(free);
      out.poster.words.forEach((word) => (word.at = S));
      out.colors = [themes.noche, themes.acento, themes.claro, themes.pop];
      sound(S + 0.05, "subida", 0.4);
      sounds.at(-1).length = round2(E - S - 0.2);
    } else if (type === "metrics" || type === "bars") {
      const [head, body] = split(0.3);
      out.poster = poster(head);
      hits(out.poster.words, 0.3);
      const n = visual.items.length;
      const rowH = body.h / n;
      const cycle = [themes.acento, themes.pop, themes.claro, themes.acento, themes.pop];
      const from = S + Math.min(0.5, (E - S) * 0.18);
      const step = Math.min(0.55, ((E - S) * 0.6) / n);
      out.bands = visual.items.map((item, i) => {
        const value = String(item.value !== undefined && type === "metrics" ? item.value : item.display);
        const h = rowH - 12 * unit;
        const at = round2(from + i * step);
        sound(at + 0.05, "golpe", 0.6);
        const size = Math.min(h * 0.74, fitLine(value, body.w * 0.46, h));
        const labelW = body.w - textEms(value) * size - 80 * unit;
        const words = splitWords(item.label);
        const longest = words.reduce((a, b) => (textEms(b, "inter") > textEms(a, "inter") ? b : a), "");
        const labelSize = Math.min(34 * unit, h * 0.3, fitLine(longest, labelW, 99 * unit, "inter"));
        return {
          value, label: item.label, y: round2(body.y + i * rowH), h: round2(h), size: round2(size), labelSize: round2(labelSize),
          valueW: round2(textEms(value) * size), pct: type === "bars" ? item.pct : 100, at, theme: cycle[i],
        };
      });
      // Full-width bands, except next to a headline.
      out.bandX = body.x > main.x ? body.x - 20 * unit : 0;
      out.body = body;
    } else if (type === "buscar") {
      const query = visual.query || scene.body || brief.brand?.handle || brief.brand?.name || "";
      const isRepo = /^[\w-]+\/[\w.-]+$/.test(query);
      const es = brief.language !== "en";
      const button = visual.button || (isRepo ? (es ? "Dale estrella" : "Star it") : es ? "Guárdalo" : "Save it");
      const [head, body] = split(0.5);
      out.poster = poster(head, { valign: portrait ? "bottom" : "middle" });
      hits(out.poster.words, 0.5);
      const barH = Math.min(112 * unit, body.h * 0.34);
      const barY = body.y + (portrait ? 0 : (body.h - barH * 2.3) / 2);
      const typing = Math.min(0.055, Math.max(0.5, E - S - 2) / Math.max(1, query.length));
      const from = round2(S + Math.min(1.1, (E - S) * 0.32));
      const click = round2(Math.min(E - 0.7, from + typing * query.length + 0.45));
      out.search = {
        x: body.x, y: round2(barY), w: body.w, h: round2(barH), query, step: Number(typing.toFixed(4)), from,
        size: round2(fitLine(query || "a", body.w - barH * 0.9, barH * 0.4, "mono")),
        button, star: isRepo, by: round2(barY + barH * 1.28), bh: round2(barH * 0.95), bsize: round2(barH * 0.38),
        bw: round2(textEms(button, "inter") * barH * 0.38 + barH * 1.35), click,
      };
      for (let c = 0; c < query.length; c += 2) sound(from + c * typing, "tecla", 0.5);
      sound(click, "clic", 1);
      sound(click + 0.03, "campana", 0.7);
    }
    return out;
  });
  const energetic = scenes.findIndex((scene, i) => i > 0 && ["muro", "terminal", "metrics", "rafaga", "bars", "onda", "tunel"].includes(scene.type));
  // The beat enters right after a black hole when there is one in the first half; it is the natural drop.
  const hole = scenes.findIndex((scene, i) => scene.type === "vacio" && i < count - 1 && scene.end <= timeline.totalDuration * 0.55);
  const drop = hole >= 0 ? scenes[hole].end : scenes[energetic > 0 ? energetic : Math.min(1, count - 1)].start;
  return { W, H, unit, voiceLead: VOICE_LEAD, total: timeline.totalDuration, pop: themes.pop_, accent: themes.accent, scenes, sounds: sounds.sort((a, b) => a.t - b.t), drop };
}
