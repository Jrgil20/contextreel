export function readLimit(runtime, key, defaultValue, max) {
  const raw = String(runtime.env?.[key] ?? "").trim();
  if (!raw) return defaultValue;
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new Error(`${key} debe ser un entero entre 1 y ${max}.`);
  }
  return value;
}

export function redactSecrets(runtime, message) {
  let text = String(message || "");
  const keys = [
    runtime.llm?.apiKey,
    runtime.env?.CONTEXTREEL_LLM_API_KEY,
    runtime.env?.ELEVENLABS_API_KEY,
    runtime.env?.OPENAI_API_KEY,
    runtime.env?.DEEPSEEK_API_KEY,
    runtime.env?.OPENROUTER_API_KEY,
  ];
  // HTTP clients trim header values, so a server may echo the key without its outer spaces.
  const variants = new Set(keys.flatMap((key) => [String(key || ""), String(key || "").trim()]));
  for (const key of [...variants].filter((key) => key.trim()).sort((a, b) => b.length - a.length)) {
    text = text.replaceAll(key, "[oculto]");
  }
  return text.replace(/(?<![a-z0-9])sk[-_][a-z0-9._-]+/gi, "[oculto]");
}

// Treat transport errors as untrusted too: some clients echo headers in their messages.
export function remoteError(runtime, error) {
  const clean = new Error(redactSecrets(runtime, error.message || error));
  clean.name = error.name || "Error";
  if (error.status) clean.status = error.status;
  return clean;
}

export function cancelBody(response) {
  Promise.resolve(response.body?.cancel?.()).catch(() => {});
}

export class BodyLimitError extends Error {}

/** Read at most `maxBytes`. Beyond that it throws, or keeps the start when `truncate` is set. */
export async function readCappedBody(response, maxBytes, signal, { truncate = false } = {}) {
  const tooLarge = () => new BodyLimitError(`La respuesta HTTP ${response.status} supera el límite de ${maxBytes} bytes.`);
  if (signal.aborted || (!truncate && Number(response.headers?.get?.("content-length")) > maxBytes)) {
    cancelBody(response);
    signal.throwIfAborted();
    throw tooLarge();
  }
  // Lightweight fetch adapters may only expose a materialized body.
  if (!response.body) {
    let data;
    if (response.arrayBuffer) data = await response.arrayBuffer();
    else if (response.text) data = await response.text();
    else data = JSON.stringify(await response.json());
    signal.throwIfAborted();
    if (Buffer.byteLength(data) > maxBytes && !truncate) throw tooLarge();
    return Buffer.from(data).subarray(0, maxBytes);
  }
  const reader = response.body.getReader();
  const cancel = () => Promise.resolve(reader.cancel()).catch(() => {});
  signal.addEventListener("abort", cancel, { once: true });
  let bytes = 0;
  let buffer = Buffer.alloc(0);
  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      const next = bytes + value.byteLength;
      if (next > maxBytes) {
        cancel();
        if (!truncate) throw tooLarge();
        return Buffer.concat([buffer.subarray(0, bytes), value.subarray(0, maxBytes - bytes)]);
      }
      // Keep memory bounded even for streams with many tiny chunks.
      if (next > buffer.length) {
        const grown = Buffer.allocUnsafe(Math.min(maxBytes, Math.max(next, 4096, buffer.length * 2)));
        buffer.copy(grown, 0, 0, bytes);
        buffer = grown;
      }
      buffer.set(value, bytes);
      bytes = next;
    }
    return buffer.subarray(0, bytes);
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function readErrorDetail(runtime, response, signal) {
  let cap;
  try {
    cap = readLimit(runtime, "CONTEXTREEL_HTTP_ERROR_MAX_BYTES", 4096, 65536);
  } catch (error) {
    cancelBody(response);
    throw error;
  }
  const bytes = await readCappedBody(response, cap, signal, { truncate: true });
  let text = redactSecrets(runtime, bytes.toString("utf8"));
  // The cap may split a key, which no longer matches: after hiding whole keys, drop the end.
  if (bytes.length === cap) text = text.slice(0, -256);
  return text.replace(/\s+/g, " ").trim();
}
