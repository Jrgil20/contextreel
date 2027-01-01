const $ = (id) => document.getElementById(id);

const STAGES = ["contexto", "guion", "voz", "composicion", "render", "verificacion"];
const STAGE_LABELS = {
  contexto: "Contexto",
  guion: "Guion",
  voz: "Voz",
  composicion: "Composición",
  render: "Render",
  verificacion: "Verificación",
  listo: "Listo",
  error: "Error",
  cola: "En cola",
};
const ROLE_LABELS = { hook: "Gancho", point: "Punto", section: "Escena", cta: "Cierre" };
const TONE_LABELS = { cercano: "Cercano", energico: "Enérgico", didactico: "Didáctico", profesional: "Profesional" };
const THEME_LABELS = { auto: "Automático (cambia en cada video)", "brutalist-signal": "Brutalist Signal", "linear-dark": "Linear Dark", "swiss-editorial": "Swiss Editorial", "terminal-noir": "Terminal Noir", "kinetic-minimal": "Kinetic Minimal", "blueprint-tech": "Blueprint Tech" };
const CLASSIC_LABELS = { nocturno: "Clásico · Nocturno", papel: "Clásico · Papel", menta: "Clásico · Menta", coral: "Clásico · Coral" };
const MOOD_LABELS = { auto: "Automático", technical: "Técnico", editorial: "Editorial", hype: "Enérgico", minimal: "Minimalista" };
const TYPE_LABELS = { auto: "Automático (según el texto)", "product-launch": "Lanzamiento o demo", "storytelling-personal": "Historia personal", "explainer-breakdown": "Explicación o comparativa", "editorial-essay": "Opinión o ensayo" };
const MOTION_LABELS = { auto: "Automático", snappy: "Cortes secos", "smooth-editorial": "Revelados suaves", "terminal-rigid": "Mecanografía", theme: "El del estilo" };
const CTA_LABELS = { auto: "Automático", "search-bar": "Barra de búsqueda", "repo-card": "Tarjeta de repositorio", "command-copy": "Comando para copiar", "minimal-handle": "Usuario o dirección" };
const VOICE_OPTIONS = {
  es: [
    { value: "auto", label: "Automática (Dora)" },
    { value: "ef_dora", label: "Dora · español femenina" },
  ],
  en: [
    { value: "auto", label: "Automática (Heart)" },
    { value: "af_heart", label: "Heart · inglés femenina" },
    { value: "af_nova", label: "Nova · inglés femenina" },
    { value: "am_adam", label: "Adam · inglés masculina" },
    { value: "am_michael", label: "Michael · inglés masculina" },
  ],
};

const ui = {
  status: null,
  activeES: null,
  activeProjectId: null,
  busy: false,
  finished: false,
  hasResult: false,
  liveIterations: [],
  logCount: 0,
  currentStage: "contexto",
  lastStage: "contexto",
  toastTimer: null,
  history: [],
  pollingTimer: null,
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatNumber(value, digits = 1) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : "0.0";
}

function formatClock(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function formatDate(iso) {
  try {
    return new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  } catch {
    return "";
  }
}

function showToast(message, isError = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = `toast${isError ? " error" : ""}`;
  toast.hidden = false;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3800);
}

/* ------------------------------------------------------------------ Status + form */

/** Name of a renderer as shown to the user. */
function rendererName(renderer, version = "") {
  return renderer === "browser" ? "navegador local (respaldo)" : `HyperFrames ${version}`.trim();
}

function renderStatusChips(status) {
  const caps = status.capabilities;
  const chips = [];
  const engine = caps.engine || {};
  chips.push({
    cls: engine.ready ? "ok" : "warn",
    text: engine.ready ? `Motor listo · ${rendererName(engine.renderer, engine.hyperframesVersion || "")}` : "Motor incompleto · ejecuta pnpm run doctor",
    title: engine.ready
      ? `${rendererName(engine.renderer, engine.hyperframesVersion || "")} + FFmpeg (${engine.ffmpeg || "ffmpeg"})`
      : "Falta un motor de render, FFmpeg o FFprobe. Ejecuta `pnpm run doctor` para ver el detalle.",
  });
  const voiceNames = {
    elevenlabs: "Voz: ElevenLabs (API key)",
    kokoro: "Voz: Kokoro local",
    sapi: "Voz: Windows SAPI",
    silent: "Voz: sin locución",
  };
  chips.push({
    cls: caps.tts.selected === "silent" ? "warn" : "accent",
    text: voiceNames[caps.tts.selected] || `Voz: ${caps.tts.selected}`,
    title: caps.tts.selectionReason || "Motor de voz seleccionado automáticamente.",
  });
  chips.push({
    cls: caps.llm.configured ? "ok" : "off",
    text: caps.llm.configured ? `Guion: ${caps.llm.model || "LLM"}` : "Guion: compositor local",
    title: caps.llm.configured
      ? `Guion con LLM compatible con OpenAI (${caps.llm.label}).`
      : "Sin API keys: el compositor local convierte tu contexto en escenas sin salir de tu máquina.",
  });
  $("statusChips").innerHTML = chips
    .map((chip) => `<span class="chip ${chip.cls}" title="${esc(chip.title)}">${esc(chip.text)}</span>`)
    .join("");
  $("footVersion").textContent = `v${status.version}`;
}

