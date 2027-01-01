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
- `ai-usage/2027-01-01-video-como-funciona-contextreel.md`, `ai-usage/INDEX.md`, `ai-usage/data/2027-01-01-video-como-funciona-contextreel-cost.json`.

Comando de reproducción:

```bash
node src/cli.js create examples/como-funciona-contextreel/brief.json \
  --script examples/como-funciona-contextreel/guion.json \
  --tts kokoro --tts-speed 0.9 --project-id como-funciona-deepseek-01
```

## Evaluación
- **Ahorro estimado**: flujo completo en ~26 minutos de sesión y ≈ US$0,16 equivalentes de API, con render 1080p local de 28,5 s en 71,9 s de reloj y sin contratar servicios de video ni edición.
- **Limitaciones observadas**: `main` local estaba 55 commits detrás de `origin/main`; se actualizó antes del corte final (el intento previo se descartó). Quedan 4 avisos no bloqueantes de HyperFrames (1 lint por tamaño de composición del motor de temas y 3 de lectura en etiquetas de `card-deck`). La duración real quedó en 28,5 s frente al objetivo de 30 s (dentro del margen). El gasto por tokens de OpenCode no aparece en `contextreel gastos` porque el plan no factura por token; queda en este reporte.

## Resumen de la sesión
- **Duración estimada**: 2 turnos del usuario / ~26 minutos.
- **Decisiones clave del humano**: usar el primer video para explicar el sistema; registrar el costo DeepSeek y versionarlo en Git; posponer el segundo video a la revisión del primero.
- **Patrón de uso**: directivo para el alcance, autónomo para configuración, guion, render y registro.
