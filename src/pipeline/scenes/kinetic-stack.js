import { defineScene } from "./define.js";

/** KineticStackHook: the whole headline as giant stacked lines, one word at a time. */
export default defineScene({
  id: "kinetic-stack",
  composition: "full-bleed",
  aliases: ["golpe"],
  kind: "hook",
  moods: { technical: 0.5, editorial: 0.7, hype: 1, minimal: 0.6 },
  sanitize: (raw) => (raw.exit === "derrumbe" ? { exit: "derrumbe" } : {}),
  derive: () => ({ exit: "auto" }),
  plan(ctx, out) {
    out.poster = ctx.headline(ctx.main, { poster: true });
    const wanted = ctx.visual.exit === "derrumbe" || (ctx.visual.exit === "auto" && ctx.index === 0 && ctx.theme.motion.entrance === "slam");
    out.exit = wanted && !ctx.last ? "derrumbe" : null;
    ctx.hits(out.poster.words);
    if (out.exit) ctx.sound(ctx.E - 0.45, "caida", 0.6);
  },
  draw(scene, box, kit) {
    const { tl, rnd, U } = kit;
    const { nodes } = kit.words(box, scene, scene.poster.words);
    if (scene.exit !== "derrumbe") return;
    const chars = nodes.flatMap((node) => [...node.querySelectorAll(".char")]);
    const plates = nodes.flatMap((node) => [...node.querySelectorAll(".plate")]);
    chars.forEach((node) => tl.to(node, { x: rnd(-190, 190) * U, y: rnd(700, 1250) * U, rotation: rnd(-160, 160), duration: 0.5, ease: "power2.in" }, scene.end - 0.52 + rnd(0, 0.1)));
    plates.forEach((node) => tl.to(node, { y: 1300 * U, rotation: 20, duration: 0.46, ease: "power2.in" }, scene.end - 0.46));
  },
});
