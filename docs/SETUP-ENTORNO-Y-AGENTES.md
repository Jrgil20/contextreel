# Configuración de Entorno y Operación con Asistentes de Código

Esta guía documenta cómo reproducir el entorno completo de desarrollo/renderizado de **ContextReel** y cómo ejecutar trabajo futuro conservando cuota de modelos.

## 1. Preparación rápida del entorno (Linux / devboxes)

Ejecuta el script idempotente incluido en el repositorio:

```bash
bash scripts/env-setup.sh
```

Qué instala y verifica:
1. **Sistema:** `ffmpeg`, `ffprobe` y `libsndfile1` (si faltan).
2. **Python:** `pyyaml==6.0.1`, `kokoro-onnx` y `soundfile` para voz neuronal local sin API key.
3. **Skills de agentes:** enlaza `.agents/skills/contextreel-video` (y, si existe `~/Jrgil20/dev-ai-toolkit` o `$TOOLKIT_DIR`, inicializa submódulos y enlaza los skills del toolkit en `~/.agents/skills`).
4. **Motor ContextReel:** `pnpm install --frozen-lockfile`, copia `.env.example` → `.env` si falta, descarga Chrome headless (`pnpm exec hyperframes browser ensure`) y precalienta la caché de modelos Kokoro (`~/.cache/hyperframes/tts/`).

## 2. Verificación rápida

```bash
pnpm test          # pruebas unitarias y de servidor (~0,5 s, sin render)
pnpm run doctor    # diagnóstico de HyperFrames, FFmpeg, Chrome, TTS, LLM y presets
```

> **Nota (`pnpm` v12):** Usa siempre `pnpm run doctor` (o `node src/cli.js doctor --json`). `pnpm doctor` invoca el subcomando interno del gestor de paquetes.

Solo cuando necesites validar un render real (y nunca en paralelo con otro render, por el lock de HyperFrames):

```bash
pnpm test:integration
```

## 3. Skill del proyecto

El skill portable del repositorio vive en [`.agents/skills/contextreel-video/SKILL.md`](../.agents/skills/contextreel-video/SKILL.md) y cubre:
- Orden de decisión (`brief.json` corto, `guion.json` longform, edición HTML/CSS/GSAP en `composition/`, estudio local `127.0.0.1:4317`).
- Presets sociales `2026-Q4` con safe zones.
- Invariantes de HyperFrames (`window.__timelines[id]`, `craft/line_unread`, `tl.set` en subtítulos por fragmentos).

## 4. Operación con baja cuota semanal (`dev-ai-toolkit`)

Cuando la cuota del modelo principal esté ajustada, sigue la división por olas de [`docs/audits/2026-12-30-plan-remediacion-seguridad.md`](audits/2026-12-30-plan-remediacion-seguridad.md):

1. **No lanzar subagentes en paralelo** ni renders largos durante sesiones de corrección de código; validar cada ola con `pnpm test`.
2. **Clasificar cada ola con `autonomy-tiers`** (las Olas A–C son cambios acotados por archivo con tests deterministas).
3. **Delegar las Olas A, B y C con el skill `opencode`** (carril económico / modelos gratuitos de la escalera) pasando únicamente los 2–3 archivos de esa ola y exigiendo `pnpm test` en verde antes de revisar el `git diff` y hacer `git push`.
4. **Subir avances tras cada ola** en commits atómicos (Conventional Commits) para no perder progreso ni repetir trabajo entre sesiones.