function fillSelect(select, options, value) {
  const list = [...options];
  const wanted = value === undefined || value === null ? "" : String(value);
  if (wanted && !list.some((option) => String(option.value) === wanted)) {
    list.push({ value: wanted, label: wanted });
  }
  select.innerHTML = list
    .map((option) => `<option value="${esc(option.value)}">${esc(option.label)}</option>`)
    .join("");
  select.value = wanted || String(list[0]?.value ?? "");
}

function updateVoiceOptions(preferred = "auto") {
  const language = $("language").value === "en" ? "en" : "es";
  const options = VOICE_OPTIONS[language];
  const wanted = options.some((option) => option.value === preferred) ? preferred : "auto";
  fillSelect($("voice"), options, wanted);
  const selectedProvider = ui.status?.capabilities?.tts?.selected;
  $("voice").title =
    selectedProvider === "elevenlabs"
      ? "ElevenLabs usa el voice ID configurado en .env (ELEVENLABS_VOICE_ID); la voz elegida aquí aplica al motor local Kokoro."
      : "Voz Kokoro local. Con ElevenLabs configurado se usa el voice ID del .env.";
}

function selectedPreset() {
  const id = $("preset")?.value || "";
  const list = ui.status?.options?.presets || [];
  return list.find((item) => item.id === id) || null;
}

function populatePresetSelect(presets = [], value = "") {
  const select = $("preset");
  if (!select) return;
  const options = [
    `<option value="">Genérico (sin red específica)</option>`,
    ...presets.map((p) => {
      const badge = p.freshness?.stale ? `${p.quarter} · revisar` : p.quarter;
      const star = p.priority ? "★ " : "";
      return `<option value="${esc(p.id)}">${esc(`${star}${p.label} · ${badge}`)}</option>`;
    }),
  ];
  select.innerHTML = options.join("");
  select.value = value || "";
}

function renderSafeZonePreview(preset) {
  const preview = $("safeZonePreview");
  const stage = $("szStage");
  const cropLegend = $("szCropLegend");
  const toggle = $("safeZoneToggle");
  if (!preview || !stage || !toggle) return;
  if (!preset || !toggle.checked) {
    preview.hidden = true;
    stage.innerHTML = "";
    return;
  }
  preview.hidden = false;
  stage.className = `sz-stage ratio-${preset.baseFormat || "portrait"}`;
  const uiBlocks = (preset.overlayZones || [])
    .map((zone) => {
      const style = `top:${(zone.top * 100).toFixed(1)}%;left:${(zone.left * 100).toFixed(1)}%;width:${(zone.width * 100).toFixed(1)}%;height:${(zone.height * 100).toFixed(1)}%;`;
      return `<div class="sz-ui-zone" style="${style}" title="${esc(zone.label)}">${esc(zone.label)}</div>`;
    })
    .join("");
  const sz = preset.safeZone || { top: 0.08, right: 0.08, bottom: 0.12, left: 0.08 };
  const safeStyle = `top:${(sz.top * 100).toFixed(1)}%;right:${(sz.right * 100).toFixed(1)}%;bottom:${(sz.bottom * 100).toFixed(1)}%;left:${(sz.left * 100).toFixed(1)}%;`;
  const safeBox = `<div class="sz-safe-box" style="${safeStyle}"><span>Zona segura</span></div>`;
  const crop = preset.profileCrop4x5
    ? `<div class="sz-crop-band" style="top:${(preset.profileCrop4x5.topRatio * 100).toFixed(1)}%;bottom:${(preset.profileCrop4x5.bottomRatio * 100).toFixed(1)}%;" title="${esc(preset.profileCrop4x5.label || "Recorte 4:5")}"></div>`
    : "";
  if (cropLegend) cropLegend.hidden = !preset.profileCrop4x5;
  stage.innerHTML = `${uiBlocks}${crop}${safeBox}`;
}

