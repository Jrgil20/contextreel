# AI Usage Report: Primer video "Cómo funciona ContextReel" y costo DeepSeek

- **Fecha**: 2027-01-01
- **Autor humano responsable**: @Jrgil20 (Jesús Gil)
- **Herramienta(s)**: OpenCode v2.7.0 (agente `build`) + ContextReel 0.1.0 (HyperFrames 0.10.46, FFmpeg 7.0.2, Kokoro local `ef_dora`)
- **Modelo(s)**: `opencode-go/deepseek-v4.1-flash` (variante `max`) para guion, configuración, revisión y documentación; voz local Kokoro; sin llamadas a la API de DeepSeek
- **Proyecto/Contexto**: `contextreel` — video 1 sobre cómo funciona el sistema y registro de costo equivalente de DeepSeek API

## Objetivo de la sesión
Configurar ContextReel en esta máquina, escribir `brief.json` y `guion.json` del primer video ("cómo funciona el sistema"), generar el MP4 vertical 1080×1920 y registrar el gasto de tokens DeepSeek para versionarlo en Git.

## Uso realizado
| # | Prompt/Instrucción (resumen) | Salida generada (resumen) | Aceptado tal cual |
|---|---|---|---|
| 1 | Directrices de guionista/director: preparar `brief.json` y `guion.json` (5–8 escenas, ≤ 12 palabras por voz, ≤ 2 palabras por segundo, datos reales). | `examples/como-funciona-contextreel/brief.json` y `guion.json`: 7 escenas, 60 palabras, tema `blueprint-tech`, 7 arquetipos distintos, gancho `split-compare`, cierre `cta` `minimal-handle`. | Parcial: primer corte para revisión humana (el segundo video quedó condicionado a aprobación). |
| 2 | "Configura todo y haz el primer video sobre cómo funciona; mide el gasto de DeepSeek y súbelo a git; si convence, luego el segundo." | Entorno configurado (pnpm, `.env` local, Kokoro, Chrome headless), actualización de `main` (55 commits pendientes), render `como-funciona-deepseek-01` de 28,5 s y reporte de costo + snapshot JSON. | Pendiente de revisión humana. |

## Modificaciones humanas
Ninguna todavía. El humano pidió este primer corte y dejó el segundo video condicionado a que el primero le convenza.

## Validación realizada
- `pnpm test`: **168/168** pruebas aprobadas.
- `pnpm run doctor`: código 0; HyperFrames 0.10.46, FFmpeg/FFprobe, Python del venv, Chrome headless y Kokoro local disponibles; guion por compositor local sin API keys.
- ContextReel (`como-funciona-deepseek-01`): `status: completed`, `summary.checkPassed: true`, 0 errores, 0 correcciones automáticas, 3 pasadas QA; 4 avisos no bloqueantes (1 `lint/composition_file_too_large`, 3 `craft/line_unread` en las etiquetas de `card-deck`).
- `video.ok: true` (5/5 comprobaciones): H.264, 1080×1920, 30 fps, AAC, 28,50 s, 2.894.851 bytes; volumen medio −17,3 dB, pico −1,8 dB.
- Revisión visual por fotogramas de las 7 escenas (gancho, tarjetas, métricas, bento, lista, statement y cierre).
- `node src/cli.js gastos`: Kokoro local, 1 petición, 356 caracteres, **US$0,0000**.

## Costo registrado (DeepSeek API equivalente)
- Plan ejecutado: **OpenCode Go**; `cost` reportado por OpenCode: **US$0.00** (el plan no factura por token).
- Modelo equivalente: **DeepSeek-V4.1-Flash-1214** (`deepseek-flash`). Sesión 2027-01-01 14:25:38–14:51:30 UTC, en horario **off-peak** (pico: 01:00–04:00 y 06:00–10:00 UTC, L–V). Tarifas oficiales off-peak: entrada cache miss **US$0,15/M**, cache hit **US$0,003/M**, salida **US$0,60/M**. Fuente: https://api-docs.deepseek.com/quick_start/pricing/ (consultada 2027-01-01).
- Corte de medición: **2027-01-01T14:51:30Z** (los tokens posteriores a la redacción y el commit de este informe no están incluidos).
- Tokens de la sesión: **14.640.753** en total — entrada sin caché 372.547; lectura de caché 14.161.152; escritura de caché 2.525; salida visible 25.950; razonamiento 78.579.

