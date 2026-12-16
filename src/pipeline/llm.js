function extractJsonObject(text) {
  let source = String(text || "").replace(/^\uFEFF/, "").trim();
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) source = fenced[1].trim();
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
        return JSON.parse(candidate);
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

async function callChatCompletions(runtime, messages, fetchImpl) {
  const { baseUrl, apiKey, model } = runtime.llm;
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const body = {
    model,
    messages,
    temperature: 0.65,
    response_format: { type: "json_object" },
  };
  const res = await fetchImpl(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const error = new Error(`HTTP ${res.status}${text ? `: ${text.replace(/\s+/g, " ").slice(0, 220)}` : ""}`);
    error.status = res.status;
    throw error;
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error("El LLM devolvió una respuesta vacía.");
  return content;
}

export async function requestLlmPlan(runtime, brief, format, { fetchImpl = fetch, onEvent } = {}) {
  const baseMessages = buildLlmMessages(brief, format);
  let messages = baseMessages;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let content;
    try {
      content = await callChatCompletions(runtime, messages, fetchImpl);
    } catch (error) {
      // Network/auth/quota errors are not fixed by retrying with a different prompt.
      throw error;
    }
    try {
      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.scenes)) {
        throw new Error("El JSON del LLM no tiene la lista 'scenes'.");
      }
      return { ...parsed, _model: runtime.llm.model };
    } catch (error) {
      lastError = error;
      if (typeof onEvent === "function") {
        onEvent({
          type: "info",
          message: `Respuesta del LLM inválida (${error.message}); se solicita una corrección automática.`,
        });
      }
      messages = [
        ...baseMessages,
        { role: "assistant", content: String(content || "").slice(0, 6000) },
        {
          role: "user",
          content:
            "Tu respuesta anterior no es JSON válido según el esquema pedido (objeto con 'title' y 'scenes'). " +
            "Devuelve únicamente el objeto JSON corregido, sin markdown ni texto adicional.",
        },
      ];
    }
  }
  throw lastError || new Error("No se pudo obtener un guion JSON válido del LLM.");
}

export { extractJsonObject };
