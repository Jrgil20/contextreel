import fs from "node:fs";
import path from "node:path";

/** One line per request to a voice or script provider. Inside the data folder, like the history. */
export function spendFile(runtime) {
  return path.join(runtime.dataDir, ".contextreel", "gastos.jsonl");
}

const count = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.round(Number(value)) : 0);

/** Price per thousand characters or million tokens. Prices change and depend on the plan, so only the user sets them. */
function price(runtime, key) {
  const raw = String(runtime.env?.[key] ?? "").trim();
  const value = Number(raw);
  return raw && Number.isFinite(value) && value >= 0 ? value : null;
}

/** `null` means unknown: an amount that cannot be calculated is never written as zero. */
function dollars(runtime, entry) {
  if (entry.local) return 0;
  if (entry.kind === "voz") {
    const rate = price(runtime, "CONTEXTREEL_PRICE_VOICE_1K_CHARS");
    return rate === null ? null : (entry.chars / 1000) * rate;
  }
  const input = price(runtime, "CONTEXTREEL_PRICE_LLM_1M_INPUT");
  const output = price(runtime, "CONTEXTREEL_PRICE_LLM_1M_OUTPUT");
  if (input === null || output === null || !entry.inputTokens) return null;
  return (entry.inputTokens * input + entry.outputTokens * output) / 1e6;
}

/** Never stores keys, texts or addresses. A ledger that cannot be written must not stop a video. */
export function recordSpend(runtime, raw, now = new Date()) {
  const entry = {
    at: now.toISOString(),
    project: String(raw.project || ""),
    kind: raw.kind === "guion" ? "guion" : "voz",
    provider: String(raw.provider || "").slice(0, 60),
    model: String(raw.model || "").slice(0, 80),
    local: Boolean(raw.local),
    ok: raw.ok !== false,
    chars: count(raw.chars),
    inputTokens: count(raw.inputTokens),
    outputTokens: count(raw.outputTokens),
  };
  const usd = dollars(runtime, entry);
  entry.usd = usd === null ? null : Number(usd.toFixed(6));
  try {
    fs.mkdirSync(path.dirname(spendFile(runtime)), { recursive: true });
    fs.appendFileSync(spendFile(runtime), `${JSON.stringify(entry)}\n`, "utf8");
  } catch {
    // Accounting is secondary to the video.
  }
  return entry;
}

export function readSpend(runtime) {
  let text = "";
  try {
    text = fs.readFileSync(spendFile(runtime), "utf8");
  } catch {
    return [];
  }
  return text.split("\n").flatMap((line) => {
    try {
      const entry = JSON.parse(line);
      return entry && typeof entry === "object" && entry.provider ? [entry] : [];
    } catch {
      return [];
    }
  });
}

/** Totals per project and provider. `unpriced` counts the requests whose amount is unknown. */
export function summarizeSpend(entries) {
  const rows = new Map();
  for (const entry of entries) {
    const key = JSON.stringify([entry.project, entry.kind, entry.provider, entry.model]);
    const row = rows.get(key) || { project: entry.project, kind: entry.kind, provider: entry.provider, model: entry.model, requests: 0, failed: 0, chars: 0, inputTokens: 0, outputTokens: 0, usd: 0, unpriced: 0 };
    row.requests += 1;
    row.failed += entry.ok ? 0 : 1;
    for (const field of ["chars", "inputTokens", "outputTokens"]) row[field] += entry[field] || 0;
    if (typeof entry.usd === "number") row.usd = Number((row.usd + entry.usd).toFixed(6));
    else row.unpriced += 1;
    rows.set(key, row);
  }
  return [...rows.values()];
}
