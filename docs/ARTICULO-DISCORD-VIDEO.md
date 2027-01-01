# Video explicativo del artículo de Discord y caché — producción y evidencia

> **Encargo:** Entrega final del caso de estudio — Revista Tekhné (ver [`ENCARGO-TEKHNE.md`](ENCARGO-TEKHNE.md)).
> **Artículo fuente:** *Evaluación del rendimiento técnico de Discord y optimización estadística de su subsistema de caché* — Gabriel Castellano, Santiago Chirinos, Jesús Gil, Andrés Guilarte y Ainhoa Hurtado. UCAB, Facultad de Ingeniería, Escuela de Ingeniería Informática, Evaluación de Sistemas Informáticos (INFO 02027), Caracas, diciembre de 2026.

## 1. Entregable

| Elemento | Ubicación / valor |
| --- | --- |
| **Video final (v2, QA limpio)** | `G:\work\contextreel-entregables\Video_Explicativo_Discord_Cache_Tekhne.mp4` (copia local fuera del repo; el MP4 no se versiona en Git) |
| Portada | `G:\work\contextreel-entregables\Portada_Video_Discord_Cache_Tekhne.jpg` |
| Guion final (JSON) | `G:\work\contextreel-entregables\Guion_Video_Discord_Cache.json` |
| Guion fuente editable | `examples/articulo-discord/guion.json` |
| Brief | `examples/articulo-discord/brief.json` |
| Proyecto HyperFrames y reportes de check | No versionados: se regeneran ejecutando el pipeline (ver sección 4); evidencia resumida en `G:\work\contextreel-entregables\Evidencia_*.json` |
| Repositorio | https://github.com/Jrgil20/contextreel |

<!-- V2_RESULTS_START -->
### Corrida final v2 (QA limpio)

- **Estado:** `completed` (16-dic-2026, 17:46:20 → 18:00:28 UTC; 14 min 9 s de tiempo de pared).
- **Duración:** **365,09 s (6:05)** — dentro del rango exigido de 5–7 minutos; objetivo 360 s, límite de duración 432,8 s.
- **Formato:** **1280×720 (16:9)**, 30 fps, **H.264 + AAC** (estéreo, 48 kHz), 22,54 MB (23 634 609 bytes), ≈ 518 kbps.
- **Voz:** Kokoro local `ef_dora`, velocidad 0.95, 29 clips normalizados a −16 LUFS. Volumen final medido con `volumedetect`: **medio −17,8 dB, pico −1,1 dB**.
- **Guion:** 29 escenas, 928 palabras, 11 paneles visuales (9 de métricas + 2 de barras), 120 fragmentos de subtítulo.
- **Auto-revisión:** **3 pasadas** (guion → voz → composición), las tres `passed=true`, con **0 hallazgos y 0 cambios**. El `hyperframes check` final quedó limpio en todas las secciones: `lint`, `runtime`, `layout`, `motion`, `contrast`, `craft` y `audio` con 0 errores y 0 avisos.
- **Verificación `ffprobe`:** 5/5 comprobaciones OK (tamaño, H.264, dimensiones 1280×720, duración 365,10 s frente a 365,09 s esperados, pista AAC).
- **Tiempos por etapa:** síntesis Kokoro en lote 4 min 37 s; normalización de volumen 11 s; `hyperframes check` 29 s; render + verificación ≈ 8 min 51 s.
- **Composición:** 29 sub-composiciones, 29 etiquetas `<audio>`, GSAP local (72 927 bytes), cero URLs externas en `index.html`.
- **UI:** el proyecto v2 se abre en el estudio local con 29 escenas, 3 pasadas, QA «sin hallazgos» y reproductor 1280×720.
- **Copia para entrega:** `G:\work\contextreel\entregables\Video_Explicativo_Discord_Cache_Tekhne.mp4` (junto con portada, guion, evidencia QA y artículo fuente).
<!-- V2_RESULTS_END -->

### Corrida de respaldo (v1)

