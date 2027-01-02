# Hacer un video (guía para agentes)

Si tu tarea es **hacer un video**, lee solo esta página. No leas `src/`, los otros documentos ni los ejemplos: no hacen falta y gastan casi todo el presupuesto. No cambies el código del repositorio.

## Pasos

1. **Datos.** Usa solo lo que te dieron. Si falta qué contar, para quién o algún dato real, pregunta una vez, con tres preguntas como máximo. No inventes cifras, clientes ni funciones.
2. **Escribe la historia en tres frases normales**, como se la contarías a un amigo: qué le pasa a alguien, qué hace con esto y qué cambia. Si no interesa así, no lo arreglarán las escenas.
3. **Divide esa historia en escenas** y escribe `brief.json` y `guion.json` en una carpeta nueva dentro de `data/`. Lo que no quepa en la historia se queda fuera: no hay que usar todos los datos.
4. **Revisa.** Tarda un segundo y no crea voz ni video:
   ```bash
   pnpm run revisar data/mi-video/brief.json --script data/mi-video/guion.json
   ```
   - `CORRIGE`: es obligatorio.
   - `MEJORA`: arréglalo, salvo que tengas una razón; dila al final.
   - Contesta las preguntas del final. Que no haya avisos no significa que el guion sea bueno.
   - Corrige todo de una vez y repite. Máximo tres revisiones.
5. **Crea el video una sola vez**, con el mismo comando cambiando `revisar` por `create`. Espera a que termine sin lanzar otro. Con grabaciones, añade `--media-dir` y su carpeta.
6. **Para.** Di dónde quedó el MP4, qué avisos dio y qué elegiste por tu cuenta. No hagas otra versión si no te la piden.

Si termina con un MP4, está aprobado, aunque una pasada diga «con hallazgos»: son avisos que no bloquean. Un aviso sí importa: **«La imagen se detiene»**. Dilo al final, con el segundo; suele ser un inicio que se para o un cierre demasiado largo. El detalle queda en `iterations.json`, en la carpeta del proyecto; míralo solo si te lo piden.

Si `create` falla, lee el mensaje y corrige eso. Si falla dos veces por lo mismo, detente y cuéntalo.

## La idea

- Una sola frase: qué debe recordar quien lo vea.
- **Gancho:** una situación, una pregunta o un dato que solo pueda ser de este tema. Titular y voz dicen lo mismo. Escribe tres y elige uno.
- **Centro:** la acción real: qué entra, qué pasa y qué sale. Una lista de características no es una historia.
- **Tensión:** un problema al principio y su solución después. Si hay un límite real, dilo.
- **Final:** una sola acción, en una frase corta. Un cierre largo se queda congelado.
- **Una idea por video.** Si necesitas «además», son dos videos.

¿Te pidieron explícitamente un video más dinámico, con una sola acción que no se corta? Eso no se hace con escenas: lee `docs/PLANO-CONTINUO.md`. Requiere programar el dibujo.

| Flojo | Mejor | Por qué |
|---|---|---|
| Divide gastos sin esfuerzo | Van a dividir entre seis, y tú solo pediste agua | Pone a quien mira en una situación |
| Foto: detecta. Platos: reparte. | Le tomas una foto a la cuenta, y aparece cada plato | Suena a persona, no a apuntes |
| Precisión del 99 % | Pagas dos dólares, no veinte | La cifra le importa a quien mira (solo si es real) |
| Sin errores | Si queda un plato sin marcar, no cierra | Al acortar, no promete más que los datos |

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
- `voice`: hasta 12 palabras y 75 caracteres, con punto final. Frases completas, con quién hace qué y unidas con palabras («y», «pero», «si»), no con «:» ni «;». Números en letras.
- `headline`: hasta 45 caracteres. Puede repetir la voz si es corta; si no, la resume. Lo importante va entre asteriscos.
- No más de dos paneles de texto seguidos (`line-list`, `card-deck`, `bento-grid`, `metrics`, `bars`, `timeline-flow`, `node-flow`, `split-panel`). Nunca el mismo tipo dos veces seguidas, ni una grabación cada dos escenas durante todo el video.

