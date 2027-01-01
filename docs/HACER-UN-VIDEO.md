# Hacer un video (guía para agentes)

Si tu tarea es **hacer un video**, lee solo esta página. No leas `src/`, los otros documentos ni los ejemplos: no hacen falta y gastan casi todo el presupuesto. No cambies el código del repositorio.

## Pasos

1. **Datos.** Usa solo lo que te dieron. Si falta qué contar, para quién o algún dato real, pregunta una vez, con tres preguntas como máximo. No inventes cifras, clientes ni funciones.
2. **Escribe `brief.json` y `guion.json`** en una carpeta nueva dentro de `data/`.
3. **Revisa.** Tarda un segundo y no crea voz ni video:
   ```bash
   pnpm run revisar data/mi-video/brief.json --script data/mi-video/guion.json
   ```
   - `CORRIGE`: es obligatorio.
   - `MEJORA`: arréglalo, salvo que tengas una razón; dila al final.
   - Corrige todo de una vez y repite. Máximo tres revisiones.
4. **Crea el video una sola vez**, con el mismo comando cambiando `revisar` por `create`. Espera a que termine sin lanzar otro. Con grabaciones, añade `--media-dir` y su carpeta.
5. **Para.** Di dónde quedó el MP4, qué avisos dio y qué elegiste por tu cuenta. No hagas otra versión si no te la piden.

Si `create` falla, lee el mensaje y corrige eso. Si falla dos veces por lo mismo, detente y cuéntalo.

## La idea

- Una sola frase: qué debe recordar quien lo vea.
- **Gancho:** una situación, una pregunta o un dato que solo pueda ser de este tema. Titular y voz dicen lo mismo. Escribe tres y elige uno.
- **Centro:** la acción real: qué entra, qué pasa y qué sale. Una lista de características no es una historia.
- **Tensión:** un problema al principio y su solución después. Si hay un límite real, dilo.
- **Final:** una sola acción.

| Flojo | Mejor | Por qué |
|---|---|---|
| Deja de encadenar prompts | Dos materias, la misma hora | Pone a quien mira en una situación |
| −16 LUFS, ±3 %, 30 fps | 7 de cada 10 estudiantes | La cifra le importa a quien mira (solo si es real) |
| Revisa, corrige y comprueba | Si un texto se corta, lo acorta y vuelve a medir | Cuenta qué pasa |

## Brief

```json
{
  "title": "el gancho, hasta 50 caracteres",
  "bigIdea": "la idea que debe quedar",
  "audience": "para quién",
  "goal": "qué se quiere conseguir",
  "context": "los datos reales y su origen; toda cifra del video debe estar aquí",
  "tone": "cercano | energico | didactico | profesional",
  "language": "es",
  "preset": "instagram-reels | tiktok | youtube-shorts | x-vertical | x-feed-square | x-feed-landscape",
  "duration": 30,
  "resolution": "1080p",
  "videoType": "ver la tabla",
  "theme": "ver la lista",
  "cta": "la acción final",
  "brand": { "name": "marca", "handle": "@usuario" },
  "pronunciation": { "PalabraRara": "como se dice en español" }
}
```

Temas: `brutalist-signal` contundente · `linear-dark` software, oscuro · `swiss-editorial` revista · `terminal-noir` consola · `kinetic-minimal` mucho aire · `blueprint-tech` plano técnico.

## Guion

```json
{ "title": "igual que en el brief", "scenes": [
  { "headline": "texto en *pantalla*", "voice": "Lo que se dice.", "visual": { "type": "statement" } }
] }
```

- De 5 a 8 escenas. Palabras habladas en total: como máximo, la duración por 2.
- `voice`: hasta 12 palabras y 75 caracteres, con punto final, como habla una persona. Números en letras.
- `headline`: hasta 45 caracteres. Resume la voz sin copiarla; lo importante va entre asteriscos.
- No más de dos paneles de texto seguidos (`line-list`, `card-deck`, `bento-grid`, `metrics`, `bars`, `timeline-flow`, `node-flow`, `split-panel`). Nunca el mismo tipo dos veces seguidas.

| `videoType` | Primera escena | Centro | Última |
|---|---|---|---|
| `product-launch` | kinetic-stack, metric-impact, notification | terminal, node-flow, metric-impact, kinetic-stack, waveform, statement, metrics, bars, demo, footage | cta: search-bar, repo-card, command-copy, minimal-handle |
| `explainer-breakdown` | split-panel, split-compare, line-list | split-panel, split-compare, line-list, card-deck, timeline-flow, bento-grid, code-diff, statement, metrics, bars, demo, footage | recap; cta: minimal-handle |
| `storytelling-personal` | phrase-flow, breath, whisper-line | phrase-flow, whisper-line, breath, verses, footage | soft-close; cta: minimal-handle |
| `editorial-essay` | cover, pull-quote, marked-text | chapter, pull-quote, marked-text, footage | colophon; cta: minimal-handle |

Campos de `visual`, con su máximo de caracteres. Los tipos que no aparecen no llevan campos.

| `type` | Campos |
|---|---|
| metric-impact | `value` (9, con un número), `label` (30) |
| notification | `kind` (message, alert, error), `app` (24), `time` (14), `text` (90) |
| split-compare | `left` y `right`, cada uno con `label` (18) y `text` (48) |
| split-panel | `value` (9) y `label` (26); o `lines` (hasta 7, de 36); o `items` (2 a 4, de 26) |
| line-list | `items` (2 a 6, de 44) |
| card-deck | `items` (2 a 5, de 44; una cada 1,5 s), `label` (24) |
| timeline-flow | `items` (2 a 5, de 34) |
| node-flow | `items` (2 a 5, de 28) |
| bento-grid | `items` (2 a 4, de 44) |
| terminal | `title` (28), `lines` (hasta 6, de 40; los comandos empiezan por `$ `) |
| code-diff | `title` (30), `lines` (2 a 8, de 44; empiezan por `+ ` o `- `) |
| metrics | `items` (2 o 3) con `value` (12) y `label` (46) |
| bars | `items` (2 a 5) con `label` (22), `value` (mayor que 0) y `display` (14) |
| recap | `items` (2 a 5, de 40) |
| demo, footage | `clip`: nombre exacto de una grabación que exista |
| cta | `variant`, `query` (40), `button` (22), `command` (90, solo con command-copy) |

En line-list, card-deck, timeline-flow, node-flow, bento-grid y recap, `items` es una lista de textos simples. Código y comandos, solo si te los dieron.