La primera corrida completa (`articulo-discord-v1`) se conserva como respaldo en `G:\work\contextreel\data\projects\articulo-discord-v1\`:

- **Duración:** 369,29 s (6:09), 1280×720, 22,69 MB, H.264 + AAC, 30 fps.
- **Voz:** Kokoro local, `ef_dora`, velocidad 0.95; volumen medio −17,8 dB, pico −1,1 dB (pistas normalizadas a −16 LUFS).
- **Pasadas:** 5 (guion OK, voz OK, tres pasadas de composición). La composición inicial tenía dos hallazgos `craft/line_unread` en los últimos fragmentos de subtítulo de las escenas 24 y 29; la auto-revisión amplió la permanencia (s24 +3,00 s, s29 +0,60 s) y luego otros +0,60 s en s29.
- **Motivo de la v2:** el fragmento final «su descarga.» (2 palabras) seguía mostrándose menos de 2 s porque el troceado anterior dejaba una cola diminuta. Se sustituyó por un **troceado equilibrado por programación dinámica** (`splitCaptionChunks`), que reparte las palabras en fragmentos pares (la última escena queda en 5 fragmentos de 7–8 palabras) y entiende el mensaje de «closing line» de HyperFrames. La v1 se mantiene como evidencia del funcionamiento del bucle de auto-revisión y como respaldo reproducible.

### Intento con ElevenLabs (2026-12-20, bloqueado por cuota — sin MP4)

Se probó una clave temporal de ElevenLabs (plan gratuito) para regenerar el video con voz neuronal de ElevenLabs en lugar de Kokoro. La clave se guardó solo en `.env` (ignorado por Git), se borró al terminar y nunca se versionó ni se guardó en Engram.

- **Restricción de voces:** la voz de biblioteca Rachel (`21m00Tcm4TlvDq8ikWAM`) devolvió `HTTP 402 paid_plan_required` («Free users cannot use library voices via the API»). Las voces predefinidas Sarah (`EXAVITQu4vr4xnSDxMaL`), Adam (`pNInz6obpgDQGcFmaJgB`) y George (`JBFqnCBsd6RMkjVDRZzb`) —y otra voz adicional probada— respondieron `200`. Se eligió **Sarah** con `eleven_multilingual_v2`.
- **Primera síntesis completa (29/29 escenas):** el audio real de ElevenLabs llevó el video a **447,73 s (7:27)**, por encima del máximo de 7 min. El estimador de duración del pipeline usa ~2,75 palabras/s; ElevenLabs habló a ~2,1 palabras/s en español, por lo que subestimó el tiempo real.
- **Auto-revisión y segunda síntesis:** el bucle recortó solo `s21` (43 → 30 palabras) y lanzó una segunda síntesis completa de las 29 escenas. La cuota gratuita de **10 000 créditos** se agotó en la escena **27/29**: `quota_exceeded` (quedaban 33 créditos y la escena requería 159).
- **Resultado:** el proyecto `articulo-discord-eleven` quedó `failed`; se movió fuera del historial del estudio a `data/failed-attempts/articulo-discord-eleven/` y no produjo MP4. El video oficial sigue siendo la **v2 con Kokoro** (365,09 s).
- **Para reintentar con ElevenLabs:** contar con más créditos o plan de pago (una pasada completa de este guion consumió ~5 700 créditos; la segunda pasada agotó el resto), usar una voz permitida por la cuenta y **recortar el guion a ~850–860 palabras** para caber en 7 min a ese ritmo. Mejora pendiente del pipeline: estimar la duración con la velocidad real del proveedor (o medir una escena de prueba) antes de decidir recortes y re-sintetizar solo las escenas modificadas en vez de todas.

## 2. Herramientas de inteligencia artificial utilizadas y proceso

El video lo declara explícitamente en las escenas 27–28 («Uso de inteligencia artificial» y «Proceso asistido por IA»). Detalle verificable:

| Herramienta | Uso concreto |
| --- | --- |
| **OpenCode + DeepSeek** | Agente de código y modelo de lenguaje usados para construir el repositorio ContextReel (pipeline, UI, pruebas) y para redactar el guion explicativo a partir del artículo y sus anexos. El repositorio no usó una API externa de LLM en tiempo de render: el guion quedó versionado en `examples/articulo-discord/guion.json`. |
| **ContextReel + HyperFrames 0.10.46 + GSAP 3.15** | Composición de las 29 escenas en HTML/CSS con animaciones GSAP deterministas, subtítulos por fragmentos, tarjetas de métricas y barras animadas. |
| **FFmpeg 9.1 / FFprobe** | Normalización de volumen de cada clip de voz a −16 LUFS (−1.5 dBTP), render final H.264/AAC, extracción de portada y verificación del MP4. |
| **Kokoro-82M (ONNX, local)** | Voz neuronal en español `ef_dora`, velocidad 0.95, sintetizada en lote en la máquina local; no se usó locución humana ni servicio de voz en la nube. |
| **HyperFrames check** | Comprobación automática de lint, runtime, layout, movimiento, contraste WCAG, legibilidad (craft) y audio; el pipeline aplica correcciones y vuelve a comprobar. |

**Proceso seguido:**

1. Lectura del artículo fuente y sus anexos (A: cálculos estadísticos y operacionales; B: 450 mediciones).
2. Extracción del contexto y redacción del guion de 29 escenas (~928 palabras) con títulos, textos de apoyo, locución y 11 paneles visuales (9 de métricas y 2 de barras).
3. Validación del guion contra las reglas de formato (titulares ≤ 64 caracteres, cuerpos ≤ 140, etiquetas ≤ 34, locución ≤ 56 palabras / 340 caracteres) y contra la duración objetivo (360 s; límite 432,8 s).
4. Síntesis de voz y normalización de volumen; la duración real de la voz define los tiempos de cada escena (audio-first).
5. Composición HyperFrames y ejecución de `hyperframes check`; corrección automática si hay hallazgos y nueva comprobación.
6. Render MP4 16:9 720p, verificación con `ffprobe` (códec, dimensiones, duración, audio y tamaño) y extracción de portada.
7. Revisión visual por muestras de fotogramas y comprobación del volumen final.

**Trazabilidad:** las cifras, tablas y afirmaciones provienen del artículo y sus anexos; no se generaron datos nuevos ni resultados simulados. La revisión final del contenido corresponde a los autores del artículo.

## 3. Estructura del guion

- **29 escenas**, **928 palabras** de locución, duración objetivo 360 s (6:00), formato horizontal 16:9 (1280×720), estilo visual *Nocturno*, marca «Evaluación de Sistemas · UCAB».
- **11 paneles de datos:** 9 tarjetas de métricas y 2 gráficos de barras animados.

| Bloque | Escenas | Contenido |
| --- | --- | --- |
| Apertura | 1–2 | Título, autores, promesa y ruta del video. |
| Problema y objetivos | 3–4 | Comunidad UCAB de 100 colaboradores, síntomas en alta demanda, pregunta de investigación, objetivo e hipótesis. |
| Materiales y métodos | 5–10 | Arquitectura de Discord y servicios evaluados; marco factorial multi-servicio y entorno; experimento 3 × 3 de caché (4/8/16 MB × FIFO/LRU/Óptimo), 50 réplicas/celda, N = 450 y depuración de la medición duplicada; definición de FIFO, LRU y Óptimo (Belady); variables y pruebas (ANOVA de uno y dos factores, Tukey HSD, Levene, η², α = 0,05); leyes operacionales X_sat = 1/S, U = X·S, λ_max = X_sat/N. |
| Resultados | 11–19 | Tabla 1 (89,47 → 30,06 ms; −66,4 %); medias por algoritmo (FIFO 79,50 ms, LRU 59,51 ms, Óptimo 39,69 ms); ANOVA de un factor F(2, 447) = 883,49, p ≈ 4,98 × 10⁻¹⁵⁶; Tukey HSD = 2,23 ms; ANOVA bifactorial: algoritmo 79,81 % (F = 236 312,30), caché 20,10 % (F = 59 501,24), interacción 0,02 % (F(4, 441) = 29,58; p = 8,25 × 10⁻²²); Levene W = 29,81 (p < 0,0001, heterocedasticidad); X_sat de 11,18 a 33,27 ops/s; utilización 89,5 % → 49,0 %; λ(100) = 0,204 ops/s por usuario. |
| Discusión | 20–23 | Hipótesis confirmada (efecto del algoritmo ~4× el de la caché); FIFO → LRU en 8 MB: −19,59 ms y +32,7 % de capacidad sin hardware; duplicar caché con FIFO rinde menos (+14,5 %, 10,09 ms); Óptimo como cota teórica y LRU 16 MB (49,02 ms; 20,40 ops/s; U = 49,0 %) como recomendación práctica; implicación de ingeniería (optimizar software y memoria por separado). |
| Limitaciones y conclusiones | 24–25 | La fase empírica cubre la caché cliente; el diseño factorial de red queda como protocolo para telemetría de campo; validación extremo a extremo frente a 100 ms RTT (UIT-T G.114) como trabajo futuro; método reproducible y auditable para diagnosticar cuellos de botella, justificar inversiones y definir SLA. |
| Fuentes, IA y cierre | 26–29 | Referencias clave (Jain, Montgomery, Denning y Buzen, Menascé et al., UIT-T G.114, RFC 6716, documentación de Discord); herramientas de IA y proceso; trazabilidad de cifras; cierre y llamado a descargar el artículo con anexos. |

## 4. Cómo reproducirlo

```powershell
cd G:\work\contextreel
pnpm install
pnpm test
pnpm doctor
pnpm run create examples/articulo-discord/brief.json `
  --script examples/articulo-discord/guion.json `
  --tts kokoro --tts-speed 0.95