function updatePresetUI({ syncFormat = false } = {}) {
  const preset = selectedPreset();
  const info = $("presetInfo");
  const badge = $("presetQuarterBadge");
  const meta = $("presetMeta");
  const note = $("presetNote");
  const warn = $("presetWarn");
  const extWrap = $("extendedDurationWrap");
  if (!info || !badge) return;
  if (!preset) {
    info.hidden = true;
    badge.hidden = true;
    $("format").disabled = false;
    renderSafeZonePreview(null);
    return;
  }
  if (syncFormat) {
    $("format").value = preset.baseFormat;
  }
  $("format").disabled = true;
  info.hidden = false;
  badge.hidden = false;
  const stale = Boolean(preset.freshness?.stale);
  badge.className = `preset-quarter-pill${stale ? " stale" : ""}`;
  badge.textContent = stale ? `${preset.quarter} · pendiente revisión` : `${preset.quarter} · vigente`;
  badge.title = preset.freshness?.label || `Spec ${preset.specId}`;

  const dr = preset.durationRange || {};
  const parts = [
    `${preset.aspectRatio}`,
    `Rec. ≤ ${dr.recommendedMax ?? "?"} s`,
    dr.standardMax ? `Estándar ≤ ${dr.standardMax} s` : null,
    dr.hardMax ? `Máx. ${dr.hardMax} s` : null,
    preset.autoplayMuted ? "Autoplay sin audio (gancho 0–2 s)" : null,
  ].filter(Boolean);
  meta.textContent = parts.join(" · ");
  note.textContent = preset.notes || "";

  const chosenDuration = Number($("duration").value) || 20;
  let warnMsg = "";
  if (dr.hardMax && chosenDuration > dr.hardMax) {
    warnMsg = `La duración elegida (${chosenDuration} s) supera el máximo permitido por ${preset.shortLabel || preset.label} (${dr.hardMax} s).`;
  } else if (dr.standardMax && chosenDuration > dr.standardMax) {
    warnMsg = dr.extendedNote || `Supera el límite estándar de ${dr.standardMax} s.`;
  } else if (dr.recommendedMax && chosenDuration > dr.recommendedMax) {
    warnMsg = `Supera la duración recomendada (${dr.recommendedMax} s) para ${preset.shortLabel || preset.label}.`;
  }
  if (warn) {
    warn.hidden = !warnMsg;
    warn.textContent = warnMsg;
  }
  if (extWrap) {
    extWrap.hidden = !(dr.allowExtended && dr.standardMax && chosenDuration > dr.standardMax);
  }
  renderSafeZonePreview(preset);
}

function updateColorInputs() {
  const enabled = $("useCustomColors").checked;
  $("brandBg").disabled = !enabled;
  $("brandAccent").disabled = !enabled;
}

function fillForm(brief = {}) {
  const source = brief || {};
  $("title").value = source.title || "";
  $("title").classList.remove("invalid");
  $("bigIdea").value = source.bigIdea || "";
  $("audience").value = source.audience || "";
  $("goal").value = source.goal || "";
  $("cta").value = source.cta || "";
  $("tone").value = TONE_LABELS[source.tone] ? source.tone : "cercano";
  fillSelect($("duration"), ui.status.options.durations.map((n) => ({ value: String(n), label: `${n} s` })), String(source.duration ?? 20));
  fillSelect($("format"), ui.status.options.formats.map((f) => ({ value: f.id, label: f.label })), source.format || "portrait");
  populatePresetSelect(ui.status.options.presets || [], source.preset || "");
  if ($("extendedDuration")) $("extendedDuration").checked = Boolean(source.extendedDuration);
  updatePresetUI({ syncFormat: Boolean(source.preset) });
  $("resolution").value = source.resolution === "1080p" ? "1080p" : "720p";
  const look = source.theme === "classic" ? `classic:${source.style}` : source.theme;
  $("style").value = [...$("style").options].some((option) => option.value === look) ? look : "auto";
  $("videoType").value = TYPE_LABELS[source.videoType] ? source.videoType : "auto";
  $("motionProfile").value = MOTION_LABELS[source.motionProfile] ? source.motionProfile : "auto";
  $("mood").value = MOOD_LABELS[source.mood] ? source.mood : "auto";
  $("ctaStyle").value = CTA_LABELS[source.ctaStyle] ? source.ctaStyle : "auto";
  $("language").value = source.language === "en" ? "en" : "es";
  updateVoiceOptions(source.voice || "auto");
  const points = Array.isArray(source.keyPoints) ? source.keyPoints : [];
  $("keyPoints").value = points.join("\n");
  $("context").value = source.context || "";
  const brand = source.brand || {};
  $("brandName").value = brand.name || "";
  $("handle").value = brand.handle || "";
  const usesCustom = Boolean(brand.background || brand.accent);
  $("useCustomColors").checked = usesCustom;
  $("brandBg").value = brand.background || "#0b1020";
  $("brandAccent").value = brand.accent || "#8b6cff";
  updateColorInputs();
  $("adjustment").value = source.adjustment || "";
  $("formError").hidden = true;
}

function readFormBrief() {
  const keyPoints = $("keyPoints").value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const useCustomColors = $("useCustomColors").checked;
  const brand = {
    name: $("brandName").value.trim(),
    handle: $("handle").value.trim(),
  };
  if (useCustomColors) {
    brand.background = $("brandBg").value;
    brand.accent = $("brandAccent").value;
    brand.useCustomColors = true;
  }
  return {
    title: $("title").value.trim(),
    bigIdea: $("bigIdea").value.trim(),
    audience: $("audience").value.trim(),
    goal: $("goal").value.trim(),
    tone: $("tone").value,
    language: $("language").value,
    keyPoints,
    context: $("context").value.trim(),
    cta: $("cta").value.trim(),
    format: $("format").value,
    preset: $("preset")?.value || null,
    extendedDuration: Boolean($("extendedDuration")?.checked),
    showSafeZones: false,
    duration: Number($("duration").value) || 20,
    ...readLook(),
    resolution: $("resolution").value,
    voice: $("voice").value,
    adjustment: $("adjustment").value.trim(),
    brand,
  };
}

