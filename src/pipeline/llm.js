import { setTimeout as delay } from "node:timers/promises";
import { MOTION_IDS, THEME_IDS, VIDEO_TYPE_IDS } from "./options.js";
import { readCappedBody, readErrorDetail, readLimit, remoteError } from "./http.js";

const MAX_CONTENT_BYTES = 100 * 1024;

function extractJsonObject(text) {
  let source = String(text || "");
  if (Buffer.byteLength(source) > MAX_CONTENT_BYTES) throw new Error("El contenido del LLM supera el límite de 100 KiB.");
  const startFence = source.indexOf("```");
  if (startFence >= 0) {
    const endFence = source.indexOf("```", startFence + 3);
    if (endFence >= 0) source = source.slice(startFence + 3, endFence);
  }
  const start = source.indexOf("{");
  if (start < 0) throw new Error("La respuesta del LLM no contiene JSON.");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        const candidate = source.slice(start, i + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          // SyntaxError may quote untrusted fragments in the event log.
          throw new Error("El JSON del LLM no es válido.");
        }
      }
    }
  }
  throw new Error("El JSON del LLM está incompleto.");
}

export function buildLlmMessages(brief, format) {
  const languageName = brief.language === "en" ? "inglés" : "español";
  const system = [
    "Eres guionista de videos cortos verticales y horizontales para redes.",
    "Devuelves EXCLUSIVAMENTE un objeto JSON válido, sin markdown, sin comentarios y sin texto fuera del JSON.",
    "El guion debe ser fiel al contexto dado: no inventes datos, cifras ni promesas que no aparezcan en el brief.",
    "Cada escena se lee en voz alta y se muestra en pantalla; la voz (voice) también es el subtítulo, así que debe ser natural, breve y caber en un recuadro.",
    "El video debe entenderse incluso en silencio: el titular de cada escena carga la idea principal.",
  ].join(" ");
  const pointCount = Math.max(2, (brief.keyPoints || []).length || 3);
  const themed = Boolean(brief.theme) && brief.theme !== "classic";
  const fixed = (value, names) => (value && value !== "auto" ? [value] : names);
  const art = {
    instruccion: 'Analiza la intención del texto antes de escribir y añade al JSON un campo "art": { videoType, theme, motionProfile } con la combinación que mejor le sirva. Escribe el guion en la forma de ese tipo de video.',
    videoType: {
      opciones: fixed(brief.videoType, VIDEO_TYPE_IDS),
      "product-launch": "Lanzamiento o demo técnica. Frases cortas y directas; acciones concretas.",
      "storytelling-personal": "Reflexión, cierre de año o historia propia. Primera persona, pausas, sin listas ni consejos ni tono de venta. El cierre se despide; no pide nada.",
      "explainer-breakdown": "Tutorial, explicación o comparativa. Un paso o una idea por escena, en orden.",
      "editorial-essay": "Opinión o análisis. Una tesis, argumentos y una conclusión sobria.",
    },
    theme: { opciones: fixed(brief.theme, THEME_IDS) },
    motionProfile: { opciones: fixed(brief.motionProfile, MOTION_IDS.filter((id) => id !== "theme")), snappy: "cortes secos", "smooth-editorial": "revelados suaves", "terminal-rigid": "mecanografía y ejes rectos" },
  };
  const userPayload = {
    tarea: "Escribe el guion escena por escena y devuelve JSON con la forma exacta { title, scenes: [{ role, kicker, headline, body, voice }] }.",
    idioma: languageName,
    publico: brief.audience,
    objetivo: brief.goal,
    tono: brief.tone,
    duracion_objetivo_segundos: brief.duration,
    tema: brief.title,
    idea_central: brief.bigIdea,
    puntos_clave: brief.keyPoints,
    contexto_extra: brief.context,
    llamada_a_la_accion: brief.cta,
    marca: { nombre: brief.brand.name, handle: brief.brand.handle },
    ajuste_creativo: brief.adjustment || null,
    formato: { id: format.id, ancho: format.width, alto: format.height },
    ...(themed ? { direccion_de_arte: art } : {}),
    reglas: {
      escenas: `Una escena role="hook" al inicio, ${Math.min(5, pointCount)} escenas role="point" en el medio (una por punto clave, en orden) y una escena role="cta" al final. Total: ${Math.min(5, pointCount) + 2} escenas.`,
      voice: `Locución en ${languageName}: entre 5 y ${Math.max(8, format.voiceMaxWords - 2)} palabras por escena, máximo ${format.voiceMaxChars - 6} caracteres, sin acotaciones ni emojis. El hook debe captar atención y mencionar el tema; cada punto desarrolla una idea del brief; el CTA invita a la acción indicada.`,
      headline: `Titular en pantalla en ${languageName}, máximo ${Math.max(24, format.headlineMax - 4)} caracteres, sin punto final, con gancho y sin repetir literalmente la locución.`,
      body: `Texto de apoyo opcional, máximo ${Math.max(48, format.bodyMax - 8)} caracteres. Aporta contexto sin repetir la voz. Puede ser "" en escenas de punto si el titular basta.`,
      kicker: `Etiqueta corta en mayúsculas o título breve, máximo ${Math.max(14, format.kickerMax - 2)} caracteres. En puntos usa "Punto 01", "Punto 02", etc.`,
      tono: "Respeta el tono pedido y el ajuste creativo si existe.",
    },
  };
  return [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(userPayload) },
  ];
}