```

El comando crea un nuevo proyecto en `data/projects/<timestamp>-<hex>/` (o usa `--project-id`). En este nodo, la síntesis Kokoro en lote tardó ≈ 4,5 min y el render 720p de 6 min alrededor de 12–15 min en CPU (4 núcleos). La UI local (`pnpm start`) también muestra el proyecto y permite reproducir/descargar el MP4.

## 5. Verificación realizada

- `pnpm test`: **48/48** pruebas aprobadas (brief, calidad y contraste WCAG, compositor local/LLM, guion largo, subtítulos, composición, configuración, servidor/SSE/Range, seguridad de secretos).
- `pnpm test:integration`: render real corto silencioso 1280×720 aprobado en ≈ 40 s.
- `pnpm doctor`: HyperFrames 0.10.46, FFmpeg/FFprobe 9.1, Chrome headless y Python/Kokoro disponibles; render en CPU sin GPU dedicada ni Docker.
- **Video v2:** ver bloque de resultados al inicio de este documento (salida real de `ffprobe` y `volumedetect`: 365,10 s, 1280×720, H.264 + AAC, 22,54 MB, volumen medio −17,8 dB / pico −1,1 dB; 5/5 checks).
- **UI:** comprobada con Playwright contra el servidor local: sin errores de consola; el proyecto v2 se reproduce (1280×720, 365 s) y muestra 29 escenas, 3 pasadas, 0 correcciones y la insignia «QA sin hallazgos»; también se probó la vista móvil (430 px) sin desbordamiento horizontal.

## 6. Pendientes fuera del repositorio

- [ ] Revisar el video y el guion final por los autores (especialmente pronunciación de cifras y nombres).
- [ ] Artículo final en formato descargable (máx. 5 páginas) con la estructura exigida.
- [ ] Anexos A y B (ya están en el documento fuente del artículo; exportarlos como soporte descargable si el aula lo requiere).
- [ ] Subir el artículo, el video y los anexos al espacio de tarea del aula virtual (requiere credenciales del usuario).
- [ ] Opcional: regenerar con voz ElevenLabs si se dispone de más créditos/plan y se recorta el guion a ~850–860 palabras (ver «Intento con ElevenLabs»).
