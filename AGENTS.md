# ContextReel — notas para agentes

- **Gestor de paquetes:** `pnpm` exclusivamente (no `npm`, `npx` ni `yarn`). El motor es `hyperframes@0.10.46` (pineado).
- **Pruebas:** `pnpm test` (48 pruebas rápidas) y `pnpm test:integration` (render real corto, ~40 s; no lo ejecutes en paralelo con otro render porque HyperFrames serializa los renders con un lock). Antes de afirmar que algo funciona, ejecuta la prueba o el comando y muestra la salida.
- **Diagnóstico:** `pnpm doctor` comprueba HyperFrames, FFmpeg/FFprobe, Python, Kokoro, SAPI, LLM y rutas. En Windows, FFmpeg/FFprobe suelen definirse en `.env` (`HYPERFRAMES_FFMPEG_PATH`, `HYPERFRAMES_FFPROBE_PATH`); `.env` no se versiona.
- **Arquitectura:** `src/pipeline/index.js` orquesta guion → voz → línea de tiempo → composición → `hyperframes check` → reparación → render → verificación. Los módulos de `src/pipeline/` son funciones puras cuando es posible (especialmente `quality.js`, `composition.js`, `scriptwriter.js`) para poder probarlos sin render.
- **HiperFrames:**
  - La raíz `index.html` solo monta sub-composiciones (`data-composition-src="compositions/sN.html"`) y los `<audio>` como hijos directos; el contenido de cada escena vive en su `<template>`.
  - Cada sub-composición registra su timeline GSAP pausado en `window.__timelines[id]`; nunca se anima el elemento `.clip` del host, solo sus hijos.
  - GSAP se copia de `node_modules/hyperframes/dist/vendor/npm/gsap@*/dist/gsap.min.js` a `assets/gsap.min.js`; no se usa CDN ni Google Fonts.
  - `check --json --no-cache --samples 9` devuelve `lint`, `runtime`, `layout`, `motion`, `contrast`, `craft`, `audio`. Los warnings de `craft/line_unread` se corrigen ampliando la permanencia de la escena (no cambiando la voz).
  - En subtítulos por fragmentos se usa `tl.set(..., {visibility, opacity}, t)` para ocultar/mostrar sin solapar dos fragmentos; el layout ignora los ocultos.
- **Voz:** Kokoro se usa en lote con `scripts/kokoro-batch.py` si el modelo está en `~/.cache/hyperframes/tts/`; si no, se cae a `hyperframes tts` por escena. Después cada clip se normaliza con `loudnorm` a −16 LUFS antes de medir su duración con `ffprobe`.
- **Auto-revisión:** cada entrada de `iterations` debe describir un hallazgo real y, si hay cambios, solo se adjuntan cuando se aplican y se verifica su efecto en la pasada siguiente. No inventar pasadas ni correcciones.
- **Ejemplo largo:** `pnpm create examples/articulo-discord/brief.json --script examples/articulo-discord/guion.json --tts kokoro --tts-speed 0.95` (29 escenas, ~6 min, render en CPU ~12–15 min).
- **Datos y secretos:** `data/`, `.env`, `output/` están en `.gitignore`. `/api/status` nunca expone API keys. No commitear binarios grandes ni modelos.