async function callChatCompletions(runtime, messages, fetchImpl, signal, maxTokens) {
  const { baseUrl, apiKey, model } = runtime.llm;
  const maxBytes = readLimit(runtime, "CONTEXTREEL_LLM_MAX_BYTES", 256 * 1024, 1024 * 1024);
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const body = {
    model,
    messages,
    temperature: 0.65,
    max_tokens: maxTokens,
    response_format: { type: "json_object" },
  };
  signal.throwIfAborted();
  const res = await fetchImpl(`${baseUrl}/chat/completions`, {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    runtime.onSpend?.({ kind: "guion", provider: runtime.llm.label, model, ok: false });
    const text = await readErrorDetail(runtime, res, signal);
    const error = new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 220)}` : ""}`);
    error.status = res.status;
    throw error;
  }
  let data;
  try {
    const bytes = await readCappedBody(res, maxBytes, signal);
    try {
      data = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new Error("El LLM no devolvió una respuesta JSON válida.");
    }
  } finally {
    // Answered with status 200, so it may be billed even if it cannot be used.
    runtime.onSpend?.({ kind: "guion", provider: runtime.llm.label, model, inputTokens: data?.usage?.prompt_tokens, outputTokens: data?.usage?.completion_tokens });
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content) throw new Error("El LLM devolvió una respuesta vacía.");
  return content;
}

export async function requestLlmPlan(runtime, brief, format, { fetchImpl = fetch, onEvent, signal, retryDelayMs = 1500 } = {}) {
  const timeout = AbortSignal.timeout(60000);
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const maxTokens = readLimit(runtime, "CONTEXTREEL_LLM_MAX_TOKENS", 2048, 8192);
  const baseMessages = buildLlmMessages(brief, format);
  let messages = baseMessages;
  let retried = false;
  // Reserve one equally bounded completion for a possible JSON correction.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let content;
    try {
      const ask = () => callChatCompletions(runtime, messages, fetchImpl, deadline, maxTokens);
      content = await ask().catch(async (error) => {
        // A busy server often answers a moment later. Anything else would fail the same way again.
        if (retried || !(error.status === 429 || error.status >= 500)) throw error;
        retried = true;
        await delay(retryDelayMs, undefined, { signal: deadline });
        return ask();
      });
    } catch (error) {
      // Network/auth/quota errors are not fixed by retrying with a different prompt.
      throw remoteError(runtime, error);
    }
    try {
      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.scenes)) {
        throw new Error("El JSON del LLM no tiene la lista 'scenes'.");
      }
      return { ...parsed, _model: runtime.llm.model };
    } catch (error) {
      if (attempt === 1 || Buffer.byteLength(content) > MAX_CONTENT_BYTES) throw error;
      deadline.throwIfAborted();
      if (typeof onEvent === "function") {
        onEvent({
          type: "info",
          message: `Respuesta del LLM inválida (${error.message}); se solicita una corrección automática.`,
        });
      }
      messages = [
        ...baseMessages,
        { role: "assistant", content: "[Respuesta anterior omitida por formato incorrecto]" },
        {
          role: "user",
          content:
            "Tu respuesta anterior no es JSON válido según el esquema pedido (objeto con 'title' y 'scenes'). " +
            "Devuelve únicamente el objeto JSON corregido, sin markdown ni texto adicional.",
        },
      ];
    }
  }
}

export { extractJsonObject };