| `videoType` | Primera escena | Centro | Última (elige una) |
|---|---|---|---|
| `product-launch` | kinetic-stack, metric-impact, notification | terminal, node-flow, metric-impact, kinetic-stack, waveform, statement, metrics, bars, demo, footage | cta con `variant` search-bar, repo-card, command-copy o minimal-handle |
| `explainer-breakdown` | split-panel, split-compare, line-list | split-panel, split-compare, line-list, card-deck, timeline-flow, bento-grid, code-diff, statement, metrics, bars, demo, footage | recap, o cta con `variant` minimal-handle |
| `storytelling-personal` | phrase-flow, breath, whisper-line | phrase-flow, whisper-line, breath, verses, footage | soft-close, o cta con `variant` minimal-handle |
| `editorial-essay` | cover, pull-quote, marked-text | chapter, pull-quote, marked-text, footage | colophon, o cta con `variant` minimal-handle |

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
| cta | `variant`; `query` (40): la dirección o el usuario, que se muestra debajo del titular, así que no la repitas en él; `button` (22), solo con search-bar o repo-card; `command` (90), solo con command-copy |

En line-list, card-deck, timeline-flow, node-flow, bento-grid y recap, `items` es una lista de textos simples. Código y comandos, solo si te los dieron.

## Ejemplo completo

Producto inventado. Copia la forma de contar, no las frases.

**Historia:** Seis amigos van a dividir la cena en partes iguales, y tú solo pediste agua. Le tomas una foto a la cuenta y cada quien marca lo suyo. Pagas dos dólares en vez de veinte.

```json
{
  "title": "Tú solo pediste agua",
  "bigIdea": "Cada quien paga lo que pidió.",
  "audience": "grupos de amigos que comen fuera",
  "goal": "que la prueben en su próxima cena",
  "context": "La app lee los platos de una foto de la cuenta. Cada persona marca los suyos en su teléfono. Si queda un plato sin marcar, la cuenta no se cierra. Ejemplo: en partes iguales serían 20 dólares; el agua cuesta 2.",
  "tone": "cercano",
  "language": "es",
  "preset": "instagram-reels",
  "duration": 28,
  "resolution": "1080p",
  "videoType": "product-launch",
  "theme": "brutalist-signal",
  "cta": "Pruébala en tu próxima cena",
  "brand": { "name": "Mitad y mitad", "handle": "@mitadymitad" }
}
```

```json
{ "title": "Tú solo pediste agua", "scenes": [
  { "headline": "Tú solo *pediste agua*", "voice": "Van a dividir la cena entre seis, y tú solo pediste agua.",
    "visual": { "type": "notification", "kind": "message", "app": "Grupo de la cena", "time": "ahora", "text": "¿Dividimos entre seis y ya?" } },
  { "headline": "Le tomas *una foto* a la cuenta", "voice": "Le tomas una foto a la cuenta, y aparece cada plato.",
    "visual": { "type": "statement" } },
  { "headline": "Cada quien *marca lo suyo*", "voice": "Cada quien marca lo suyo desde su teléfono.",
    "visual": { "type": "node-flow", "items": ["Foto de la cuenta", "Lista de platos", "Cada quien marca"] } },
  { "headline": "Pagas 2, *no 20*", "voice": "Y tú pagas dos dólares, no veinte.",
    "visual": { "type": "metric-impact", "value": "$2", "label": "por tu agua" } },
  { "headline": "Si falta un plato, *no cierra*", "voice": "Si queda un plato sin marcar, la cuenta no se cierra.",
    "visual": { "type": "kinetic-stack" } },
  { "headline": "Pruébala en *tu próxima cena*", "voice": "Pruébala en tu próxima cena.",
    "visual": { "type": "cta", "variant": "search-bar", "query": "mitadymitad.example", "button": "Probar" } }
] }
```