| Componente | Tokens | Tarifa (US$/1M) | Costo (US$) |
|---|---:|---:|---:|
| Entrada cache miss | 372.547 | 0,15 | 0,055882 |
| Lectura de caché | 14.161.152 | 0,003 | 0,042483 |
| Escritura de caché | 2.525 | 0 | 0,000000 |
| Salida + razonamiento | 104.529 | 0,60 | 0,062717 |
| **Total off-peak** | **14.640.753** | — | **0,161083** |

- **Costo equivalente registrado: US$0,1611 (≈ 16,1 céntimos) por el primer video.** Si se hubiera ejecutado en horario pico, el equivalente sería el doble: US$0,3222.
- La cifra incluye toda la sesión OpenCode: configuración, un intento inicial sobre la rama local desactualizada (descartado), actualización a `main`, escritura del guion, render final y registro.
- Cómputo local de ContextReel (Kokoro + HyperFrames + FFmpeg): sin costo por token; el pipeline final tardó 71,9 s de reloj. Su registro local (`data/.contextreel/gastos.jsonl`, ignorado por Git) anota solo la voz local: US$0.

## Artefactos resultantes
- `examples/como-funciona-contextreel/brief.json`
- `examples/como-funciona-contextreel/guion.json`
- MP4 local (ignorado por Git): `data/projects/como-funciona-deepseek-01/output/video.mp4` (28,50 s, 1080×1920, 2.894.851 bytes, SHA-256 `b06fa86b…bd6c`), portada `poster.jpg`.
- `ai-usage/2027-01-01-video-como-funciona-contextreel.md`, `ai-usage/INDEX.md`, `ai-usage/2027-01-01-video-como-funciona-contextreel-cost.json`.

Comando de reproducción:

```bash
node src/cli.js create examples/como-funciona-contextreel/brief.json \
  --script examples/como-funciona-contextreel/guion.json \
  --tts kokoro --tts-speed 0.9 --project-id como-funciona-deepseek-01
```

## Evaluación
- **Ahorro estimado**: flujo completo en ~26 minutos de sesión y ≈ US$0,16 equivalentes de API, con render 1080p local de 28,5 s en 71,9 s de reloj y sin contratar servicios de video ni edición.
- **Limitaciones observadas**: `main` local estaba 55 commits detrás de `origin/main`; se actualizó antes del corte final (el intento previo se descartó). Quedan 4 avisos no bloqueantes de HyperFrames (1 lint por tamaño de composición del motor de temas y 3 de lectura en etiquetas de `card-deck`). La duración real quedó en 28,5 s frente al objetivo de 30 s (dentro del margen). El gasto por tokens de OpenCode no aparece en `contextreel gastos` porque el plan no factura por token; queda en este reporte.

## Anexo operativo: ruta de menor costo, tiempo, PC y ficha del video

### Ruta de menor costo verificada
- Guion estructurado escrito por el agente y validado por ContextReel; el pipeline no llama a ninguna API de pago (compositor local, sin API keys).
- Voz neuronal local **Kokoro** (`ef_dora`), sin ElevenLabs.
- Composición **HyperFrames + FFmpeg** en la propia máquina; música y efectos generados por código.
- Resultado: **US$0,00 en APIs pagadas** y **US$0,0000** en `contextreel gastos`; costo equivalente DeepSeek API **US$0,1611** al cierre del video.
- Una vez existen `brief.json` y `guion.json`, el MP4 sale en **71,85 s** y el proyecto ocupa **11 MB** (MP4 2,89 MB).
- Condiciones: el plan OpenCode no factura por token (el valor anterior es el equivalente de API); el cómputo local no tiene costo monetario por token, pero sí consume CPU, RAM y disco de la máquina.

**Costo actualizado después del cierre:** al 2027-01-01T15:44:29Z la sesión acumula 19.801.442 tokens → **US$0,1978** equivalentes (pico: US$0,3956). La diferencia frente a los US$0,161083 del cierre del video corresponde a consultas y documentación posteriores; el costo de producción del video es el registrado en el informe base.

### Tiempo