function readLook() {
  const [theme, style = "auto"] = $("style").value.split(":");
  return { videoType: $("videoType").value, motionProfile: $("motionProfile").value, theme, style, mood: $("mood").value, ctaStyle: $("ctaStyle").value };
}

function setFormBusy(busy) {
  ui.busy = busy;
  $("createBtn").disabled = busy;
  $("createBtn").setAttribute("aria-busy", busy ? "true" : "false");
  $("createSpinner").hidden = !busy;
  $("createBtnLabel").textContent = busy ? "Generando video…" : ui.hasResult ? "Regenerar con estos cambios" : "Crear video";
}

function setBadge(text, cls = "") {
  const badge = $("jobBadge");
  if (!text) {
    badge.hidden = true;
    return;
  }
  badge.hidden = false;
  badge.className = `badge ${cls}`.trim();
  badge.textContent = text;
}

/* ------------------------------------------------------------------ Running state */

function showOnly(which) {
  $("emptyState").hidden = which !== "empty";
  $("runningState").hidden = which !== "running";
  $("resultState").hidden = which !== "result";
}

function appendLog(type, message) {
  if (!message) return;
  const log = $("eventLog");
  const line = document.createElement("div");
  line.className = `log-line ${type || "info"}`;
  const time = document.createElement("span");
  time.className = "log-time";
  time.textContent = new Date().toLocaleTimeString("es", { hour12: false });
  const text = document.createElement("span");
  text.className = "log-text";
  text.textContent = message;
  line.append(time, text);
  log.append(line);
  ui.logCount += 1;
  while (log.children.length > 180) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}

function resetRunningUI() {
  ui.liveIterations = [];
  ui.logCount = 0;
  ui.currentStage = "contexto";
  ui.lastStage = "contexto";
  $("eventLog").innerHTML = "";
  $("liveIterations").innerHTML = '<p class="live-empty">Las pasadas de control aparecerán aquí a medida que el estudio las ejecute.</p>';
  $("failureBox").hidden = true;
  $("failureMessage").textContent = "";
  $("progressStage").textContent = "Preparando…";
  $("progressPct").textContent = "0%";
  $("progressFill").style.width = "0%";
  $("progressBar").setAttribute("aria-valuenow", "0");
  $("progressMessage").textContent = "Iniciando…";
  for (const li of $("pipelineSteps").children) li.classList.remove("active", "done", "failed");
}

function setProgressUI(stage, progress, message) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
  const stageKey = stage || "contexto";
  $("progressStage").textContent = (STAGE_LABELS[stageKey] || stageKey).toUpperCase();
  $("progressPct").textContent = `${pct}%`;
  $("progressFill").style.width = `${pct}%`;
  $("progressBar").setAttribute("aria-valuenow", String(pct));
  if (message) $("progressMessage").textContent = message;
  if (stageKey !== "listo" && stageKey !== "error") {
    ui.currentStage = stageKey;
    ui.lastStage = stageKey;
  }
  const activeIndex = stageKey === "listo" ? STAGES.length : STAGES.indexOf(stageKey);
  for (const li of $("pipelineSteps").children) {
    const index = STAGES.indexOf(li.dataset.step);
    li.classList.remove("active", "done", "failed");
    if (stageKey === "listo") li.classList.add("done");
    else if (stageKey === "error") {
      if (index < STAGES.indexOf(ui.currentStage)) li.classList.add("done");
      if (li.dataset.step === ui.currentStage) li.classList.add("failed");
    } else if (activeIndex >= 0) {
      if (index < activeIndex) li.classList.add("done");
      else if (index === activeIndex) li.classList.add("active");
    }
  }
}

/* ------------------------------------------------------------------ Iteration rendering */

function iterationStatus(entry) {
  const changes = entry.changes || [];
  if (entry.passed && changes.length) return { cls: "ok", label: "Apta · con ajustes" };
  if (entry.passed) return { cls: "ok", label: entry.stage === "composicion" ? "Check limpio" : "Sin hallazgos" };
  if (changes.length) return { cls: "fix", label: "Correcciones aplicadas" };
  if (entry.accepted !== false) return { cls: "warn", label: "Avisos menores" };
  return { cls: "fail", label: "No superada" };
}

function iterationMeta(entry) {
  const m = entry.metrics || {};
  if (entry.stage === "guion") {
    return `Duración estimada ${formatNumber(m.estimatedDuration)} s · objetivo ${m.targetDuration ?? "?"} s (límite ${formatNumber(m.allowedDuration)} s) · ${m.sceneCount ?? "?"} escenas · ${m.wordCount ?? "?"} palabras.`;
  }
  if (entry.stage === "voz") {
    return `Duración real ${formatNumber(m.totalDuration)} s (límite ${formatNumber(m.allowedDuration)} s) · ${m.providerLabel || m.provider || "voz"} · ${m.voiceLabel || ""}.`;
  }
  if (entry.stage === "composicion") {
    return `${m.errors ?? 0} error(es), ${m.warnings ?? 0} aviso(s) · ${m.checker === "browser" ? "control básico" : "HyperFrames check"} en ${((Number(m.checkMs) || 0) / 1000).toFixed(1)} s (pasada ${m.attempt ?? "?"}).`;
  }
  return "";
}

