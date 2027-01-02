# ContextReel

<!-- animated-readme:start -->
<picture>
  <source media="(max-width: 600px)" srcset="./assets/readme/hero-mobile.svg" />
  <img src="./assets/readme/hero.svg" width="100%" alt="ContextReel: Escribes el contexto una sola vez y el estudio hace el guion, la voz, los subtítulos y el render." />
</picture>
<!-- animated-readme:end -->

ContextReel es un **creador de videos ligero, local y *audio-first***: escribes el contexto una sola vez (tema, audiencia, objetivo, puntos clave, marca y CTA) y el estudio se encarga de todo lo demás —guion, voz, subtítulos, escenas, auto-revisión y render— sin pedirte un prompt en cada iteración.

No es un wrapper de una API de video generativo: es un pipeline transparente y auditable que usa **[HyperFrames](https://hyperframes.heygen.com)** (composiciones HTML/CSS/GSAP) y **FFmpeg** para renderizar en tu propia máquina. Funciona sin API keys (guion local + voz neuronal local Kokoro) y mejora si conectas un LLM compatible con OpenAI (por ejemplo DeepSeek) o ElevenLabs.

> **Estado:** v0.1.0 · 203 pruebas unitarias/de servidor aprobadas + integración de render real · demo corto y video largo académico renderizados de extremo a extremo en este nodo.

---

## 1. Lo que resuelve

<!-- animated-readme:start flow -->
<picture>
  <source media="(max-width: 600px)" srcset="./assets/readme/flow-mobile.svg" />
  <img src="./assets/readme/flow.svg" width="100%" alt="Contexto → Voz primero → Escenas → Revisión → MP4" />
</picture>
<!-- animated-readme:end flow -->

| Problema habitual | Cómo lo resuelve ContextReel |
| --- | --- |
| El usuario tiene que mandar prompt tras prompt para afinar el video. | Un **bucle de auto-revisión** dentro de la misma ejecución: evalúa, corrige y vuelve a comprobar guion, duración real de la voz y composición. El usuario solo ve el historial de lo que se corrigió. |
| El texto se desincroniza de la voz. | **Audio-first**: primero se sintetiza cada escena y se mide su duración real con `ffprobe`; las escenas, subtítulos y barras de progreso se construyen contra esos tiempos. |
| El video queda largo o apretado para la duración pedida. | Se estima y se mide la duración; si excede el límite, se quitan conectores, se condensan puntos o se acortan locuciones y se regenera la voz. |
| Subtítulos que no caben o textos que se leen demasiado rápido. | Subtítulos en fragmentos (chunks) para videos largos, y una reparación automática que **amplía la permanencia de la escena** cuando HyperFrames detecta `line_unread`. |
| Colores de marca ilegibles. | Paleta accesible WCAG calculada por contraste; si un color propio falla, se ajusta y el cambio queda anotado. |
| Depender de la nube o de un editor pesado. | Servidor web local sin framework, UI en HTML/CSS/JS plano, HyperFrames + FFmpeg locales, GSAP incluido dentro de HyperFrames (sin CDN) y datos en `./data/projects/`. |

### El bucle de auto-revisión (sin prompts encadenados)

Cada ejecución registra una bitácora de **pasadas** (`iterations`) con hallazgos, métricas y correcciones. Cada corrección se aplica y se verifica en la pasada siguiente:

| Etapa | Qué comprueba | Correcciones automáticas |
| --- | --- | --- |
| **Guion** | Longitud de titulares, cuerpos, etiquetas y locución; duración estimada frente al objetivo; contraste de la paleta de marca. | Recorta textos, ajusta paleta WCAG, elimina conectores hablados, condensa o descarta puntos si no cabe la duración. |
| **Voz y duración real** | Duraciones reales medidas con `ffprobe`; límite de duración con la voz sintetizada. | Recorta locuciones y regenera la voz (máximo de pasadas configurable). |
| **Composición** | `hyperframes check --json`: lint, runtime, layout, movimiento, contraste WCAG, craft (legibilidad) y audio. | Amplía tiempo de lectura por escena (`READING_TIME_ADDED`), activa paleta de alto contraste (`CONTRAST_BOOST`), reduce densidad tipográfica o acorta texto visual (`LAYOUT_DENSIFY`, `COPY_SHORTENED`). |
| **Variedad y tema** | `intra_video_diversity`: al menos 4 arquetipos en videos de más de 15 s y ninguno repetido seguido. `theme_coherence`: ningún color ni fuente ajenos al tema y contraste WCAG AA. | El director de arte varía las escenas antes de grabar la voz. Si aun así falla, el video se detiene. |
| **Render y verificación** | `ffprobe` sobre el MP4: códec H.264, dimensiones esperadas, duración ±3 %, pista AAC si hay locución y tamaño. | Si la verificación falla, el proyecto queda como `failed` con el detalle; no se entrega un MP4 roto. |

La última pasada debe quedar sin errores (`accepted`) para renderizar. Los avisos menores no bloqueantes quedan visibles en el historial.

Si el guion sigue teniendo errores tras la revisión, el proceso se detiene antes de sintetizar voz. Si falla la revisión de duración real, no se ejecuta HyperFrames y los clips sintetizados quedan en `composition/assets/audio/` dentro del proyecto.

---

## 2. Inicio rápido

### Requisitos

- **Node.js ≥ 22.19** y **pnpm** (este repositorio se gestiona con `pnpm`; no usa `npm`/`npx`).
- **FFmpeg y FFprobe** en el `PATH` o definidos en `.env` como `HYPERFRAMES_FFMPEG_PATH` / `HYPERFRAMES_FFPROBE_PATH`.
- **Chrome headless de HyperFrames**: HyperFrames lo descarga/verifica en su primer `check`/`render` (o ejecuta `pnpm exec hyperframes browser ensure`).
- **Voz local opcional (recomendada, sin API key):**
  ```powershell
  python -m pip install --user kokoro-onnx soundfile
  ```
  El modelo `kokoro-v1.0.onnx` (≈310 MB) y las voces se descargan en `~/.cache/hyperframes/tts/` en la primera síntesis. ContextReel los reutiliza en lote.
- **Opcional:** `ELEVENLABS_API_KEY` para voz ElevenLabs y variables `CONTEXTREEL_LLM_*` / `DEEPSEEK_API_KEY` para guion con LLM. Ver `.env.example`.

### Instalación y primer video

```powershell
pnpm install
Copy-Item .env.example .env    # ajusta rutas de FFmpeg o claves si hace falta
pnpm run doctor                    # comprueba motor, FFmpeg, Chrome, guion y voz
pnpm demo                      # crea un video vertical de ~20 s en ./data/projects/
pnpm start                     # abre el estudio local en http://127.0.0.1:4317
```

### Modo aislado (Linux)

Si prefieres que ContextReel no pueda ver el resto de tu equipo, usa el modo aislado. Necesita [bubblewrap](https://github.com/containers/bubblewrap) y que el Chrome de HyperFrames ya esté descargado:

```bash
sudo apt install bubblewrap
pnpm exec hyperframes browser ensure      # una sola vez, con red
scripts/sandbox.sh demo                   # sin red ni claves
scripts/sandbox.sh create mi-brief.json
scripts/sandbox.sh --red serve            # estudio local, ElevenLabs o LLM
```

| | Normal | Aislado | Aislado con `--red` |
| --- | --- | --- | --- |
| Tu carpeta personal | Accesible | Oculta, salvo los archivos que indiques | Oculta, salvo los archivos que indiques |
| Escritura | Todo lo que permita tu usuario | Solo la carpeta de datos | Solo la carpeta de datos |
| Red | Sí | No | Sí, incluidos los servicios de tu red local |
| Claves de `.env` | Sí | No | Sí |

El modo aislado reduce el alcance de un fallo; no es una máquina virtual. En Windows y macOS no está disponible. Usa una carpeta de datos dedicada: se rechazan tu carpeta personal, el código y las carpetas con otros archivos. No la borres mientras crea un video: el proceso se queda en bucle hasta que pulses Ctrl+C.

### Qué sale de tu equipo

- **Tu contenido:** solo si configuras ElevenLabs (recibe la locución) o un LLM (recibe el brief).
- **Telemetría de HyperFrames:** desactivada por ContextReel, igual que su búsqueda de actualizaciones y sus instalaciones automáticas. Si ejecutas `hyperframes` por tu cuenta, define `HYPERFRAMES_NO_TELEMETRY=1`.
- **Descargas:** HyperFrames baja Chrome, tipografías y, si usas Kokoro, su modelo. Puede volver a consultar Google Fonts al crear un video aunque ya las tenga. Se guardan en `~/.cache/hyperframes` y `~/.hyperframes`.

`pnpm demo` usa el brief de ejemplo (4 puntos, 20 s, 720×1280, voz Kokoro en español). En una máquina con 4 núcleos el proceso completo tarda ≈ 80 s: guion, voz, dos pasadas de `hyperframes check`, render y verificación.

### Con un agente o un modelo económico

Pídele que lea solo [`docs/HACER-UN-VIDEO.md`](docs/HACER-UN-VIDEO.md). Antes de crear el video, revisa el guion en un segundo, sin gastar voz ni render:

```bash
pnpm run revisar brief.json --script guion.json
```

`CORRIGE` señala lo que impediría el video o lo cambiaría sin avisar. `MEJORA` señala lo que suele hacerlo plano o difícil de leer. No juzga si la historia es buena: termina con cuatro preguntas para quien lo escribe.

---

## 3. El estudio web

`pnpm start` (o `pnpm dev` para abrir el navegador) levanta un servidor local en `127.0.0.1:4317`:

- **Formulario de contexto**: tema, idea central, audiencia, objetivo, puntos clave (hasta 5, formato `Titular | explicación`), contexto adicional, CTA, tono, formato, duración, calidad (720p ligero / 1080p), estilo visual, idioma, voz y marca/colores propios.
- **Un solo botón**: *Crear video*. El formulario ya viene cargado con el ejemplo para probar en un clic. Al terminar, el botón pasa a *Regenerar con estos cambios*: editas lo que quieras y vuelves a lanzar; no hay que reescribir prompts.
- **Progreso en vivo por SSE**: etapas (contexto → guion → voz → composición → render → verificación), bitácora, barras de progreso y tarjetas de auto-revisión en tiempo real.
- **Resultado**: reproductor MP4, descarga del MP4, descarga del guion JSON, métricas (duración, formato, escenas, voz, guion, pasadas y correcciones), **historial de auto-revisión** con hallazgos y cambios, y desglose de escenas con su locución.
- **Biblioteca local**: videos recientes persistidos en `data/projects/`; se pueden reabrir aunque el servidor se haya reiniciado.
- **Privacidad**: por defecto escucha solo en `127.0.0.1`; los archivos y claves nunca salen de la máquina salvo las llamadas opcionales a ElevenLabs o al LLM que tú configures. El endpoint `/api/status` no devuelve claves.

Rutas principales de la API:

| Método y ruta | Uso |
| --- | --- |
| `GET /api/status` | Capacidades detectadas, brief de ejemplo y opciones del formulario. |
| `POST /api/projects` | Crea un video: `{ "brief": {…}, "script": {…}? }`. Responde `202` con `projectId`. |
| `GET /api/projects` | Biblioteca de proyectos (estado, duración, pasadas, cambios). |
| `GET /api/projects/:id` | Proyecto completo o instantánea del trabajo en curso. |
| `GET /api/projects/:id/events` | Stream SSE con estado, progreso, pasadas, avisos, `done`/`error`. |
| `GET /media/:id/video.mp4` | MP4 con soporte de `Range` (necesario para el reproductor). |
| `GET /api/projects/:id/download/video` | Descarga del MP4. |
| `GET /api/projects/:id/download/script` | Descarga del guion final en JSON. |

El campo opcional `script` de `POST /api/projects` permite lanzar videos largos con guion estructurado desde la API o la CLI (ver sección 4).

---

## 4. Contexto, guion y videos largos

### 4.1 Brief corto (compositor local o LLM)

Sin `script`, ContextReel construye un guion corto con `hook + puntos clave + cta`:

- **Compositor local** (por defecto, sin red): convierte el brief en 3–6 escenas breves. Acepta `Titular | explicación`, `Titular: explicación` o `Titular — explicación`; si faltan puntos, extrae frases del contexto adicional.
- **LLM opcional** (compatible con OpenAI: DeepSeek, OpenAI, Ollama local…): se activa con `CONTEXTREEL_LLM_BASE_URL`, `CONTEXTREEL_LLM_API_KEY` (opcional en `localhost`) y `CONTEXTREEL_LLM_MODEL`, o automáticamente con `DEEPSEEK_API_KEY`. Pide JSON estricto, lo valida, reintenta una vez si no es JSON válido y, si falla, continúa con el compositor local sin romper el pipeline.
- El **ajuste creativo** del formulario solo se envía al LLM; el compositor local sigue el contexto estructurado.

### 4.2 Guion estructurado y modo largo (video explicativo / académico)

Para videos de varios minutos, el pipeline acepta un guion explícito (`--script guion.json` o `script` en la API). El resto del pipeline sigue siendo el mismo: controles de guion, voz, subtítulos, auto-revisión y render.

```json
{
  "title": "Mi explicativo",
  "longform": true,
  "scenes": [
    {
      "kicker": "Contexto",
      "headline": "Titular de la escena",
      "body": "Texto de apoyo en pantalla (máx. 140 caracteres en horizontal).",
      "voice": "Locución completa de la escena. Puede tener varias frases; se parte automáticamente en subtítulos por fragmentos.",
      "visual": {
        "type": "metrics",
        "items": [
          { "value": "79,81 %", "label": "varianza explicada por el algoritmo" },
          { "value": "20,10 %", "label": "varianza explicada por la caché" }
        ]
      }
    },
    {
      "kicker": "Resultados",
      "headline": "Comparación de tiempos",
      "body": "Texto de apoyo.",
      "voice": "Otra locución.",
      "visual": {
        "type": "bars",
        "items": [
          { "label": "4 MB FIFO", "value": 89.47, "display": "89,47 ms" },
          { "label": "16 MB LRU", "value": 49.02, "display": "49,02 ms" }
        ]
      }
    }
  ]
}
```

- **Modo `longform`**: se activa con `longform: true`, con `duration > 75` s o si alguna locución supera el límite corto. Permite hasta 56 palabras / 340 caracteres por escena (horizontal) y parte cada locución en fragmentos de ~9 palabras que se turnan en la banda de subtítulos con `data-start`/`data-duration` por escena.
- **Paneles visuales** (`visual.type: "metrics"` con 2–3 tarjetas de dato, `"bars"` con 2–5 barras animadas, o `"terminal"` con `title` y hasta 6 `lines` de 40 caracteres que aparecen una a una; las que empiezan por `$ ` o `> ` se resaltan): en 16:9 van a la derecha del texto y en vertical o cuadrado, debajo. El saneador recorta valores/labels para que no rompan el diseño.
- **Pronunciación:** la voz local en español lee mal muchos términos en inglés. ContextReel corrige los más comunes (Claude Code, skills, GitHub…) solo al hablar; el texto en pantalla no cambia. Añade los tuyos en el brief: `"pronunciation": { "Vaka": "Baca" }`.
- `examples/dev-ai-toolkit/` es un video vertical para redes: `pnpm run create examples/dev-ai-toolkit/brief.json --script examples/dev-ai-toolkit/guion.json`.
- `examples/reel-contextreel/` es el Reel de ContextReel, hecho con el tema `brutalist-signal` (sección 4.3).
- [`docs/videos/`](docs/videos/README.md) registra los 33 videos hechos hasta ahora, también los flojos: qué fallaba, cómo se corrigió y cuánto se detiene cada uno.
- [`docs/PLANTILLAS-DE-PROMPTS.md`](docs/PLANTILLAS-DE-PROMPTS.md) trae ocho prompts para copiar: un video, una serie, una presentación, un diagnóstico y los textos.
- [`docs/HERRAMIENTAS.md`](docs/HERRAMIENTAS.md) dice qué herramientas externas se usan, cuáles se descartaron y por qué, con sus licencias y créditos.
- Con `--listen`, Whisper mide cuándo se dice cada palabra y avisa si se oye otra. Es opcional; requisitos en el mismo documento.
- `examples/arquitectura/` es una serie de siete videos en plano continuo, con su código, sus voces y las pruebas de las que salió.
- `docs/PRODUCCION-SERIE-REPOS.md` reúne tiempos, fallas, método y gastos de una serie de seis Reels.
- `examples/reel-amnesia/` es un Reel de 24 s animado a mano con HyperFrames, con su video final. No se genera con `pnpm run create`.
- Las escenas `hook` (primera), `section` (intermedias) y `cta` (última) conservan las etiquetas que definas.
- `examples/articulo-discord/` contiene el brief y el guion reales del video académico del caso Tekhné (ver sección 6).
- En la UI web el formulario sigue siendo de video corto; para guiones largos usa la CLI o la API.

### 4.3 Tipo de video, movimiento y tema

Cada video de hasta 180 s combina **tres capas independientes**. Si el brief no dice nada, se eligen según el contenido y evitando lo que usaron los últimos videos.

**1. `videoType`: la estructura.** Cada tipo tiene escenas, música y cierres propios.

| Tipo | Para qué | Escenas |
| --- | --- | --- |
| `product-launch` | Lanzar un producto o una herramienta | Gancho de impacto, terminal, `node-flow` y cierre con comando o búsqueda |
| `storytelling-personal` | Historias, agradecimientos, reflexiones | Solo texto y espacio vacío: `phrase-flow`, `whisper-line`, `breath`, `verses`, `soft-close` |
| `explainer-breakdown` | Explicar o comparar | `split-panel`, `split-compare`, `line-list`, `card-deck`, `recap` |
| `editorial-essay` | Opinión y análisis | `cover`, `chapter`, `pull-quote`, `marked-text`, `colophon` |

**2. `motionProfile`: el movimiento.** `snappy` (cortes secos), `smooth-editorial` (máscaras y fundidos), `terminal-rigid` (tecleo, solo ejes X e Y) o `theme` (el propio del tema).

**3. `theme`: colores, fuentes, bordes y subtítulos.**

```json
{ "videoType": "storytelling-personal", "motionProfile": "smooth-editorial", "theme": "swiss-editorial" }
```

- **Quién decide:** primero el brief, después lo que proponga el LLM y, por último, un clasificador local que lee el texto.
- **Un tipo escrito en el brief es un contrato:** las escenas del guion que no le pertenecen se redibujan. En automático ocurre al revés: el tipo se elige para que quepan las escenas del guion.
- **Composición:** dos escenas seguidas nunca dividen la pantalla de la misma forma.
- **Subtítulos:** tienen su propia franja o forman parte del diseño. El control `subtitle_integrity` detiene el video si pisan algo.
- **Ejemplos:** `examples/tipos/` incluye un brief por tipo. `pnpm run preview-themes --types` los dibuja en unos segundos.

```bash
pnpm run preview-themes                 # los 6 temas con el mismo contenido, en output/preview-themes/
pnpm run preview-themes --all           # todas las escenas en todos los temas
pnpm run preview-themes --types         # los 4 tipos de video, con sus briefs de ejemplo
pnpm run preview-themes --clips         # además, un MP4 de 3 s por tema
```

Campos opcionales del brief (también `--type`, `--motion`, `--theme`, `--mood` y `--cta-style`):

| Campo | Valores |
| --- | --- |
| `videoType` | `auto` (por defecto), `product-launch`, `storytelling-personal`, `explainer-breakdown`, `editorial-essay` |
| `motionProfile` | `auto` (por defecto), `snappy`, `smooth-editorial`, `terminal-rigid`, `theme` |
| `theme` | `auto` (por defecto), `brutalist-signal`, `linear-dark`, `swiss-editorial`, `terminal-noir`, `kinetic-minimal`, `blueprint-tech`, `classic` |
| `mood` | `auto`, `technical`, `editorial`, `hype`, `minimal` |
| `ctaStyle` | `auto`, `search-bar`, `repo-card`, `command-copy`, `minimal-handle` |

Con guion eliges tú, en `visual.type` de cada escena:

| Arquetipo | Qué hace | Campos |
| --- | --- | --- |
| `kinetic-stack` | Titular gigante apilado, palabra por palabra | `exit: "derrumbe"` |
| `split-compare` | Pantalla partida: una idea contra otra | `left` y `right`, con `label` y `text` |
| `metric-impact` | Una cifra enorme que cuenta hasta su valor | `value`, `label` |
| `notification` | Aviso de sistema con el titular dentro | `kind` (`message`, `alert`, `error`), `app`, `time`, `text` |
| `bento-grid` | Bloques desiguales que se encienden con la voz | `items` (2–4) |
| `code-diff` | Cambio de código con foco en la línea actual | `title`, `lines` (2–8; empiezan por `+` o `-`) |
| `timeline-flow` | Pasos conectados | `items` (2–5) |
| `terminal` | Comandos tecleados | `title`, `lines` (hasta 6) |
| `waveform` | La onda real de la voz | — |
| `statement` | Una frase y mucho aire | — |
| `card-deck` | Tarjetas que se empujan hacia el fondo | `items` (2–5), `label` |
| `node-flow` | Arquitectura: nodos unidos paso a paso | `items` (2–5) |
| `split-panel` | Media pantalla muestra y la otra media explica | `value` y `label`, `lines` o `items` |
| `line-list` | Lista que se ilumina línea por línea | `items` |
| `recap` | Cierre con los puntos marcados | `items` |
| `phrase-flow`, `whisper-line`, `breath`, `verses`, `soft-close` | El texto hablado, solo y con aire | — |
| `cover`, `chapter`, `pull-quote`, `marked-text`, `colophon` | Portada, capítulo, cita, subrayado y cierre de revista | `number` en `chapter` |
| `demo` | Grabación real de tu producto dentro de un marco | `clip` |
| `footage` | La grabación llena la pantalla, con el titular encima | `clip` |
| `cta` | Cierre, con cuatro variantes | `variant`, `query`, `button`, `command`, `text`, `language`, `confetti` |
| `vacio`, `muro`, `rafaga`, `tunel`, `pila`, `metrics`, `bars` | Efectos anteriores, ahora con los colores del tema | los de siempre |

`golpe`, `onda` y `buscar` siguen funcionando: son `kinetic-stack`, `waveform` y `cta` con barra de búsqueda.

**Cómo decide el modo automático**

- **Tema:** puntúa el texto del brief y del guion en cuatro caracteres y elige el tema más afín. El del último video queda bloqueado y los dos anteriores restan puntos.
- **Apertura y cierre:** nunca repiten los del video anterior. Los cierres de repositorio y de comando solo aparecen si escribiste una dirección de GitHub.
- **Escenas:** nunca se repite el mismo arquetipo en dos escenas seguidas, tampoco si lo pide el guion: la segunda cambia de forma y conserva sus datos.
- **Contenido:** una pantalla partida, una cifra o un comando solo salen si están en tu texto.
- **Historial:** `data/.contextreel/render-history.json`. Bórralo para empezar de cero. Para mantener el mismo aspecto en una serie, fija `theme`.

**Dos cosas que conviene saber**

- Un brief antiguo con `"style": "nocturno"` pasa a modo automático, con música y cortes al ritmo. Para el aspecto anterior, usa `"theme": "classic"`.
- Los videos de más de 180 s usan el motor clásico.

**Grabaciones reales**

`"visual": { "type": "demo", "clip": "app.mp4" }` muestra tu producto de verdad. `clip` es el nombre de un MP4, WebM, MOV, PNG, JPG o WebP de la carpeta que indicas con `--media-dir`:

```bash
pnpm run create examples/repos/gapto10/brief.json --script examples/repos/gapto10/guion.json --media-dir mis-grabaciones
```

- La grabación se ve entera: se acelera o se frena para durar lo que dura la frase. Graba solo lo que quieres enseñar.
- El sonido de la grabación no se usa, y no hay caja de subtítulos encima: escribe un titular parecido a lo que dice la voz.
- Deja lo importante en los dos tercios superiores: abajo van los botones de la red.
- El modo automático nunca pide una grabación: solo sale si la escribes en el guion.
- `demo` sirve en lanzamiento y explicativo; `footage`, en los cuatro tipos. El modo aislado y el estudio web todavía no las admiten.

**Plano continuo**

Con `--shot-dir carpeta/`, un archivo tuyo (`plano.js`) dibuja todo el video en una sola toma, y ContextReel pone la voz, el momento de cada palabra, la música, los efectos y el render. Es lo que conviene cuando una acción debe seguir de principio a fin. Requiere programar; guía en `docs/PLANO-CONTINUO.md` y ejemplo en `examples/plano-continuo/`. Ejecuta solo un `plano.js` tuyo o que hayas leído.

**Ritmo**

Cada video nuevo se mide al terminar: si la imagen se detiene 2 s o más, un aviso dice dónde. También mide cualquier otro MP4:

```bash
pnpm run ritmo video.mp4
```

Otras opciones:

- **Resaltar palabras:** `"headline": "Nadie *editó* este video"`.
- **Combinación de color de una escena:** `"color": "base" | "accent" | "pop" | "invert"`. Los colores de marca del brief se respetan.
- **Tu propia voz:** `--voice-dir carpeta/` con `s1.wav`, `s2.mp3`… (un audio por escena; requiere `--script`).
- **Sin música ni efectos:** `--no-music`, o `"music": false` en el brief.
- **Sincronía:** los motores locales no informan cuándo suena cada palabra. Se estima con las pausas reales del audio; en el ejemplo incluido, el error mediano fue de 0,05 s frente a un transcriptor.
- **Música:** se genera por código en cada video, sin muestras ni pistas de terceros.

---

## 5. Voz, composición y render

### 5.1 Motores de voz

Orden automático (`CONTEXTREEL_TTS=auto`): **ElevenLabs → Kokoro local → Windows SAPI → sin locución**.

El cambio automático de motor solo avanza hacia opciones locales o sin locución. Un motor que haya fallado queda fuera de las siguientes pasadas del trabajo. Si Kokoro en lote agota el tiempo, no se relanza por escena. Si falla la medición del audio, se conservan los clips y no se repite la síntesis con otro proveedor.

| Motor | Requisitos | Notas |
| --- | --- | --- |
| `elevenlabs` | `ELEVENLABS_API_KEY`, opcional `ELEVENLABS_VOICE_ID` / `ELEVENLABS_MODEL_ID` | Modo audio-first; un MP3 por escena; reintento simple ante 429/5xx. En cuentas gratuitas (probado 2026-12): voces de biblioteca como Rachel (`21m00Tcm4TlvDq8ikWAM`) pueden responder `402 paid_plan_required`, mientras Sarah (`EXAVITQu4vr4xnSDxMaL`), Adam (`pNInz6obpgDQGcFmaJgB`) y George (`JBFqnCBsd6RMkjVDRZzb`) funcionaron; la cuota gratuita es de 10 000 créditos y el ritmo real en español (~2,1 palabras/s) es más lento que el estimador del pipeline (2,75), así que un guion largo puede exceder los 7 min y forzar una segunda síntesis que consume cuota. Ver `docs/ARTICULO-DISCORD-VIDEO.md`. |
| `kokoro` | `python -m pip install --user kokoro-onnx soundfile` | Voz local (español: `ef_dora`; inglés: `af_heart`, `am_adam`, etc.). Reutiliza el modelo cacheado de HyperFrames; sintetiza todas las escenas en un solo proceso Python (`scripts/kokoro-batch.py`) y, si el caché no está, cae al `hyperframes tts` escena por escena. `CONTEXTREEL_TTS_SPEED` (0.7–1.25) regula la velocidad. |
| `sapi` | Windows + PowerShell | Respaldo con voces instaladas del sistema (`scripts/sapi-tts.ps1`). |
| `silent` | — | Video sin locución, útil para pruebas. |

Tras sintetizar, **cada clip se normaliza con FFmpeg a −16 LUFS y −1.5 dBTP** para que el volumen sea claro y uniforme entre escenas. Después se mide su duración real con `ffprobe`.

### 5.2 Composición HyperFrames

- Composición raíz `index.html` + una **sub-composición por escena** (`compositions/sN.html`), con `data-start`, `data-duration` y línea de tiempo GSAP pausada registrada en `window.__timelines`. Esto mantiene el `lint` de HyperFrames limpio y permite editar/inspeccionar cada escena por separado.
- **GSAP se copia del paquete HyperFrames** (o del paquete `gsap`, si HyperFrames falta) a `assets/gsap.min.js`: cero CDN, cero peticiones de red durante el render.
- Fuentes del sistema (`Inter` empaquetada por HyperFrames como respaldo), sin `@import` remoto.
- Zonas seguras para TikTok/Reels/Shorts en 9:16; `data-layout-ignore` solo en el fondo decorativo.
- Subtítulo único cuando la locución es corta; subtítulos por fragmentos con `visibility`/`opacity` controladas por GSAP cuando es larga.
- **Render:** `hyperframes render --format mp4 --fps 30 --quality looks`; en 1080p añade `--resolution` según el formato (portrait / 1080p / 1080p-square). La salida es H.264 + AAC.
- **Render de respaldo:** si HyperFrames falta o falla, las mismas composiciones se dibujan con un Chrome local y FFmpeg (ver 5.2.1).
- **Verificación:** `ffprobe` comprueba tamaño, códec de video, dimensiones, duración (±3 %) y pista de audio; se extrae una portada JPG del primer tramo.

#### 5.2.1 Motores de render

Orden automático (`CONTEXTREEL_RENDERER=auto`): **HyperFrames → navegador local**. El cambio deja un aviso y `project.json` guarda en `render` qué motor se usó.

| Motor | Requisitos | Notas |
| --- | --- | --- |
| `hyperframes` | `pnpm install` | Por defecto. Si se fuerza, no se cambia por otro. |
| `browser` | Chrome, Edge o Chromium, y FFmpeg | Respaldo. Usa primero el Chrome que descargó HyperFrames y después el del sistema; `CONTEXTREEL_CHROME_PATH` indica otro. No abre puertos y solo puede leer los archivos de la composición. |

- Cada video anota en `fallbacks` de `project.json` qué partes usaron un respaldo y por qué; la terminal y el estudio también lo muestran.
- Para un video: `pnpm run create brief.json --renderer browser`. Para todos: `CONTEXTREEL_RENDERER=browser` en `.env`.
- **El control de calidad completo sigue siendo de HyperFrames**, también al forzar `browser`. Si HyperFrames no está o no logra ejecutarlo, queda uno básico: errores de la página y textos cortados por el borde, más los controles propios de los temas. No mide contraste, tiempo de lectura ni márgenes.
- Los dos motores no dan archivos idénticos. El motor clásico se ve algo distinto porque cada uno trae su propia versión de Inter.

### 5.3 Presets de redes sociales con Safe Zones (`2026-Q4`)

Cada preset define márgenes seguros proporcionales (escalables a 720p y 1080p), límites de duración y etiquetado trimestral obligatorio (`quarter`, `specId`, `lastVerified`). `pnpm run doctor` y el estudio web comparan `quarter` contra el trimestre actual del sistema para avisar si un preset requiere revisión trimestral.

| Preset | Aspecto | Vigencia | Safe Zone (top / right / bottom / left) | Duración (rec. / estándar / máx.) | Notas clave |
| --- | --- | --- | --- | --- | --- |
| **`x-feed-landscape`** ★ | 16:9 | `2026-Q4` | 8 % / 7 % / 16 % / 7 % | ≤ 120 s / 140 s / 420 s* | Prioritario X. Protege barra inferior, mute y pantalla completa; autoplay sin audio (gancho 0–2 s). |
| **`x-feed-square`** ★ | 1:1 | `2026-Q4` | 8 % / 9 % / 17 % / 9 % | ≤ 120 s / 140 s / 420 s* | Prioritario X feed cuadrado. Protege controles inferiores y esquina de volumen/FS. |
| **`x-vertical`** ★ | 9:16 | `2026-Q4` | 11 % / 16 % / 24 % / 8 % | ≤ 120 s / 140 s / 420 s* | Prioritario X reproductor vertical inmersivo; gancho visual claro 0–2 s. |
| **`instagram-reels`** | 9:16 | `2026-Q4` | 14,5 % / 17 % / 35,5 % / 8 % | ≤ 90 s / 90 s / 180 s* | Incluye guía de recorte central 4:5 en la cuadrícula del perfil y columna derecha de acciones. |
| **`tiktok`** | 9:16 | `2026-Q4` | 15,5 % / 27,8 % / 36 % / 11,5 % | ≤ 60 s / 180 s / 420 s* | Safe zone más estricta (Siguiendo/Para ti, columna derecha amplia y bloque inferior alto). |
| **`youtube-shorts`** | 9:16 | `2026-Q4` | 15,5 % / 18 % / 35,5 % / 8 % | ≤ 60 s / 180 s / 180 s | Header superior más despejado, canal/título/Suscribirse abajo y tope duro de 180 s. |

*\*Superar el límite estándar emite un aviso; se puede habilitar explícitamente con `--extended-duration` (o la casilla de modo extendido en el estudio web).*

- Los presets son opcionales: los formatos genéricos `portrait`, `landscape` y `square` siguen funcionando igual.
- En el estudio web puedes activar **«Mostrar zonas seguras (preview)»** para visualizar dónde caen los botones nativos (no se quema en el MP4 final salvo usando `--debug-safe-zones` desde CLI).

---

## 6. Ejemplo real: video del artículo (Revista Tekhné)

El repositorio incluye el caso de estudio real guardado en `docs/ENCARGO-TEKHNE.md` y su producción en `docs/ARTICULO-DISCORD-VIDEO.md`:

- **Artículo:** *Evaluación del rendimiento técnico de Discord y optimización estadística de su subsistema de caché* — Gabriel Castellano, Santiago Chirinos, Jesús Gil, Andrés Guilarte y Ainhoa Hurtado (UCAB, Evaluación de Sistemas Informáticos INFO 02027, diciembre 2026).
- **Brief:** `examples/articulo-discord/brief.json`
- **Guion:** `examples/articulo-discord/guion.json` (29 escenas, modo longform, paneles de datos, cierre con divulgación de IA)
- **Comando de reproducción:**
  ```powershell
  pnpm run create examples/articulo-discord/brief.json --script examples/articulo-discord/guion.json --tts kokoro --tts-speed 0.95
  ```
- **Resultado de la corrida de referencia:** ver `docs/ARTICULO-DISCORD-VIDEO.md` (duración final, QA, rutas del MP4, hallazgos automáticos y el intento posterior con ElevenLabs bloqueado por cuota).

El video explica problema, método, resultados (ANOVA, Tukey, Levene, análisis operacional), discusión, limitaciones y conclusiones, e incluye escenas explícitas sobre **qué herramientas de IA se usaron y cómo fue el proceso**, tal como exige el encargo.

---

## 7. Encargo académico registrado (Revista Tekhné)

El enunciado completo y la rúbrica de 20 puntos están guardados en **[`docs/ENCARGO-TEKHNE.md`](docs/ENCARGO-TEKHNE.md)**. Resumen:

- **Artículo** de máximo 5 páginas: Resumen/Abstract, Introducción, Materiales y métodos (al menos dos herramientas/técnicas de clase + pruebas estadísticas como ANOVA o comparación de medias), Resultados, Discusión, Conclusiones y Bibliografía.
- **Video** de máximo 7 minutos (rúbrica: 5–7 min) explicando los aspectos clave; si se genera con IA debe mencionar **qué herramienta** y **cómo fue el proceso**.
- **Anexos** con soportes de mediciones y cálculos (ANOVA, comparación de medias, etc.).
- **Entrega:** artículo descargable + enlace del video en el aula virtual.

Criterios de la rúbrica: Introducción (1,5), Materiales y métodos (8), Resultados, discusión y conclusiones (8), Claridad al hablar (0,5), Vocabulario técnico (0,5), Volumen de la voz (0,5), Comprensión del tema y duración 5–7 min (0,5), Calidad de imagen y apoyo visual (0,5). Total: 20 puntos.

---

## 8. Arquitectura y estructura del repositorio

```text
contextreel/
├── src/
│   ├── cli.js                 # serve · create · revisar · ritmo · demo · doctor · projects
│   ├── server.js              # servidor HTTP local, API, SSE, cola de trabajos, Range
│   ├── config.js              # .env, rutas de herramientas, detección de capacidades
│   ├── web/                   # UI sin build: index.html, styles.css, app.js, favicon.svg
│   └── pipeline/
│       ├── brief.js           # normalización del brief, formatos y límites
│       ├── scriptwriter.js    # compositor local, guion explícito, validación LLM
│       ├── llm.js             # cliente OpenAI-compatible + reparación de JSON
│       ├── quality.js         # WCAG, evaluación de plan/tiempos, auto-reparaciones
│       ├── text.js · color.js # utilidades de texto y de contraste, sin dependencias
│       ├── tts.js             # ElevenLabs, Kokoro (lote/individual), SAPI, loudness
│       ├── audio.js           # ffprobe, línea de tiempo, verificación, portada
│       ├── composition.js     # HTML/CSS/GSAP HyperFrames, subtítulos y paneles
│       ├── options.js         # nombres de temas, caracteres y cierres
│       ├── themes/            # 6 temas (tokens) y su validador
│       ├── scenes/            # un archivo por arquetipo de escena
│       ├── visual/            # director de arte, plan, ajuste de texto, sincronía, música, animación y controles
│       ├── renderer.js        # elige motor de render y pasa al respaldo
│       ├── hyperframes.js     # invocaciones check / render / doctor
│       ├── browser-render.js  # respaldo: Chrome + FFmpeg
│       ├── motion-check.js    # mide las pausas del MP4 terminado
│       ├── proc.js            # ejecución de procesos y parseo de JSON
│       ├── store.js           # persistencia de proyectos
│       └── index.js           # orquestador del pipeline y bucle de auto-revisión
├── scripts/
│   ├── kokoro-batch.py        # síntesis Kokoro en lote (carga el modelo una vez)
│   ├── listen.py              # mide las palabras con Whisper (opcional)
│   └── sapi-tts.ps1           # respaldo de voz Windows SAPI
├── examples/
│   ├── brief-demo-es.json
│   ├── arquitectura/          # serie de siete videos en plano continuo
│   └── articulo-discord/      # brief.json + guion.json del video académico
├── docs/
│   ├── videos/                # registro de todos los videos, con medidas e imágenes
│   ├── PLANTILLAS-DE-PROMPTS.md
│   ├── HERRAMIENTAS.md         # herramientas externas: uso, licencias y créditos
│   ├── ENCARGO-TEKHNE.md      # enunciado y rúbrica del encargo
│   ├── PRUEBAS-WINDOWS.md      # comprobaciones pendientes en Windows
│   └── ARTICULO-DISCORD-VIDEO.md
├── test/                      # 203 pruebas unitarias/servidor + integración de render
├── .env.example
├── pnpm-workspace.yaml        # allowBuilds para esbuild/sharp (pnpm 12)
└── package.json
```

Cada proyecto generado se guarda en `data/projects/<id>/`:

```text
project.json        # brief, guion, voz, línea de tiempo, pasadas, QA, verificación
brief.json
script.json         # guion final + tiempos por escena
iterations.json     # bitácora de auto-revisión
events.ndjson       # eventos de progreso
composition/        # proyecto HyperFrames (index.html, compositions/, assets/)
reports/check-N.json
output/video.mp4
output/poster.jpg
```

---

## 9. Variables de entorno

| Variable | Uso |
| --- | --- |
| `HYPERFRAMES_FFMPEG_PATH`, `HYPERFRAMES_FFPROBE_PATH` | Rutas explícitas de FFmpeg/FFprobe. |
| `CONTEXTREEL_DATA_DIR` | Carpeta de proyectos (por defecto `./data`). |
| `CONTEXTREEL_PORT`, `CONTEXTREEL_HOST` | Puerto (4317) e interfaz (127.0.0.1) del servidor. |
| `CONTEXTREEL_RENDERER` | `auto` (defecto), `hyperframes` o `browser`. |
| `CONTEXTREEL_CHROME_PATH` | Chrome, Edge o Chromium para el render de respaldo. |
| `CONTEXTREEL_TTS` | `auto` (defecto), `elevenlabs`, `kokoro`, `sapi` o `silent`. Si se fuerza un motor no disponible, el pipeline falla con mensaje claro. |
| `CONTEXTREEL_TTS_SPEED` | Velocidad de Kokoro, 0.7–1.25 (1.0 por defecto; 0.95 usada en el video académico). |
| `CONTEXTREEL_SCRIPTWRITER` | `auto` (defecto), `llm` u `offline`. Con `llm`, si el modelo falta o falla, el video se detiene en vez de usar el compositor local. |
| `CONTEXTREEL_LLM_BASE_URL`, `CONTEXTREEL_LLM_MODEL`, `CONTEXTREEL_LLM_API_KEY` | Endpoint compatible con OpenAI para el guion. |
| `DEEPSEEK_API_KEY`, `OPENAI_API_KEY` | Atajos para configurar el LLM; `DEEPSEEK_API_KEY` asume `https://api.deepseek.com/v1` y `deepseek-chat`. |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | Voz ElevenLabs. |
| `CONTEXTREEL_WHISPER_MODEL` | Modelo de `--listen`: `small` (defecto), `medium`… |
| `CONTEXTREEL_PYTHON`, `CONTEXTREEL_POWERSHELL`, `CONTEXTREEL_SAPI_RATE` | Rutas/ajustes de los motores locales. |

Copia `.env.example` a `.env` y nunca subas `.env` al repositorio (ya está en `.gitignore`).

### Registro de gastos

Cada petición de voz o de guion deja una línea en `data/.contextreel/gastos.jsonl`: video, proveedor, modelo, caracteres o tokens, y si fue rechazada. No guarda claves, textos ni direcciones. `node src/cli.js gastos` muestra el total por video; `--json`, para una hoja de cálculo.

Los precios cambian según tu plan, así que los pones tú. Sin ellos se registran las unidades y el costo queda como «sin calcular», nunca como cero. Las voces locales cuestan 0.

| Variable | Precio en dólares de |
| --- | --- |
| `CONTEXTREEL_PRICE_VOICE_1K_CHARS` | 1000 caracteres de ElevenLabs |
| `CONTEXTREEL_PRICE_LLM_1M_INPUT` | 1 millón de tokens de entrada |
| `CONTEXTREEL_PRICE_LLM_1M_OUTPUT` | 1 millón de tokens de salida |

### Límites por trabajo

Los valores son enteros positivos; si se dejan en blanco se usa el valor predeterminado. El plazo comienza al salir de la cola del servidor o al iniciar la creación en la CLI, e incluye guion, voz, controles, render y verificación. Los límites individuales de cada operación pueden vencer antes.

| Variable | Por defecto | Máximo configurable | Qué limita |
| --- | ---: | ---: | --- |
| `CONTEXTREEL_JOB_TIMEOUT_MS` | 3600000 | 86400000 | Tiempo total en milisegundos (60 minutos por defecto). |
| `CONTEXTREEL_ELEVENLABS_MAX_CHARS` | 12000 | 1000000 | Caracteres enviados a ElevenLabs entre todas las escenas, pasadas y reintentos. |
| `CONTEXTREEL_LOCAL_TTS_MAX_CHARS` | 48000 | 1000000 | Caracteres de síntesis local acumulados, incluidos el lote y el posible respaldo por escena. |
| `CONTEXTREEL_AUDIO_CLIP_MAX_BYTES` | 10485760 | 52428800 | Audio de ElevenLabs por respuesta (10 MiB por defecto). |
| `CONTEXTREEL_AUDIO_MAX_BYTES` | 104857600 | 1073741824 | Audio de ElevenLabs entre todas las pasadas (100 MiB por defecto). |
| `CONTEXTREEL_HTTP_ERROR_MAX_BYTES` | 4096 | 65536 | Cuerpo por error HTTP de ElevenLabs o del LLM. |
| `CONTEXTREEL_LLM_MAX_BYTES` | 262144 | 1048576 | Respuesta del LLM en bytes (256 KiB por defecto); el texto del guion no puede superar 100 KiB. |
| `CONTEXTREEL_LLM_MAX_TOKENS` | 2048 | 8192 | Tokens de salida por intento. Como máximo dos intentos (4096 tokens por defecto en total), con un único plazo de 60 segundos. |

El presupuesto de caracteres no equivale al saldo de créditos del proveedor. Antes de cada pasada se comprueba si cabe el guion y cada petición descuenta caracteres antes de enviarse. Ante un error transitorio HTTP 429 o 5xx se admite un reintento si hay presupuesto; no se reenvían solicitudes tras agotar el tiempo, perder la conexión o recibir un error de cuota o autenticación. Ambos clientes rechazan redirecciones: configura la URL final del LLM.

---

## 10. Pruebas y verificación

```powershell
pnpm test               # 203 pruebas unitarias y de servidor (sin render)
pnpm test:integration   # render real de un video corto silencioso (≈30–60 s)
pnpm run doctor             # diagnóstico de motor, FFmpeg, Chrome, guion y voz
```

Cobertura de las pruebas:

- **`test/brief.test.js`**: normalización de brief, límites, marca y colores.
- **`test/quality.test.js`**: contraste WCAG de todos los estilos y colores propios, evaluación y revisión de planes (incluido longform), tiempos reales, normalización de `check`, reparaciones de lectura/contraste/densidad y retiming.
- **`test/scriptwriter.test.js`**: compositor local (español/inglés, contexto, compresión), guion estructurado, saneo de visuales, subtítulos por fragmentos, generación HTML/GSAP sin CDN, escapado de HTML, audio silencioso y densidades.
- **`test/llm.test.js`**: extracción de JSON, prompt, reintento de corrección y errores HTTP.
- **`test/security-ola-b.test.js`**: límites HTTP y de gasto, protección de claves, validación de MP3, cambio de motor, cancelación y rechazo de etapas sin invocar servicios de pago.
- **`test/security-ola-a.test.js`** y **`test/security-ola-c.test.js`**: cola, textos y guiones hostiles, límites de duración, opciones de la CLI, cierre de procesos y topes de Kokoro.
- **`test/sandbox.test.js`**: red, claves y archivos inaccesibles desde el modo aislado (se omite sin bubblewrap).
- **`test/social-quality.test.js`**: voz que explica, cortes de subtítulos, márgenes por red, panel de terminal, pronunciación y videos abandonados.
- **`test/themes.test.js`**: temas, arquetipos, historial, coherencia, sincronía y banda sonora.
- **`test/video-types.test.js`**: clasificador, los 4 tipos en todos los temas y formatos, perfiles de movimiento y subtítulos sin solapes.
- **`test/config.test.js`**: `.env`, resolución de herramientas, proveedores de voz y LLM.
- **`test/server.test.js`**: API, estáticos, validación, no fuga de secretos, SSE de error, persistencia de proyectos fallidos y streaming con `Range` de un MP4 completado.
- **`test/render.integration.js`**: pipeline real con render 720p y verificación `ffprobe`.

Evidencia de la corrida de referencia en este nodo (16-dic-2026):

- `pnpm test`: **48/48** pruebas aprobadas.
- `pnpm test:integration`: **1/1** aprobada (render real 1280×720 silencioso en 40,2 s).
- Video de ejemplo (`--project-id demo-test3`): 20,98 s, 720×1280, 1,8 MB, H.264 + AAC, 4 pasadas de QA, 1 corrección automática (`READING_TIME_ADDED`), check final limpio.
- Video académico (`--project-id articulo-discord-v2`): **365,09 s (6:05)**, 1280×720, H.264 + AAC, 22,54 MB, volumen medio −17,8 dB / pico −1,1 dB; 29 escenas, 928 palabras, 11 paneles de datos; **3 pasadas de QA aprobadas, 0 hallazgos, 0 cambios**; 5/5 checks de `ffprobe`. Detalle y evidencia en `docs/ARTICULO-DISCORD-VIDEO.md` y `entregables/`.

---

## 11. Limitaciones conocidas

- Los paneles visuales (`metrics` / `bars`) ya se renderizan en `landscape` (2 columnas), `portrait` (apilado vertical compacto dentro de la safe zone) y `square` (grid compacto); si una escena incluye demasiados ítems para la safe zone de TikTok/Reels/Shorts, el bucle de auto-revisión compacta la tipografía y avisa con `SAFE_ZONE_OVERFLOW`.
- El compositor local de contexto no “entiende” fuentes externas: para explicativos largos conviene aportar un guion estructurado o conectar un LLM. No navega URLs ni extrae PDFs/DOCX por sí solo.
- La descarga de modelos de voz y del Chrome headless depende de la red en la primera ejecución; después el render es completamente local.
- La voz Kokoro local no sustituye una locución humana profesional: para un trabajo académico conviene revisar pronunciación, ritmo y cifras antes de entregar.
- El render en CPU es aproximadamente 2× el tiempo real del video a 720p (un video de 6 min puede tardar 12–15 min); 1080p multiplica el coste.
- El render usa `quality=looks` y 30 fps fijos; no hay edición multi-pista ni música de fondo todavía.
- HyperFrames serializa renders concurrentes con un lock por usuario: la cola del servidor ya ordena los trabajos, pero no lances `pnpm test:integration` en paralelo con un render largo (el segundo esperará al primero).
- **ElevenLabs en plan gratuito (2026-12):** la API puede rechazar voces de biblioteca (`402 paid_plan_required`), la cuota es de 10 000 créditos y el ritmo real es más lento que el estimador. En modo `auto`, cuando ElevenLabs devuelve `401`/`402`/`429` o `quota_exceeded`, ContextReel clasifica el error, evita reintentos innecesarios ante cuota/auth y hace **fallback automático** al siguiente motor local disponible (Kokoro / SAPI / silencioso), dejando el aviso y el motivo en `project.json` e `iterations.json`. En modo estricto (`--tts elevenlabs`), falla con diagnóstico claro. Ver `docs/ARTICULO-DISCORD-VIDEO.md`.
- El MP4 final y las evidencias binarias/JSON **no se versionan en Git** (se regeneran con el comando documentado o quedan en la carpeta local de entregables); el repositorio remoto contiene todo el código, brief, guion y documentación necesarios para reconstruirlos.

---

## 12. Licencia

MIT © 2026-2027 Jesús Gil (Jrgil20) y colaboradores. Ver [`LICENSE`](LICENSE). Créditos de las herramientas externas: [`docs/HERRAMIENTAS.md`](docs/HERRAMIENTAS.md).