| Fase | Duración |
|---|---:|
| Desde la instrucción (14:28:06,993 UTC) hasta la entrega (14:52:42,613 UTC) | **24 min 36 s** |
| — Preparación: actualizar `main`, instalar, configurar, intento descartado, escribir y validar brief/guion | ~21 min 12 s |
| — Pipeline final del video | **71,85 s** |
| — Cierre: reporte, commits y respuesta | ~2 min 12 s |
| Desde el primer mensaje (14:25:38 UTC) hasta la entrega | 27 min 05 s |

| Etapa del pipeline final | Tiempo |
|---|---:|
| Contexto + guion | 0,35 s |
| Voz Kokoro: síntesis 7 escenas (14,29 s) + normalización/medición (0,68 s) | 14,97 s |
| Composición + `hyperframes check` (montaje 2,36 s + check 16,16 s) | 18,69 s |
| Render 1080p HyperFrames + FFmpeg | 37,71 s |
| Verificación con `ffprobe` y portada | 0,13 s |

El render tardó 1,32× la duración del video (28,50 s).

### Consumo de la PC
Telemetría local de BlackBox (`blackboxd`, host `pop-os`, 1 muestra/s, **todo el host**; incluye Chrome, FFmpeg, Node y el resto del sistema, no atribución por proceso). Ventana del pipeline: **14:49:18,836–14:50:30,687 UTC** (72 muestras). Equipo: 8 hilos Intel i5-10310U, 15,2 GB de RAM.

| Métrica | Pipeline (71,9 s) | Solo render (37,7 s) | 10 min previos (referencia) |
|---|---:|---:|---:|
| CPU media | **59,83 %** | 76,51 % | 19,73 % |
| CPU máxima | **93,6 %** | 93,6 % | 96,2 % |
| `load1` media / máx | 3,77 / 7,33 | 5,23 / 7,33 | 2,87 / 7,7 |
| RAM media | **12.322 MB** (79,0 %) | 12.744 MB (81,7 %) | 11.262 MB (72,2 %) |
| RAM máxima | **13.095 MB** (84,0 %) | 13.095 MB (84,0 %) | 12.731 MB (81,7 %) |
| Disco lectura media / máx | 2,08 / 135,1 MB/s | 0,27 / 1,4 MB/s | 0,64 / 148,8 MB/s |
| Disco escritura media / máx | 5,75 / 169,9 MB/s | 9,98 / 169,9 MB/s | 1,68 / 185,7 MB/s |
| Total leído / escrito aprox. | ~149,5 MB / ~413,7 MB | ~10,3 / ~379,3 MB | — |
| Anomalías | 4 `cpu_spike` warning (90,2–93,6 %); sin critical, sin `ram_pressure` ni `crypto_mining` | las mismas 4 | — |

- El pico de CPU y de escritura ocurre durante el render.
- En toda la ventana de trabajo (14:28–14:52 UTC, incluye instalación, pruebas e intento descartado): CPU media 17,36 % (máx 96,2 %), RAM media 72,85 % (máx 84 %), ~1,42 GB leídos y ~2,97 GB escritos; hubo 1 `cpu_spike` critical a las 14:47:15 (96,2 %) durante preparación, ajeno al render final.
- BlackBox no mide vatios, temperatura ni batería; retención de muestras 24 h.

**Huella en disco del proyecto:** 11 MB en `data/projects/como-funciona-deepseek-01/`; composición 7,5 MB (`mezcla.wav` 5,47 MB + 7 WAV de voz ~2 MB + fuentes/GSAP ~124 KB); salida 2,9 MB (MP4 2,89 MB + portada 138 KB); JSON/reportes ~88 KB.

