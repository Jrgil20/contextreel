import { SAMPLE_RATE as SR } from "./voice-sync.js";

const TAU = Math.PI * 2;

/** Small seeded generator: the same script always produces the same soundtrack. */
export function seeded(text) {
  let state = 2166136261;
  for (const char of String(text)) state = Math.imul(state ^ char.codePointAt(0), 16777619) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const make = (seconds, fn) => {
  const out = new Float32Array(Math.max(1, Math.round(seconds * SR)));
  for (let i = 0; i < out.length; i += 1) out[i] = fn(i / SR, i);
  return out;
};
const lowpass = (input, cutoff, passes = 2) => {
  const k = 1 - Math.exp((-TAU * cutoff) / SR);
  const out = Float32Array.from(input);
  for (let p = 0; p < passes; p += 1) {
    let y = 0;
    for (let i = 0; i < out.length; i += 1) out[i] = y += k * (out[i] - y);
  }
  return out;
};
const highpass = (input, cutoff) => {
  const low = lowpass(input, cutoff, 1);
  return input.map((value, i) => value - low[i]);
};
const normalize = (input) => {
  let peak = 1e-6;
  for (const value of input) peak = Math.max(peak, Math.abs(value));
  return input.map((value) => value / peak);
};

function instruments(rand) {
  const noise = (seconds) => make(seconds, () => rand() * 2 - 1);
  const shaped = (seconds, cutoff, decay) => {
    const n = highpass(noise(seconds), cutoff);
    return n.map((value, i) => value * Math.exp((-i / SR) * decay));
  };
  const whoosh = (seconds, up = true) => {
    const n = noise(seconds);
    let low = 0;
    let band = 0;
    return normalize(
      n.map((value, i) => {
        const p = i / n.length;
        const f = 2 * Math.sin((Math.PI * 350 * 16 ** (up ? p : 1 - p)) / SR);
        low += f * band;
        band += f * (value - low - 0.6 * band);
        return band * Math.sin(Math.PI * p) ** 1.6;
      }),
    );
  };
  const boom = (seconds) => {
    const crack = shaped(seconds, 900, 18);
    return make(seconds, (t, i) => Math.tanh(3 * Math.sin(TAU * (34 * t + 5.5 * (1 - Math.exp(-t * 12)))) * Math.exp(-t * (seconds > 1 ? 3.4 : 8))) * Math.min(1, (seconds - t) / 0.05) + crack[i] * 0.3);
  };
  const click = shaped(0.03, 2200, 190);
  const riserCache = new Map();
  return {
    kick: make(0.34, (t) => Math.tanh(2.2 * Math.sin(TAU * (46 * t + 14 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 9))),
    snare: shaped(0.22, 1500, 20).map((value, i) => value * 0.5 + Math.sin((TAU * 190 * i) / SR) * Math.exp((-i / SR) * 28) * 0.5),
    hat: shaped(0.05, 7500, 70),
    open: shaped(0.1, 7000, 34),
    bass: (f, d) => {
      const raw = make(d, (t) => [1, 2, 3, 4, 5].reduce((sum, k) => sum + Math.sin(TAU * f * k * t) / k, 0));
      return lowpass(raw, 520).map((value, i) => Math.tanh(value * 1.5) * Math.min(1, i / SR / 0.006) * Math.exp((-i / SR) * 3.2) * Math.min(1, (raw.length - i) / 240));
    },
    pluck: (f, d = 0.32) => make(d, (t) => (Math.sin(TAU * f * t) + 0.2 * Math.sign(Math.sin(TAU * f * t))) * Math.exp(-t * 11) * Math.min(1, t / 0.002)),
    fx: {
      impacto: boom(1.3),
      golpe: boom(0.4),
      toque: make(0.09, (t) => Math.sin(TAU * (120 * t + 3 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 38)),
      paso: whoosh(0.3),
      caida: whoosh(0.45, false),
      tecla: click,
      clic: make(0.06, (t, i) => (click[i] || 0) + Math.sin(TAU * 900 * t) * Math.exp(-t * 120) * 0.6),
      burbuja: make(0.14, (t) => Math.sin(TAU * (300 * t + 1400 * t * t)) * Math.exp(-t * 22)),
      campana: make(0.8, (t) => (Math.sin(TAU * 1318 * t) + 0.35 * Math.sin(TAU * 2642 * t)) * Math.exp(-t * 7) * Math.min(1, t / 0.002)),
    },
    riser: (length) => {
      const key = length.toFixed(2);
      if (!riserCache.has(key)) {
        const air = whoosh(length);
        let phase = 0;
        const tone = lowpass(make(length, (t) => {
          phase += (110 * 2 ** ((t / length) * 2.4)) / SR;
          return Math.sign(Math.sin(TAU * phase));
        }), 2200);
        riserCache.set(key, air.map((value, i) => { const p = i / air.length; return (value * 0.45 + tone[i] * 0.2) * p ** 1.5 * Math.min(1, (1 - p) * 30); }));
      }
      return riserCache.get(key);
    },
  };
}

const FX_LEVEL = { impacto: 0.55, golpe: 0.32, toque: 0.3, paso: 0.2, caida: 0.24, tecla: 0.2, clic: 0.4, burbuja: 0.2, campana: 0.12, subida: 0.5 };
/** Names of the effects, for whoever composes them by hand. */
export const FX_TYPES = Object.freeze(Object.keys(FX_LEVEL));
const ROOTS = [[55, 55, 65.41, 49], [55, 43.65, 65.41, 49], [49, 58.27, 43.65, 58.27]];
const SCALE = [1, 1.2, 1.5, 1.782, 2, 2.4, 3];

const midi = (note) => 440 * 2 ** ((note - 69) / 12);

/** Soft hammer on a string: a few partials that die at different speeds. */
function piano(note, seconds, force) {
  const f = midi(note);
  const partials = [1, 2, 3, 4, 5, 6].filter((k) => f * k < 6500).map((k) => ({ w: TAU * f * k * (1 + 0.0002 * k * k), decay: (0.55 + 0.45 * k) * (f / 220) ** 0.4, gain: force ** (k * 0.5) / k ** 1.7 }));
  return make(seconds, (t) => partials.reduce((sum, p) => sum + Math.sin(p.w * t) * Math.exp(-t * p.decay) * p.gain, 0) * Math.min(1, t / 0.009, (seconds - t) / 0.3));
}

/** Room for a dry bus: four echoes of prime length that feed themselves. */
function room(bus, amount) {
  bus.forEach((side, s) => {
    const wet = new Float32Array(side.length);
    for (const [ms, back] of [[37.1, 0.8], [41.3, 0.78], [47.9, 0.76], [53.3, 0.74]]) {
      const delay = Math.round(((ms + s * 1.7) / 1000) * SR);
      const line = new Float32Array(side.length);
      let soft = 0;
      for (let i = delay; i < side.length; i += 1) {
        soft += 0.35 * (line[i - delay] - soft);
        line[i] = side[i - delay] + soft * back;
        wet[i] += line[i] * 0.25;
      }
    }
    for (let i = 0; i < side.length; i += 1) side[i] += wet[i] * amount;
  });
}

const add2 = (bus, [left, right]) => {
  for (let i = 0; i < left.length; i += 1) {
    bus[0][i] += left[i];
    bus[1][i] += right[i];
  }
};
const CHORDS = [[0, 7, 16], [-5, 2, 11], [-3, 4, 12], [-7, 0, 9]];
const TUNE = [19, 21, 23, 24, 26, 28];

const SCORES = {
  /** Slow piano for a personal story or an essay: chords with air between them and no percussion. */
  piano(total, rand, kit, add) {
    const bus = [new Float32Array(Math.round(total * SR)), new Float32Array(Math.round(total * SR))];
    const root = 48 + Math.floor(rand() * 6);
    for (let t = 0.2, k = 0; t < total - 1.2; t += 3.5, k += 1) {
      CHORDS[k % 4].forEach((step, i) => add(bus, piano(root + step, 5, 0.5), t + i * 0.08, 0.13, (i - 1) * 0.3));
      const notes = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < notes; i += 1) add(bus, piano(root + TUNE[Math.floor(rand() * TUNE.length)], 4, 0.55), t + 1.5 + i, 0.1, 0.35);
    }
    room(bus, 0.55);
    return bus;
  },
  /** Light mallets for an explanation: a steady pulse that does not compete with the voice. */
  pulse(total, rand, kit, add) {
    const bus = [new Float32Array(Math.round(total * SR)), new Float32Array(Math.round(total * SR))];
    const root = 57 + Math.floor(rand() * 5);
    const pattern = Array.from({ length: 8 }, () => Math.floor(rand() * 3));
    for (let t = 0, k = 0; t < total - 0.8; t += 0.25, k += 1) {
      const chord = CHORDS[Math.floor(k / 16) % 4];
      if (k % 8 !== 7) add(bus, kit.pluck(midi(root + chord[pattern[k % 8]] + 12), 0.4), t, k % 4 ? 0.05 : 0.08, k % 2 ? 0.4 : -0.4);
      if (k % 16 === 0) add(bus, piano(root + chord[0] - 12, 4, 0.6), t, 0.16);
      if (k % 4 === 0 && k >= 16) add(bus, kit.kick, t, 0.22);
      if (k % 4 === 2 && k >= 16) add(bus, kit.hat, t, 0.08, 0.3);
    }
    room(bus, 0.25);
    return bus;
  },
};

/**
 * Original soundtrack synthesized from scratch (no samples, nothing to license): tension until the
 * drop, a 120 BPM beat, one sound per on-screen hit, and the music ducking under the voice.
 */
export function renderSoundtrack({ total, drop, sounds, seed, voice = null, music = true, score = "beat", mutes = [] }) {
  const rand = seeded(seed);
  const length = Math.round(total * SR);
  const bed = [new Float32Array(length), new Float32Array(length)];
  const fx = [new Float32Array(length), new Float32Array(length)];
  const kit = instruments(rand);
  const add = (bus, clip, at, gain, pan = 0) => {
    const offset = Math.round(at * SR);
    const left = gain * Math.sqrt(1 - pan);
    const right = gain * Math.sqrt(1 + pan);
    for (let i = Math.max(0, -offset); i < clip.length && offset + i < length; i += 1) {
      bus[0][offset + i] += clip[i] * left;
      bus[1][offset + i] += clip[i] * right;
    }
  };

  if (music && score !== "beat") add2(bed, SCORES[score](total, rand, kit, add));
  else if (music) {
    const roots = ROOTS[Math.floor(rand() * ROOTS.length)];
    const melody = Array.from({ length: 8 }, () => SCALE[Math.floor(rand() * SCALE.length)]);
    const drone = make(Math.min(total, drop + 0.1), (t) => (Math.sin(TAU * roots[0] * t) + Math.sin(TAU * roots[0] * 1.011 * t) + 0.5 * Math.sin(TAU * roots[0] * 1.2 * t)) * Math.min(1, t / 0.5) * Math.min(1, (drop + 0.1 - t) / 0.1));
    add(bed, drone, 0, 0.1);
    for (let t = 0, k = 0; t < drop - 0.05; t += 0.5, k += 1) {
      add(bed, kit.hat, t, 0.16, k % 2 ? 0.4 : -0.4);
      if (k % 2 === 0) add(bed, kit.kick, t, 0.32);
      if (k % 4 === 3) add(bed, kit.pluck(roots[0] * 8), t + 0.25, 0.05, 0.3);
    }
    const outro = total - 1;
    for (let t = drop, k = 0; t < outro; t += 0.5, k += 1) {
      const f = roots[Math.floor(k / 4) % 4];
      const fill = k % 16 === 15;
      if (!fill) add(bed, kit.kick, t, 0.6);
      if (k % 2) add(bed, kit.snare, t, 0.3);
      if (fill) for (let i = 0; i < 4; i += 1) add(bed, kit.snare, t + i * 0.125, 0.14 + i * 0.05);
      for (let i = 0; i < 4; i += 1) add(bed, i === 2 ? kit.open : kit.hat, t + i * 0.125, i === 2 ? 0.16 : 0.07, 0.3);
      if (!fill) {
        add(bed, kit.bass(f, 0.24), t + 0.25, 0.32);
        add(bed, kit.bass(k % 4 === 3 ? f * 1.5 : f, 0.12), t + 0.375, 0.22);
      }
      for (let i = 0; i < 2; i += 1) {
        const note = kit.pluck(f * 8 * melody[(k * 2 + i) % 8]);
        add(bed, note, t + i * 0.25, 0.05, i ? -0.5 : 0.5);
        add(bed, note, t + i * 0.25 + 0.375, 0.02, i ? 0.6 : -0.6);
      }
    }
    for (const ratio of [2, 2.4, 3, 4]) add(bed, make(1.2, (t) => Math.sin(TAU * roots[0] * ratio * t) * Math.exp(-t * 2)), Math.max(0, outro), 0.07);
  }
  sounds.forEach((item, i) => {
    const clip = item.type === "subida" ? kit.riser(Math.max(0.3, item.length || 1)) : kit.fx[item.type];
    if (clip) add(fx, clip, item.t, item.gain * FX_LEVEL[item.type], item.type === "tecla" ? (i % 2 ? 0.3 : -0.3) : 0);
  });

  // A silence on purpose: the music stops dead and comes back with the next scene.
  for (const [from, to] of mutes) for (const side of bed) side.fill(0, Math.round(from * SR), Math.round(to * SR));

  // Sidechain: fast attack, slow release, so words stay clear without audible pumping.
  let level = 0;
  const fade = Math.round(0.35 * SR);
  for (let i = 0; i < length; i += 1) {
    const target = voice && Math.abs(voice[i] || 0) > 0.03 ? 1 : 0;
    level += (target - level) * (target > level ? 0.0008 : 0.00006);
    const tail = Math.min(1, (length - i) / fade);
    for (const side of [0, 1]) {
      const mixed = bed[side][i] * (1 - 0.6 * level) * 0.62 + fx[side][i] * (1 - 0.35 * level) * 0.62 + (voice ? (voice[i] || 0) * 0.95 : 0);
      bed[side][i] = Math.tanh(mixed * 0.95) * tail;
    }
  }
  return bed;
}

/** 16-bit stereo WAV. */
export function encodeWav([left, right]) {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + left.length * 4, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i += 1) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return data;
}
