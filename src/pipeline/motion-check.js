/**
 * Measures how much of the picture changes along a finished video, and where it stops. A frozen
 * ending or opening looks correct in every still frame, so only the movement can reveal it.
 * It warns and never rejects: a pause can be intentional.
 */
import { childEnv } from "../config.js";
import { runCommand } from "./proc.js";

const SAMPLES_PER_SECOND = 10;
/** Share of the picture that has to change between two samples to count as movement. */
const STILL_SHARE = 0.005;
/** Provisional: in the series that felt flat every episode stopped for more than 3 s; its best video, 0.6 s. */
export const MAX_STILL_SECONDS = 2;

/** `shares`: part of the picture that changed in each sample, 0 to 1. */
export function summarizeMotion(shares, { scenes = [], limit = MAX_STILL_SECONDS } = {}) {
  const pauses = [];
  let run = 0;
  const close = (end) => {
    const seconds = run / SAMPLES_PER_SECOND;
    if (seconds >= limit) {
      const from = (end - run) / SAMPLES_PER_SECOND;
      const middle = from + seconds / 2;
      pauses.push({ from, seconds, scene: scenes.find((scene) => middle >= scene.start && middle < scene.end)?.id || null });
    }
    longest = Math.max(longest, seconds);
    run = 0;
  };
  let longest = 0;
  shares.forEach((share, i) => {
    if (share < STILL_SHARE) run += 1;
    else if (run) close(i);
  });
  if (run) close(shares.length);
  const mean = (list) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
  return {
    movement: Number((mean(shares) * 100).toFixed(1)),
    still: Number((mean(shares.map((share) => (share < STILL_SHARE ? 1 : 0))) * 100).toFixed(0)),
    longestStill: longest,
    pauses,
  };
}

export async function measureMotion(runtime, file, { scenes, limit, ...limits } = {}) {
  // The three colour channels are compared apart: a change of hue can keep the same brightness.
  const filter = [
    `fps=${SAMPLES_PER_SECOND},scale=108:192:force_original_aspect_ratio=decrease:flags=area,format=gbrp,tblend=all_mode=difference`,
    "lutrgb=r='if(gt(val,20),255,0)':g='if(gt(val,20),255,0)':b='if(gt(val,20),255,0)',extractplanes=r+g+b[r][g][b];[r][g]blend=all_mode=lighten[rg];[rg][b]blend=all_mode=lighten",
    "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
  ].join(",");
  const res = await runCommand(
    runtime.tools.ffmpegPath,
    ["-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe", "-i", file, "-an", "-vf", filter, "-f", "null", "-"],
    { env: childEnv(runtime), timeoutMs: 120000, ...limits },
  );
  const shares = [...res.stdout.matchAll(/YAVG=([\d.]+)/g)].map((match) => Number(match[1]) / 255);
  if (res.code !== 0 || !shares.length) throw new Error(`No se pudo medir el movimiento: ${String(res.stderr || "sin datos").trim().slice(-200)}`);
  return summarizeMotion(shares, { scenes, limit });
}

const number = (value) => value.toFixed(1).replace(".", ",");

export const motionIssues = ({ pauses }) => pauses.map(({ from, seconds, scene }) => ({
  code: "FROZEN_PICTURE",
  severity: "warning",
  sceneId: scene,
  field: "visual",
  message: `La imagen se detiene ${number(seconds)} s desde el segundo ${number(from)}${scene ? ` (${scene})` : ""}. Si no es una pausa buscada, acorta la escena o haz que algo siga pasando.`,
  data: { from, seconds },
}));

export function formatMotion({ movement, still, longestStill, pauses }) {
  return [
    `Cambia de media el ${number(movement)} % de la imagen; casi quieta el ${still} % del tiempo; pausa más larga, ${number(longestStill)} s.`,
    ...motionIssues({ pauses }).map((issue) => `- ${issue.message}`),
    pauses.length ? "" : `Ninguna pausa llega a ${MAX_STILL_SECONDS} s. Eso no dice que el video sea interesante: míralo.`,
  ].filter(Boolean).join("\n");
}