### Ficha completa del video
| Campo | Valor |
|---|---|
| Proyecto | `como-funciona-deepseek-01` |
| Título | `Un brief entra, un MP4 listo sale` |
| Archivo | `data/projects/como-funciona-deepseek-01/output/video.mp4` |
| Portada | `data/projects/como-funciona-deepseek-01/output/poster.jpg` (137.662 bytes) |
| Tamaño / SHA-256 | 2.894.851 bytes · `b06fa86b5cf6dfd96925135d018ca9d70f1aba61c56ce33b38c5c4bf12d0bd6c` |
| Duración / fotogramas | 28,50 s · 855 fotogramas · 30 fps (objetivo 30 s) |
| Formato | 1080×1920 (9:16), preset `x-vertical`, resolución 1080p |
| Video | H.264 High, yuv420p, 609.344 bps |
| Audio | AAC LC estéreo, 48 kHz, 195.698 bps; bitrate total 812.589 bps |
| Volumen | medio −17,3 dB, pico −1,8 dB |
| Inicio / fin | 14:49:18,836 → 14:50:30,687 UTC (10:49–10:50 hora local) |
| Aspecto | `explainer-breakdown` · `blueprint-tech` · movimiento `terminal-rigid` (automático) · mood `technical` |
| Apertura / cierre / subtítulos | `split-compare` · `cta` `minimal-handle` · `documentary-bar` |
| Arquetipos | `split-compare → card-deck → metrics → bento-grid → line-list → statement → cta` (7 distintos) |
| Voz | Kokoro local `ef_dora` (Dora, español femenino), velocidad 0,9, 356 caracteres, sin fallback ni avisos |
| Audio generado | Música y efectos por código en local (`composition/assets/audio/mezcla.wav`); sin CDN ni imágenes de IA |
| Guion | `guion.json` estructurado; escritor local sin API keys; 60 palabras habladas |
| Brief | Audiencia: creadores y desarrolladores que quieren videos cortos sin editar · Objetivo: entender cómo funciona el sistema y probar ContextReel · Tono: didáctico · Idioma: español · CTA: «Prueba ContextReel con tu próxima idea.» · Marca: ContextReel `@jrgil20` · Dirección final: `github.com/Jrgil20/contextreel` · Pronunciación: `brief → brif`, `MP4 → eme pe cuatro` |

| # | Inicio–fin (s) | Visual | Headline | Voz |
|---:|---|---|---|---|
| 1 | 0,0–4,5 | `split-compare` | Deja de *encadenar prompts* | Escribes un brief. El video se arma, se corrige y sale. |
| 2 | 4,5–8,0 | `card-deck` | Del brief *nace* el guion | Tema, audiencia y puntos clave se vuelven guion. |
| 3 | 8,0–11,5 | `metrics` | La voz *marca el ritmo* | Primero suena la voz. Su duración real manda. |
| 4 | 11,5–16,0 | `bento-grid` | Todo se sincroniza al *audio* | Escenas, subtítulos y música se construyen contra ese audio. |
| 5 | 16,0–20,0 | `line-list` | Se *revisa y corrige* solo | Revisa, corrige y comprueba en la misma ejecución. |
| 6 | 20,0–24,0 | `statement` | Render *local*, sin nube | El MP4 se renderiza en tu máquina, sin subir nada. |
| 7 | 24,0–28,5 | `cta` minimal-handle | Prueba *ContextReel* | Prueba ContextReel con tu próxima idea. |

Duración de audio por escena: 3,46 / 2,97 / 2,97 / 4,03 / 3,24 / 3,50 / 2,62 s (redondeada a cortes de 0,5 s).

**Calidad:** 3 pasadas QA (guion OK, voz OK, composición aceptada con 0 errores, 4 avisos, 24 informaciones y 0 correcciones automáticas). Avisos: 1 lint (`index.html` de 784 líneas) y 3 de lectura en las etiquetas `En el brief · 1/4`, `2/4` y `3/4` (0,60–1,13 s frente a 1,50 s recomendados). `subtitle_integrity`, `intra_video_diversity`, `theme_coherence`, `audio`, `contrast`, `layout`, `motion`, `runtime` y `lint`: todos OK. Verificación `ffprobe` 5/5 (`video.ok: true`). `pnpm test`: 168/168; `pnpm run doctor`: código 0.

**Archivos del proyecto:** `project.json`, `brief.json`, `script.json`, `iterations.json`, `events.ndjson`, `reports/check-1.json`, `composition/` y `output/` dentro de `data/projects/como-funciona-deepseek-01/`. Reproducción:

```bash
node src/cli.js create examples/como-funciona-contextreel/brief.json \
  --script examples/como-funciona-contextreel/guion.json \
  --tts kokoro --tts-speed 0.9 --project-id como-funciona-deepseek-01
```

## Resumen de la sesión
- **Duración estimada**: 2 turnos del usuario / ~26 minutos.
- **Decisiones clave del humano**: usar el primer video para explicar el sistema; registrar el costo DeepSeek y versionarlo en Git; posponer el segundo video a la revisión del primero.
- **Patrón de uso**: directivo para el alcance, autónomo para configuración, guion, render y registro.
