/** Rectangles that a scene uses on screen, in absolute coordinates. */
export function contentBoxes(scene) {
  const boxes = [];
  const add = (name, box) => box && Number.isFinite(box.x + box.y + box.w + box.h) && boxes.push({ name, x: box.x, y: box.y, w: box.w, h: box.h });
  for (const word of scene.poster?.words || []) add("titular", { x: word.x, y: word.y + word.base - word.cap, w: word.w, h: word.cap });
  const text = (name, spec) => spec?.lines?.forEach((line) => add(name, { x: line.x, y: line.y, w: 1, h: spec.size }));
  for (const key of ["term", "code", "card", "deck", "search", "box"]) if (!Array.isArray(scene[key])) add(key, scene[key]);
  for (const tile of scene.tiles || []) add("casilla", tile);
  for (const node of scene.nodes || []) node.w ? add("nodo", node) : text("paso", node.text);
  for (const row of [...(scene.rows || []), ...(scene.checks || [])]) text("línea", row.text);
  for (const side of scene.sides || []) text("mitad", side.text);
  for (const line of scene.snippet || []) add("código", { x: line.x, y: line.y, w: 1, h: line.size });
  text("cifra", scene.figure);
  return boxes;
}

/** `subtitle_integrity`: the subtitle box never covers a card, a word or any other content. */
export function checkCaptions({ scenes, H }) {
  const findings = [];
  for (const scene of scenes) {
    if (!scene.captions) continue;
    const { box } = scene.captions;
    const width = Math.max(...scene.captions.chunks.map((chunk) => chunk.width));
    const hit = (scene.occupied || []).find((item) => item.x < box.x + width - 1 && item.x + item.w > box.x + 1 && item.y < box.y + box.h - 1 && item.y + item.h > box.y + 1);
    if (hit) findings.push({ severity: "error", code: "caption_overlap", message: `Los subtítulos de ${scene.id} pisan un elemento de la escena (${hit.name}).`, selector: `#scene-${scene.id}`, time: scene.start });
    if (box.y + box.h > H) findings.push({ severity: "error", code: "caption_outside", message: `Los subtítulos de ${scene.id} salen de la pantalla.`, selector: `#scene-${scene.id}`, time: scene.start });
  }
  return findings;
}
