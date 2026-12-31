import { clean, defineScene, fragments, readItems } from "./define.js";

/** CardDeckScene: each card lands in front and pushes the previous ones back in depth. */
export default defineScene({
  id: "card-deck",
  composition: "cards",
  kind: "body",
  seconds: 2.5,
  moods: { technical: 0.4, editorial: 0.5, hype: 0.9, minimal: 0.7 },
  sanitize: (raw) => ({ label: clean(raw.label, 24), items: readItems(raw.items, { min: 2, max: 5, chars: 44, name: "card-deck" }) }),
  derive(scene) {
    const parts = fragments(scene.body, { min: 2, max: 4, chars: 40 }) || fragments(scene.voice, { min: 2, max: 4, chars: 40 });
    return parts && { label: "", items: parts.map((text) => ({ text })) };
  },
  reads: (visual) => visual.items.map((item) => item.text).join(" "),
  plan(ctx, out) {
    const { type, unit: U, visual } = ctx;
    const [head, body] = ctx.split(0.27);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    const n = visual.items.length;
    const lift = 30 * U;
    const w = Math.min(body.w, 760 * U);
    const h = Math.min(body.h - lift * (n - 1), 400 * U);
    const card = { x: body.x + (ctx.theme.typography.align === "center" || ctx.portrait ? (body.w - w) / 2 : 0), y: body.y + lift * (n - 1), w, h };
    const pad = 40 * U;
    const times = ctx.itemTimes(visual.items.map((item) => item.text));
    out.deck = { ...card, lift };
    out.cards = visual.items.map((item, i) => {
      ctx.sound(times[i] - 0.08, "paso", 0.5);
      ctx.sound(times[i] + 0.12, "toque", 0.8);
      const tag = item.tag || visual.label;
      return {
        at: times[i],
        tag: type.text(`${tag ? `${tag} · ` : ""}${i + 1}/${n}`, { x: pad, y: pad * 0.85, w: w - pad * 2, h: 30 * U }, "mono", { max: 24 * U, maxLines: 1 }),
        text: type.text(item.text, { x: pad, y: pad + 40 * U, w: w - pad * 2, h: h - pad * 2 - 40 * U }, "display", { max: 88 * U * (ctx.theme.typography.layout === "poster" ? 1.3 : 1), maxLines: 4, valign: "bottom" }),
      };
    });
  },
  draw(scene, box, kit) {
    const { el, from, tl, H, spring } = kit;
    const tone = scene.tone;
    const deck = scene.deck;
    kit.words(box, scene, scene.poster.words);
    // Cards cover each other on purpose; only the front one is meant to be read.
    const stage = el(box, "full");
    stage.setAttribute("data-layout-allow-overlap", "");
    stage.setAttribute("data-layout-allow-occlusion", "");
    scene.cards.forEach((card, i) => {
      const front = i % 2 === 1;
      const node = kit.panel(stage, scene, deck, { fill: front ? tone.hot : tone.surface, plain: true });
      node.style.transformOrigin = "50% 0";
      node.style.zIndex = i;
      const tag = kit.text(node, card.tag, front ? tone.hotInk : tone.muted);
      const text = kit.text(node, card.text, front ? tone.hotInk : tone.fg);
      tl.set(node, { y: H }, 0);
      from(node, { y: H - deck.y, scale: 1.06, rotation: (front ? 5 : -5) * kit.M.energy }, { y: 0, scale: 1, rotation: 0, duration: spring.duration, ease: spring.ease }, card.at);
      const later = scene.cards.slice(i + 1);
      later.forEach((next, k) => {
        tl.to(node, { y: -deck.lift * (k + 1), scale: 1 - 0.055 * (k + 1), duration: spring.duration * 0.8, ease: "power3.out", overwrite: false }, Math.max(next.at, card.at + spring.duration));
      });
      if (later.length) tl.set([tag, text], { opacity: 0 }, Math.max(later[0].at, card.at + spring.duration) + 0.3);
    });
  },
});
