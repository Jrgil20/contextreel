import { isDanglingWord, IMPACTO_VOICE_LEAD as VOICE_LEAD, relativeLuminance, round2 } from "../quality.js";
import { findScene } from "../scenes/index.js";
import { scaleSafeZone } from "../social-presets.js";
import { ACCENT_GAP, ACCENTED, createType, FONT_METRICS, frameBoxes } from "./layout.js";
import { contentBoxes } from "./caption-check.js";
import { VIDEO_TYPES } from "./video-types.js";
import { alignWords, plain, syncToVoice } from "./voice-sync.js";

/** Background names used before themes existed. */
const LEGACY_COLORS = { noche: "base", acento: "accent", pop: "pop", claro: "invert" };

function captionChunks(words, format, preset, type) {
  const { w: width, h: height } = frameBoxes(format, preset, true).caption;
  const chunks = [];
  let current = [];
  const size = (list) => type.line(list.map((w) => w.t).join(" "), width - height * 0.5, height * 0.6, "body");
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
    const gap = type.ems(" ", "body") * px;
    const total = list.reduce((sum, w) => sum + type.ems(w.t, "body") * px, 0) + gap * (list.length - 1);
    let x = 0;
    const placed = list.map((w) => {
      const item = { t: w.t, x: round2(x), w: round2(type.ems(w.t, "body") * px), start: w.start };
      x += type.ems(w.t, "body") * px + gap;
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

const ends = (word) => /[.,;:!?…]["»”)]*$/u.test(word.t);

/** Phrases of at most `max` words, cut at the pauses of the author and never after a connector. */
function passagesOf(words, max) {
  const out = [[]];
  for (const word of words) {
    out.at(-1).push(word);
    if (ends(word)) out.push([]);
  }
  const phrases = out.filter((list) => list.length);
  // A loose word joins its neighbour, unless it is a whole sentence ("Gracias.").
  for (let i = phrases.length - 1; i > 0; i -= 1) if (phrases[i].length === 1 && !/[.!?…]/.test(phrases[i - 1].at(-1).t) && phrases[i - 1].length < max) phrases.splice(i - 1, 2, [...phrases[i - 1], ...phrases[i]]);
  return phrases.flatMap((list) => {
    if (list.length <= max) return [list];
    const parts = Math.ceil(list.length / max);
    const result = [];
    let from = 0;
    for (let p = 1; p <= parts && from < list.length; p += 1) {
      let to = p === parts ? list.length : Math.round((list.length * p) / parts);
      while (to < list.length && to - from > 2 && isDanglingWord(list[to - 1].t)) to -= 1;
      result.push(list.slice(from, to));
      from = to;
    }
    return result;
  });
}

/** Two decimals everywhere: enough for the eye and it keeps the composition small. */
function rounded(value, key = "") {
  if (typeof value === "number") return key === "step" ? Number(value.toFixed(4)) : round2(value);
  if (Array.isArray(value)) return value.map((item) => rounded(item));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, rounded(item, name)]));
  return value;
}

/**
 * Turn the measured timeline into a storyboard: archetype, colours, exact text positions and the
 * moment of every hit. The browser script and the soundtrack both read it, so they stay in sync.
 */
export function direct({ timeline, theme, format, preset = null, brief, voices = {}, media = {}, videoType = null, subtitleStyle = theme.subtitleStyle.default }) {
  const type = { ...createType(theme) };
  type.metrics = (role) => FONT_METRICS[type.faces[role].font];
  const { width: W, height: H } = format;
  const unit = Math.min(W, H) / 720;
  const portrait = H > W;
  const kind = VIDEO_TYPES[videoType] || { tones: null, head: "theme", score: "beat", effects: 1 };
  const sounds = [];
  // Calm themes keep the beat but soften the hits.
  const loudness = 0.45 + 0.55 * theme.motion.energy;
  const sound = (t, name, gain = 1, length = undefined) => {
    const soft = ["golpe", "impacto", "caida", "paso", "subida"].includes(name) ? loudness : 1;
    if (kind.effects) sounds.push({ t: round2(Math.max(0, Math.min(timeline.totalDuration, t))), type: name, gain: gain * soft * kind.effects, ...(length ? { length: round2(length) } : {}) });
  };
  const count = timeline.scenes.length;

  const scenes = timeline.scenes.map((scene, index) => {
    const S = scene.start;
    const E = scene.end;
    const last = index === count - 1;
    const visual = scene.visual || { type: last ? "cta" : index ? "statement" : "kinetic-stack" };
    const archetype = findScene(visual.type);
    const { hook, cta, body } = kind.tones || theme.tones;
    const toneName = LEGACY_COLORS[scene.color] || archetype.tone || (index === 0 ? hook : last ? cta : body[(index - 1) % body.length]);
    const tone = theme.tones[toneName];
    const voice = voices[scene.id];
    const speech = scene.audioDuration || E - S - VOICE_LEAD - 0.12;
    const spoken = alignWords(scene.voice, speech, voice?.envelope).map((word) => ({ ...word, start: S + VOICE_LEAD + word.start, end: S + VOICE_LEAD + word.end }));
    const { words: shown, hot } = parseEmphasis(scene.headline);
    const sync = syncToVoice(shown, spoken, { from: S + 0.04, until: S + (E - S) * 0.45 });
    const listed = splitWords(archetype.reads(visual));
    const readable = Math.max(archetype.hidesHeadline ? 0 : sync.coverage, syncToVoice(listed, spoken, { from: S, until: E }).coverage);
    if (sync.coverage < 0.7) {
      // The voice says more than the headline: show it at once and let the captions follow the voice.
      sync.times = shown.map((_, i) => S + 0.06 + i * Math.min(0.12, 0.6 / shown.length));
    }
    // A caption that only repeats the headline is noise.
    const onScreen = new Set((archetype.hidesHeadline ? listed : shown).map(plain));
    const chunks = !archetype.voiced && spoken.length && readable < 0.7 ? captionChunks(spoken, format, preset, type).filter((chunk) => chunk.words.some((word) => !onScreen.has(plain(word.t)))) : [];
    const { main, caption } = frameBoxes(format, preset, chunks.length > 0);
    // These backdrops print a running head right above the content.
    const inset = kind.head === "folio" || (kind.head === "theme" && ["columns", "scanlines", "blueprint"].includes(theme.decor.backdrop)) ? Math.round(34 * unit) : 0;
    main.y += inset;
    main.h -= inset;

    const timed = (words) =>
      words.map((word, i) => {
        const isHot = hot.includes(i);
        const next = words[i + 1];
        const joins = (other, j) => Boolean(isHot && other && hot.includes(j) && other.line === word.line && other.part === word.part);
        return {
          t: word.t, x: word.x, y: word.y, w: word.w, size: word.size, cap: word.cap, base: word.base,
          accent: ACCENTED.test(word.t) ? word.size * ACCENT_GAP : 0,
          hot: isHot,
          // Neighbouring highlighted words share one plate.
          ...(joins(words[i - 1], i - 1) ? { joined: true } : {}),
          ...(joins(next, i + 1) ? { reach: next.x - word.x - word.w } : {}),
          // Land slightly before the word is heard: the eye needs the head start.
          at: round2(Math.max(S + 0.02, sync.times[i] - 0.06)),
        };
      });
    const maxSize = Math.min(W, H) * theme.typography.maxScale;
    const layout = (box, { from = 0, to = shown.length, ...options } = {}) =>
      type.headline(shown.slice(from, to), box, { maxSize, hot: hot.filter((i) => i >= from && i < to).map((i) => i - from), ...(options.poster ? { maxSize: box.h } : {}), ...options });
    const spread = (n, from, until) => Array.from({ length: n }, (_, i) => round2(from + ((until - from) * i) / Math.max(1, n)));

    const ctx = {
      index, last, S, E, W, H, unit, portrait, main, theme, tones: theme.tones, tone, type, visual, media: media[scene.id] || null, voice, speech, spoken, shown, brief,
      speechStart: S + VOICE_LEAD, es: brief.language !== "en", brand: brief.brand?.name || "ContextReel", handle: brief.brand?.handle || "",
      sound, timed, layout, spread,
      headline: (box, options) => {
        const placed = layout(box, options);
        return { ...placed, words: timed(placed.words) };
      },
      hits(words, gain = 0.5) {
        let previous = -1;
        for (const word of words) {
          if (word.at - previous < 0.12) continue;
          sound(word.at + 0.05, word.hot ? "golpe" : "toque", gain);
          previous = word.at;
        }
      },
      /** Column split for wide formats, rows for the rest. */
      split(ratio) {
        if (!portrait && W > H * 1.2) {
          const w = main.w * 0.46;
          return [{ ...main, w }, { x: main.x + w + W * 0.03, y: main.y, w: main.w - w - W * 0.03, h: main.h }];
        }
        const h = main.h * ratio;
        const gap = main.h * 0.055;
        return [{ ...main, h }, { ...main, y: main.y + h + gap, h: main.h - h - gap }];
      },
      /** The headline already says what the voice says. */
      said: sync.coverage >= 0.7 && spoken.length <= shown.length + 2,
      passages: (max) => passagesOf(spoken, max),
      /** The word of the headline worth a whole screen, at the moment it is heard. */
      keyWord() {
        const options = (hot.length ? hot.map((i) => shown[i]) : shown).filter((word) => plain(word));
        const word = options.reduce((a, b) => (plain(b).length > plain(a).length ? b : a), options[0] || shown[0]);
        const heard = spoken.find((item) => plain(item.t) === plain(word));
        return { t: word.replace(/[,;:]+$/u, ""), start: heard ? heard.start : S + 0.2 };
      },
      /** The spoken words as part of the page: { top, height, words } with the moment of each one. */
      speak(box, { role = "body", list = spoken, max = box.h, maxLines = 5, align = theme.typography.align, valign = "top", hot: strong = false, mark = false } = {}) {
        const keys = new Set(hot.map((i) => plain(shown[i])));
        const strongAt = list.map((_, i) => i).filter((i) => strong || (!mark && role === "display" && list.length > 1 && list.length < 8 && keys.has(plain(list[i].t))));
        let marked = [];
        if (mark) {
          const phrases = passagesOf(list, 8);
          const score = (phrase) => phrase.filter((word) => keys.has(plain(word.t))).length;
          const pick = phrases.reduce((a, b) => (score(b) >= score(a) ? b : a));
          marked = list.map((word) => pick.includes(word));
        }
        const placed = type.words(list.map((word) => word.t), box, role, { maxSize: max, maxLines, align, valign, hot: role === "display" ? strongAt : [] });
        const words = placed.words.map((word, i) => {
          const next = placed.words[i + 1];
          return {
            t: word.t, x: word.x, y: word.y, w: word.w, size: word.size, cap: word.cap, base: word.base, accent: 0, hot: strongAt.includes(i),
            at: round2(Math.min(E - 0.3, Math.max(S + 0.02, list[i].start - 0.06))),
            ...(marked[i] ? { marked: true, ...(marked[i + 1] && next?.line === word.line ? { reach: next.x - word.x - word.w } : {}) } : {}),
          };
        });
        return { ...placed, words };
      },
      sync: (tokens, range) => syncToVoice(tokens, spoken, range),
      /** Moment of each item: when the voice names it, or evenly spaced when it does not. */
      itemTimes(texts, { from = S + 0.3, until = E - 0.6 } = {}) {
        const n = texts.length;
        const synced = syncToVoice(texts.flatMap(splitWords), spoken, { from, until });
        const gap = Math.min(0.3, (until - from) / n);
        let token = 0;
        const even = spread(n, from, from + (until - from) * 0.9);
        const times = texts.map((value, i) => {
          const at = synced.coverage ? synced.times[token] - 0.06 : even[i];
          token += splitWords(value).length;
          return Math.max(from, at);
        });
        for (let i = 1; i < n; i += 1) times[i] = Math.max(times[i], times[i - 1] + gap);
        for (let i = n - 1; i >= 0; i -= 1) times[i] = round2(Math.min(times[i], until - gap * (n - 1 - i)));
        return times;
      },
    };
    if (index > 0) {
      sound(S - 0.22, "paso", 0.5);
      sound(S, "golpe", 0.8);
    } else sound(0.03, "impacto", 0.8);

    const out = {
      id: scene.id, type: archetype.id, start: S, end: E, last, tone, exit: null, byHand: Boolean(scene.visual && (!scene.visual.auto || scene.visual.adapted)),
      enter: index === 0 ? "none" : ["flash", "barras", "zoom"][index % 3],
      captions: chunks.length ? { box: caption, chunks, style: archetype.captionPlate && !["pill", "documentary-bar"].includes(subtitleStyle) ? "pill" : subtitleStyle } : null,
    };
    archetype.plan(ctx, out);
    if (out.captions) out.occupied = contentBoxes(out);
    return out;
  });
  const energetic = scenes.findIndex((scene, i) => i > 0 && !["statement", "kinetic-stack", "cta", "vacio"].includes(scene.type));
  // The beat enters right after a black hole when there is one in the first half; it is the natural drop.
  const hole = scenes.findIndex((scene, i) => scene.type === "vacio" && i < count - 1 && scene.end <= timeline.totalDuration * 0.55);
  const drop = hole >= 0 ? scenes[hole].end : scenes[energetic > 0 ? energetic : Math.min(1, count - 1)].start;
  const { main } = frameBoxes(format, preset, false);
  return {
    ...rounded({ W, H, unit, voiceLead: VOICE_LEAD, total: timeline.totalDuration, grid: { x: main.x, w: main.w, top: main.y }, scenes }),
    brand: brief.brand?.name || "ContextReel",
    guides: brief.showSafeZones && preset ? rounded(scaleSafeZone(preset, format)) : null,
    head: kind.head,
    score: kind.score,
    videoType,
    dark: relativeLuminance(theme.palette.bg) < 0.2,
    theme,
    sounds: sounds.sort((a, b) => a.t - b.t),
    drop,
  };
}