function renderIterationCard(entry) {
  const status = iterationStatus(entry);
  const changes = entry.changes || [];
  const issues = entry.issues || [];
  const stageLabel = entry.stageLabel || STAGE_LABELS[entry.stage] || entry.stage;
  const meta = iterationMeta(entry);
  const changeHtml = changes.length
    ? `<ul class="change-list">${changes.map((change) => `<li class="change-item">${esc(change.detail || change.code)}</li>`).join("")}</ul>`
    : "";
  let issuesHtml = "";
  if (issues.length) {
    const open = changes.length === 0 ? " open" : "";
    const items = issues
      .slice(0, 12)
      .map((issue) => {
        const severity = issue.severity === "error" ? "error" : issue.severity === "warning" ? "warning" : "info";
        return `<li class="issue-item"><span class="sev ${severity}">${esc(severity)}</span><span><span class="issue-code">${esc(issue.section || "")}/${esc(issue.code || "")}</span> — ${esc(issue.message || "")}</span></li>`;
      })
      .join("");
    const extra = issues.length > 12 ? `<li class="issue-item">… y ${issues.length - 12} hallazgo(s) más.</li>` : "";
    issuesHtml = `<details class="issues"${open}><summary>${issues.length} hallazgo(s) detectado(s) por la comprobación</summary><ul class="issue-list">${items}${extra}</ul></details>`;
  }
  return `<div class="iter-card status-${status.cls}">
    <div class="iter-rail"><span class="iter-num">${esc(entry.n)}</span></div>
    <div class="iter-body">
      <div class="iter-head"><span class="iter-stage">${esc(stageLabel)}</span><span class="pill ${status.cls}">${esc(status.label)}</span></div>
      ${meta ? `<p class="iter-meta">${esc(meta)}</p>` : ""}
      ${changeHtml}
      ${issuesHtml}
    </div>
  </div>`;
}

function renderLiveIterations() {
  const container = $("liveIterations");
  if (!ui.liveIterations.length) {
    container.innerHTML = '<p class="live-empty">Las pasadas de control aparecerán aquí a medida que el estudio las ejecute.</p>';
    return;
  }
  container.innerHTML = ui.liveIterations.map(renderIterationCard).join("");
}

/* ------------------------------------------------------------------ Result rendering */

function qaBadgeInfo(project) {
  const summary = project.summary || {};
  if (summary.cleanCheck) return { cls: "", label: "QA sin hallazgos" };
  if (summary.checkPassed) return { cls: "warn", label: "QA con avisos menores" };
  return { cls: "fail", label: "QA con hallazgos" };
}

function renderSceneCard(scene) {
  const role = ROLE_LABELS[scene.role] || scene.role;
  const body = scene.body ? `<p class="scene-body">${esc(scene.body)}</p>` : "";
  return `<article class="scene-card">
    <div class="scene-top">
      <div class="scene-tags"><span class="scene-num">${String(scene.number).padStart(2, "0")}</span><span class="scene-role">${esc(role)}</span></div>
      <span class="scene-time">${formatClock(scene.start)} – ${formatClock(scene.end)}</span>
    </div>
    <h5 class="scene-headline">${esc(scene.headline)}</h5>
    ${body}
    <p class="scene-voice"><span>Voz</span>${esc(scene.voice)}</p>
  </article>`;
}

