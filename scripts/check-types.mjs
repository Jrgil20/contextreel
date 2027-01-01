#!/usr/bin/env node
/**
 * Real browser check of every kind of video in every theme, without voice or MP4 (about 5 minutes):
 *   pnpm run check-types [--only explicativo] [--format landscape]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildTimeline } from "../src/pipeline/audio.js";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { childEnv, createRuntime } from "../src/config.js";
import { runCheck } from "../src/pipeline/hyperframes.js";
import { THEME_IDS } from "../src/pipeline/options.js";
import { writePlan } from "../src/pipeline/scriptwriter.js";
import { resolveTheme } from "../src/pipeline/themes/index.js";
import { assignScenes, chooseLook } from "../src/pipeline/visual/art-director.js";
import { writeThemed } from "../src/pipeline/visual/compose.js";
import { withMotion } from "../src/pipeline/visual/motion-profiles.js";

const { values } = parseArgs({ options: { format: { type: "string", default: "portrait" }, only: { type: "string" } } });
const runtime = createRuntime({});
const root = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-tipos-"));
let failed = 0;
try {
  for (const name of values.only ? [values.only] : ["lanzamiento", "personal", "explicativo", "ensayo"]) {
    const example = JSON.parse(fs.readFileSync(new URL(`../examples/tipos/${name}.json`, import.meta.url), "utf8"));
    for (const id of THEME_IDS.filter((theme) => theme !== "classic")) {
      const brief = normalizeBrief({ ...example, theme: id, format: values.format, preset: values.format === "portrait" ? example.preset : null, music: false });
      const format = formatToSpec(brief.format, brief.preset);
      const draft = await writePlan(brief, { llm: {} }, { useLlm: false });
      const look = chooseLook({ brief, plan: draft });
      const { plan } = assignScenes(draft, look, brief);
      const dir = path.join(root, `${name}-${id}`);
      fs.mkdirSync(dir, { recursive: true });
      await writeThemed(runtime, dir, { brief, timeline: buildTimeline(plan, null, brief, format), theme: withMotion(resolveTheme(id, { brief }), look.motionProfile), videoType: look.videoType, subtitleStyle: look.subtitleStyle, format, voices: {}, projectId: name });
      const report = await runCheck(runtime, dir);
      const errors = [];
      const visit = (node) => {
        if (!node || typeof node !== "object") return;
        if (node.severity === "error") errors.push(`${node.code} ${node.time ?? ""}s ${node.selector || ""} ${String(node.text || node.message || "").slice(0, 60)}`);
        for (const child of Object.values(node)) visit(child);
      };
      visit(report.report);
      failed += errors.length ? 1 : 0;
      console.log(`${errors.length ? "FALLA" : "bien "} ${look.videoType} · ${id} · ${look.motionProfile}${errors.map((line) => `\n      ${line}`).join("")}`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
