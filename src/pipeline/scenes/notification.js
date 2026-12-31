import { clean, defineScene } from "./define.js";

const KINDS = ["message", "alert", "error"];

/** NotificationHook: a system notice that lands on screen with the headline inside. */
export default defineScene({
  id: "notification",
  composition: "notice",
  kind: "hook",
  seconds: 2.5,
  moods: { technical: 0.8, editorial: 0.4, hype: 0.7, minimal: 0.8 },
  sanitize: (raw) => ({ kind: KINDS.includes(raw.kind) ? raw.kind : "message", app: clean(raw.app, 24), time: clean(raw.time, 14), text: clean(raw.text, 90) }),
  derive: (scene, { brand, es }) => ({ kind: "message", app: clean(brand, 24), time: es ? "ahora" : "now", text: clean(scene.body, 90) }),
  plan(ctx, out) {
    const { main, unit: U, type, visual } = ctx;
    const pad = 38 * U;
    const w = Math.min(main.w, 860 * U);
    const x = main.x + (main.w - w) / 2;
    const headH = 62 * U;
    const inner = { x: x + pad, w: w - pad * 2 };
    const bodyMax = visual.text ? main.h * 0.24 : 0;
    const titleBox = { ...inner, y: 0, h: main.h - pad * 2.4 - headH - bodyMax - 60 * U };
    const title = ctx.headline(titleBox, { poster: false, align: "left", valign: "top", maxSize: Math.min(ctx.W, ctx.H) * 0.125 });
    const text = visual.text ? type.text(visual.text, { ...inner, y: 0, h: bodyMax }, "body", { max: 34 * U, maxLines: 4 }) : null;
    const h = pad * 2 + headH + 22 * U + title.height + (text ? 34 * U + text.height : 0);
    const y = main.y + (main.h - h) * (ctx.portrait ? 0.42 : 0.5);
    const down = (list, dy) => list.map((item) => ({ ...item, y: item.y + dy }));
    out.card = { x, y, w, h };
    out.head = { x: inner.x, y: y + pad, w: inner.w, h: headH };
    out.poster = { ...title, words: down(title.words, y + pad + headH + 22 * U) };
    if (text) out.text = { ...text, lines: down(text.lines, y + pad + headH + 22 * U + title.height + 34 * U) };
    out.notice = { kind: visual.kind, app: visual.app || ctx.brand, time: visual.time, size: type.line(visual.app || ctx.brand, inner.w * 0.55, 28 * U, "body") };
    ctx.sound(ctx.S + 0.05, "campana", 1);
    ctx.hits(out.poster.words, 0.25);
  },
  draw(scene, box, kit) {
    const { el, from, U, T, spring } = kit;
    const tone = scene.tone;
    const { card, head, notice } = scene;
    const color = { message: tone.hot, alert: tone.pop, error: tone.negative }[notice.kind];
    const stage = el(box, "full");
    // Older notices piled behind give depth without inventing content.
    [2, 1].forEach((k) => {
      const back = { x: card.x + 26 * U * k, y: card.y + card.h - 40 * U, w: card.w - 52 * U * k, h: 40 * U + 20 * U * k };
      const node = kit.ignore(kit.panel(stage, scene, back, { fill: k === 2 ? tone.bg : tone.soft, plain: true }));
      from(node, { y: -60 * U * k }, { y: 0, duration: spring.duration, ease: spring.ease }, scene.start + 0.12);
    });
    const front = el(stage, "full");
    kit.panel(front, scene, card, { plain: true });
    const icon = el(front, "iconbox", { left: head.x, top: head.y, width: head.h, height: head.h, borderRadius: Math.min(head.h * 0.26, T.shape.radius * U), background: color });
    const mark = { message: "M4 5h16v11H9l-5 4z", alert: "M12 3l10 17H2zM12 9v5M12 17v.5", error: "M6 6l12 12M18 6L6 18" }[notice.kind];
    kit.svg(icon, "0 0 24 24", { width: head.h * 0.58, height: head.h * 0.58 }, [["path", { d: mark, fill: "none", stroke: notice.kind === "message" ? tone.hotInk : tone.bg, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }]]);
    const line = { top: head.y, height: head.h, lineHeight: `${head.h}px` };
    el(front, "f-body tag", { ...line, left: head.x + head.h + 20 * U, fontSize: notice.size, color: tone.fg }, notice.app);
    if (notice.time) el(front, "f-body tag", { ...line, right: kit.W - head.x - head.w, fontSize: 24 * U, color: tone.muted }, notice.time);
    if (scene.text) kit.text(front, scene.text, tone.muted);
    from(stage, scene.index ? { y: -card.y - card.h } : { y: -70 * U }, { y: 0, duration: spring.duration, ease: spring.ease, immediateRender: scene.index === 0 }, scene.start);
    kit.words(front, scene, scene.poster.words);
    kit.shake(scene.start + 0.2, 10);
  },
});