function showResult(project) {
  ui.hasResult = true;
  const brief = project.brief || {};
  const video = project.video || {};
  const timeline = project.timeline || {};
  const summary = project.summary || {};
  const formatInfo = project.format || {};
  const outputs = project.outputs || {};
  const cacheKey = encodeURIComponent(project.completedAt || project.id || "v");
  const videoUrl = `${outputs.videoUrl}?v=${cacheKey}`;

  $("resultVideo").src = videoUrl;
  if (outputs.posterUrl) $("resultVideo").poster = `${outputs.posterUrl}?v=${cacheKey}`;
  else $("resultVideo").removeAttribute("poster");
  $("resultVideo").setAttribute("aria-label", `Video: ${brief.title || "ContextReel"}`);
  $("resultTitle").textContent = brief.title || "Video";
  const codecs = [video.videoCodec, video.audioCodec].filter(Boolean).join(" + ").toUpperCase();
  $("resultMeta").textContent = `${formatInfo.label || formatInfo.id || "Video"} · ${video.width || "?"}×${video.height || "?"} · ${formatNumber(timeline.totalDuration ?? video.duration, 2)} s · ${formatBytes(video.sizeBytes)}${codecs ? ` · ${codecs}` : ""}`;
  const qa = qaBadgeInfo(project);
  $("qaBadge").className = `qa-badge ${qa.cls}`.trim();
  $("qaBadge").textContent = qa.label;

  const stats = [
    ["Duración", `${formatNumber(timeline.totalDuration ?? video.duration, 2)} s`, `objetivo ${brief.duration ?? "?"} s`],
    ["Formato", formatInfo.label || formatInfo.id || "—", `${video.width || "?"}×${video.height || "?"} · ${(formatInfo.resolution || "720p").toUpperCase()}`],
    ["Escenas", `${timeline.sceneCount ?? (project.scenes || []).length}`, `${timeline.fps || video.fps || 30} fps · voz primero`],
    ["Voz", project.voice?.voiceLabel || "Sin locución", project.voice?.providerLabel || ""],
    ["Guion", project.writer?.label || "Compositor local", project.writer?.writer === "llm" ? "LLM con contexto" : "sin API keys"],
    ["Auto-revisión", `${summary.iterations ?? (project.iterations || []).length} pasadas · ${summary.changes ?? 0} ${summary.changes === 1 ? "corrección" : "correcciones"}`, summary.cleanCheck ? "check final limpio" : summary.checkPassed ? "check apto con avisos" : "revisar avisos"],
  ];
  $("statGrid").innerHTML = stats
    .map(([label, value, detail]) => `<div class="stat" title="${esc(detail)}"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`)
    .join("");

  $("downloadVideo").href = outputs.downloadVideoUrl || "#";
  $("downloadScript").href = outputs.downloadScriptUrl || "#";
  $("openVideoNew").href = outputs.videoUrl || videoUrl;

  const engineVersion = ui.status?.capabilities?.engine?.hyperframesVersion || "";
  const fixesText = summary.changes
    ? `La auto-revisión aplicó ${summary.changes} corrección(es) en ${summary.iterations} pasadas; la comprobación final quedó ${summary.cleanCheck ? "limpia" : summary.checkPassed ? "apta con avisos menores" : "con hallazgos"}.`
    : `La auto-revisión completó ${summary.iterations} pasadas; la comprobación final quedó ${summary.cleanCheck ? "limpia, sin hallazgos" : "apta"}.`;
  const fallbackText = (project.fallbacks || []).map((item) => `Respaldo en ${item.part}: ${item.from} → ${item.to}. `).join("");
  $("voiceNote").textContent = `Generado en local con ${rendererName(project.render?.renderer, engineVersion)} + FFmpeg, voz ${project.voice?.providerLabel || "sin locución"} y guion por ${project.writer?.label || "compositor local"}. ${fallbackText}${fixesText}`;

  $("iterationCount").textContent = `${summary.iterations ?? 0} pasadas · ${summary.changes ?? 0} ${summary.changes === 1 ? "corrección" : "correcciones"}`;
  $("iterationTimeline").innerHTML = (project.iterations || []).map(renderIterationCard).join("") || '<p class="live-empty">Sin pasadas registradas.</p>';
  $("sceneList").innerHTML = (project.scenes || []).map(renderSceneCard).join("") || '<p class="live-empty">Sin escenas registradas.</p>';

  showOnly("result");
  $("resultVideo").load();
}

/* ------------------------------------------------------------------ Event stream */

function closeEvents() {
  if (ui.activeES) {
    try {
      ui.activeES.close();
    } catch {
      // ignore
    }
    ui.activeES = null;
  }
}

function markFinishedVisuals() {
  ui.finished = true;
  closeEvents();
  setFormBusy(false);
}

function finishWithProject(project) {
  markFinishedVisuals();
  ui.activeProjectId = project.id;
  setBadge("Listo", "done");
  showResult(project);
  refreshHistory();
  if (window.matchMedia("(max-width: 1010px)").matches) {
    $("resultState").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function showFailure(message, { badge = "Error" } = {}) {
  markFinishedVisuals();
  setBadge(badge, "fail");
  setProgressUI("error", $("progressPct").textContent.replace("%", "") || 100, message || "Error desconocido.");
  $("failureBox").hidden = false;
  $("failureMessage").textContent = message || "Error desconocido.";
  appendLog("error", message || "Error desconocido.");
  refreshHistory();
}

function handleEvent(event, { replay = false } = {}) {
  if (!event || !event.type) return;
  switch (event.type) {
    case "state": {
      const job = event.job || {};
      if (job.brief && !replay) {
        // Keep the user's form edits; only load the brief when opening from history.
      }
      if (job.status === "completed" && job.project) {
        if (!replay) finishWithProject(job.project);
        return;
      }
      if (job.status === "failed") {
        if (!replay) {
          if (!ui.logCount) resetRunningUI();
          showOnly("running");
          showFailure(job.error || "La generación falló.", { badge: "Error" });
        }
        return;
      }
      if (!replay) {
        // Replay the live log/iterations snapshot after a reload or reconnect.
        resetRunningUI();
        showOnly("running");
        setBadge(job.status === "queued" ? "En cola" : "Generando", "running");
        for (const past of job.events || []) handleEvent(past, { replay: true });
        if (job.progress !== undefined) setProgressUI(job.stage || "contexto", job.progress, job.message || "Generando…");
        if (job.status === "queued") {
          $("progressStage").textContent = "EN COLA";
          $("progressMessage").textContent = job.message || "En cola para generar…";
        }
      }
      return;
    }
    case "progress": {
      if (!replay) {
        setProgressUI(event.stage, event.progress, event.message);
        if (!ui.finished) setBadge("Generando", "running");
      } else {
        setProgressUI(event.stage, event.progress, event.message);
      }
      appendLog("progress", event.message);
      return;
    }
    case "info":
      appendLog("info", event.message);
      return;
    case "warning":
      appendLog("warning", event.message);
      return;
    case "iteration": {
      if (event.iteration) {
        ui.liveIterations.push(event.iteration);
        renderLiveIterations();
      }
      return;
    }
    case "done": {
      if (event.project && !replay) finishWithProject(event.project);
      return;
    }
    case "error": {
      if (!replay) showFailure(event.message || "Error desconocido.");
      else appendLog("error", event.message || "Error desconocido.");
      return;
    }
    default:
      if (event.message) appendLog("info", event.message);
  }
}

function startWatching(projectId, initialJob = null, { fromHistory = false } = {}) {
  closeEvents();
  ui.activeProjectId = projectId;
  ui.finished = false;
  resetRunningUI();
  showOnly("running");
  setBadge(initialJob?.status === "queued" ? "En cola" : "Generando", "running");
  const source = new EventSource(`/api/projects/${encodeURIComponent(projectId)}/events`);
  ui.activeES = source;
  source.onmessage = (message) => {
    let event;
    try {
      event = JSON.parse(message.data);
    } catch {
      return;
    }
    handleEvent(event);
  };
  source.onerror = () => {
    if (ui.finished || !ui.activeES) return;
    // EventSource reconnects automatically; the next `state` snapshot will resync the UI.
    appendLog("warning", "Conexión en vivo interrumpida; reconectando…");
  };
  if (fromHistory) {
    $("studio-title").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

/* ------------------------------------------------------------------ History */

function historyStatusInfo(project) {
  if (project.status === "completed") return { cls: "ok", label: "Listo" };
  if (project.status === "failed") return { cls: "fail", label: "Error" };
  if (project.status === "queued") return { cls: "warn", label: "En cola" };
  const pct = Number.isFinite(Number(project.progress)) ? ` ${Math.round(Number(project.progress))}%` : "";
  return { cls: "fix", label: `Generando${pct}` };
}

function renderHistory(projects) {
  const grid = $("historyGrid");
  if (!projects.length) {
    grid.innerHTML = '<p class="empty-history">Aún no hay videos. Crea el primero con el formulario.</p>';
    return;
  }
  grid.innerHTML = projects
    .slice(0, 24)
    .map((project) => {
      const status = historyStatusInfo(project);
      const title = project.title || "(sin título)";
      const metaParts = [formatDate(project.createdAt)];
      if (project.duration) metaParts.push(`${formatNumber(project.duration, 1)} s`);
      if (project.iterations) metaParts.push(`${project.iterations} pasadas`);
      if (project.changes) metaParts.push(`${project.changes} corrección${project.changes === 1 ? "" : "es"}`);
      const thumb = project.posterUrl
        ? `<img src="${esc(project.posterUrl)}" alt="" loading="lazy" />`
        : `<span aria-hidden="true">${project.status === "failed" ? "!" : "CR"}</span>`;
      return `<button type="button" class="history-card status-${esc(project.status)}" data-id="${esc(project.id)}" title="Abrir ${esc(title)}">
        <span class="history-thumb">${thumb}</span>
        <span class="history-info">
          <span class="history-title">${esc(title)}</span>
          <span class="history-meta">${esc(metaParts.filter(Boolean).join(" · "))}</span>
          <span class="pill ${status.cls}">${esc(status.label)}</span>
        </span>
      </button>`;
    })
    .join("");
}

async function refreshHistory() {
  try {
    const response = await fetch("/api/projects", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    ui.history = data.projects || [];
    renderHistory(ui.history);
  } catch {
    // history is a convenience; ignore network hiccups
  }
}

async function openHistoryProject(id) {
  if (ui.busy || (ui.activeES && !ui.finished)) {
    showToast("Hay un video generándose. Espera a que termine para abrir otro.", true);
    return;
  }
  try {
    const response = await fetch(`/api/projects/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!response.ok) {
      showToast("No se encontró el proyecto.", true);
      return;
    }
    const data = await response.json();
    const job = data.job;
    if (job && job.status !== "completed" && job.status !== "failed") {
      startWatching(id, job, { fromHistory: true });
      return;
    }
    const project = job?.project || data.project;
    if (!project) {
      showToast("El proyecto no tiene resultados guardados.", true);
      return;
    }
    closeEvents();
    ui.finished = true;
    if (project.status === "failed") {
      fillForm(project.brief || {});
      resetRunningUI();
      showOnly("running");
      setBadge("Error", "fail");
      $("progressStage").textContent = "ERROR";
      $("progressMessage").textContent = project.error || "La generación falló.";
      $("failureBox").hidden = false;
      $("failureMessage").textContent = project.error || "La generación falló.";
      setFormBusy(false);
      return;
    }
    if (project.brief) fillForm(project.brief);
    setBadge("Listo", "done");
    setFormBusy(false);
    showResult(project);
    $("studio-title").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showToast(`No se pudo abrir el proyecto: ${error.message || error}`, true);
  }
}

/* ------------------------------------------------------------------ Submit */

async function onSubmit(event) {
  event.preventDefault();
  if (ui.busy) return;
  const formError = $("formError");
  formError.hidden = true;
  const brief = readFormBrief();
  if (!brief.title) {
    $("title").classList.add("invalid");
    $("title").focus();
    formError.textContent = "Escribe al menos un tema o titular para el video.";
    formError.hidden = false;
    return;
  }
  if (!brief.keyPoints.length && !brief.context) {
    formError.textContent = "Agrega al menos un punto clave (o contexto adicional) para que el guion tenga sustancia.";
    formError.hidden = false;
    $("keyPoints").focus();
    return;
  }
  setFormBusy(true);
  ui.finished = false;
  setBadge("En cola", "running");
  resetRunningUI();
  showOnly("running");
  if (window.matchMedia("(max-width: 1010px)").matches) {
    $("runningState").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  try {
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `El servidor respondió HTTP ${response.status}.`);
    }
    refreshHistory();
    startWatching(data.projectId, data.project);
  } catch (error) {
    showOnly("running");
    showFailure(error.message || String(error));
    formError.textContent = error.message || String(error);
    formError.hidden = false;
  }
}

/* ------------------------------------------------------------------ Boot */

async function boot() {
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const status = await response.json();
    ui.status = status;
    renderStatusChips(status);

    fillSelect($("tone"), status.options.tones.map((id) => ({ value: id, label: TONE_LABELS[id] || id })), "cercano");
    fillSelect($("style"), [
      ...status.options.themes.filter((id) => id !== "classic").map((id) => ({ value: id, label: THEME_LABELS[id] || id })),
      ...Object.entries(CLASSIC_LABELS).map(([id, label]) => ({ value: `classic:${id}`, label })),
    ], "auto");
    fillSelect($("videoType"), status.options.videoTypes.map((id) => ({ value: id, label: TYPE_LABELS[id] || id })), "auto");
    fillSelect($("motionProfile"), status.options.motionProfiles.map((id) => ({ value: id, label: MOTION_LABELS[id] || id })), "auto");
    fillSelect($("mood"), status.options.moods.map((id) => ({ value: id, label: MOOD_LABELS[id] || id })), "auto");
    fillSelect($("ctaStyle"), status.options.ctaStyles.map((id) => ({ value: id, label: CTA_LABELS[id] || id })), "auto");
    fillSelect($("language"), status.options.languages.map((id) => ({ value: id, label: id === "en" ? "English" : "Español" })), "es");
    fillSelect($("format"), status.options.formats.map((f) => ({ value: f.id, label: f.label })), "portrait");
    fillSelect($("duration"), status.options.durations.map((n) => ({ value: String(n), label: `${n} s` })), "20");
    updateVoiceOptions("auto");
    fillForm(status.demoBrief);

    $("briefForm").addEventListener("submit", onSubmit);
    $("language").addEventListener("change", () => updateVoiceOptions("auto"));
    $("useCustomColors").addEventListener("change", updateColorInputs);
    $("preset")?.addEventListener("change", () => updatePresetUI({ syncFormat: true }));
    $("duration")?.addEventListener("change", () => updatePresetUI({ syncFormat: false }));
    $("safeZoneToggle")?.addEventListener("change", () => renderSafeZonePreview(selectedPreset()));
    $("loadDemoBtn").addEventListener("click", () => {
      if (ui.busy) {
        showToast("Espera a que termine el video en curso para cambiar el ejemplo.", true);
        return;
      }
      fillForm(status.demoBrief);
      showToast("Ejemplo cargado. Puedes editarlo o pulsar Crear video.");
    });
    $("refreshHistory").addEventListener("click", async () => {
      await refreshHistory();
      showToast("Biblioteca actualizada.");
    });
    $("historyGrid").addEventListener("click", (event) => {
      const card = event.target.closest(".history-card");
      if (card && card.dataset.id) openHistoryProject(card.dataset.id);
    });
    $("title").addEventListener("input", () => $("title").classList.remove("invalid"));

    await refreshHistory();
  } catch (error) {
    renderStatusChips({
      version: "?",
      capabilities: {
        engine: { ready: false },
        tts: { selected: "silent", selectionReason: "" },
        llm: { configured: false },
      },
    });
    const formError = $("formError");
    formError.textContent = `No se pudo conectar con el servidor local de ContextReel: ${error.message || error}. Reinicia con "pnpm start".`;
    formError.hidden = false;
  }
}

boot();
