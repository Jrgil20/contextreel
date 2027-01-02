# Plantillas de prompts

Prompts para repetir lo que funcionó en los [33 videos del registro](videos/README.md). Copia el bloque, cambia lo que está entre corchetes y pégalo en tu agente o chat de IA.

| Quieres… | Plantilla | Necesita |
| --- | --- | --- |
| Un video desde un chat normal | [1. Prompt maestro](#1-prompt-maestro) | Cualquier chat |
| Que un agente lo haga entero | [2. Encargo a un agente](#2-encargo-a-un-agente) | Un agente con acceso al repositorio |
| Comprobar tus ideas antes de gastar | [3. Validar las ideas](#3-validar-las-ideas) | Búsqueda web |
| Un video dinámico, sin cortes | [4. Plano continuo](#4-plano-continuo) | Un agente que programe |
| Una serie que no parezca un molde | [5. Serie](#5-serie) | Un agente que programe |
| La presentación de una serie | [6. Video 0](#6-video-0) | Un agente que programe |
| Arreglar un video flojo | [7. Diagnóstico](#7-diagnóstico-de-un-video-flojo) | El MP4 |
| Descripción y comentario fijado | [8. Textos para publicar](#8-textos-para-publicar) | El guion |

**De dónde salen.** La 1 es el prompt que se escribió durante el trabajo. Las demás ordenan en forma de plantilla los encargos y las correcciones reales; con esta redacción exacta todavía no se han probado. Las 4, 5 y 6 resumen el método de la serie de arquitectura.

## Antes de pedir nada

- **Da datos reales.** Con «haz un video de mi app» sale un anuncio genérico. Con «si queda un plato sin marcar, la cuenta no cierra» sale una historia.
- **Di qué no quieres repetir.** Describe tus últimos videos o pega sus títulos.
- **Revisa la idea antes que el video.** Cambiar una frase es gratis; cambiar un render, no.
- **Mira si hay una skill que encaje.** [`HERRAMIENTAS.md`](HERRAMIENTAS.md#consultar-según-el-video) dice cuál consultar según el tipo de video. Es opcional.

## 1. Prompt maestro

Devuelve `brief.json` y `guion.json` listos para usar. No dibuja nada: las escenas las anima ContextReel.

<details>
<summary>Ver el prompt completo</summary>

```text
Eres guionista y director de videos cortos. Vas a preparar los dos archivos que necesita ContextReel para hacer un video: brief.json y guion.json.

QUÉ HACE CONTEXTREEL (para que sepas qué pedirle)
ContextReel es un programa que corre en mi computadora. Lee esos dos archivos y hace, en este orden: graba la voz de cada escena, mide cuánto dura de verdad, anima las escenas al ritmo de esa voz, genera música y subtítulos, revisa que nada se corte ni se pise y entrega un MP4. No inventa imágenes con IA, no navega por internet y no abre mis enlaces: solo usa lo que tú escribas.

MIS DATOS
- Qué quiero contar: [tu producto, idea o historia, en una o dos frases]
- Para quién: [quién debería detenerse a verlo]
- Qué quiero que haga al final: [probarlo, guardarlo, escribirme, visitar una página...]
- Datos reales que puedes usar: [cifras, funciones, pasos, límites; pega aquí tu texto o tu README]
- Nombre y usuario: [marca y @usuario]
- Dirección que se mostrará al final: [página o repositorio; vacío si no hay]
- Red: [instagram-reels, tiktok, youtube-shorts, x-vertical, x-feed-square o x-feed-landscape]
- Duración en segundos: [20 a 45]
- Grabaciones que tengo: [nombres de archivo y qué se ve en cada uno; o "ninguna"]

PASO 1. REVISA MIS DATOS
Si falta qué contar, para quién o los datos reales, hazme como máximo tres preguntas y espera mi respuesta. Si falta otra cosa, elige tú y dímelo.
No inventes cifras, clientes, funciones ni testimonios. Si un dato no está en lo que te di, no lo uses.

PASO 2. DECIDE LA IDEA
a) Resume en una frase lo único que la persona debe recordar.
b) Elige un tipo de video:
   - product-launch: presentar un producto o una herramienta.
   - explainer-breakdown: explicar, comparar o enseñar pasos.
   - storytelling-personal: contar algo vivido.
   - editorial-essay: defender una opinión.
c) Escribe tres ganchos distintos y quédate con el mejor. Un buen gancho pone a quien mira dentro de una situación, una pregunta que quiere responder o un dato que le sorprende, y se entiende sin contexto. Prohibido: "¿Sabías que...?", "En este video...", "Te presento...", saludos y frases que servirían para cualquier producto.
d) La parte central enseña la acción real: qué entra, qué pasa y qué sale. Nada de metáforas ajenas al producto.
e) Di un límite real si me lo diste. Da confianza.

PASO 3. ESCRIBE EL GUION
- Entre 5 y 8 escenas. Total de palabras habladas: como máximo la duración en segundos multiplicada por 2.
- Una idea por escena. Cada "voice" tiene como máximo 12 palabras y 75 caracteres, con punto final.
- La voz suena como una persona hablando. Lee en voz alta: si no lo dirías así, cámbialo.
- Escribe los números como se dicen en "voice" ("veinte segundos") y con cifras en pantalla ("20 s").
- En la primera escena, titular y voz dicen la misma idea.
- "headline" es lo que se lee: máximo 45 caracteres, resume la voz sin copiarla palabra por palabra. Marca lo importante entre asteriscos: "Te falta *un 13*".
- No leas direcciones web en voz alta: van en la escena final.
- Alterna frases cortas y largas. La última escena pide una sola cosa.

PASO 4. ELIGE CÓMO SE VE CADA ESCENA
Cada escena lleva "visual" con un "type". Usa solo los de tu tipo de video y nunca el mismo dos veces seguidas. Tampoco más de dos paneles de texto seguidos (line-list, card-deck, bento-grid, metrics, bars, timeline-flow, node-flow, split-panel). Entre paréntesis, los campos y su máximo de caracteres.

product-launch
  Primera: kinetic-stack | metric-impact | notification
  Centro: terminal | node-flow | metric-impact | kinetic-stack | waveform | statement | metrics | bars | demo | footage
  Última: cta con variant search-bar, repo-card, command-copy o minimal-handle
explainer-breakdown
  Primera: split-panel | split-compare | line-list
  Centro: split-panel | split-compare | line-list | card-deck | timeline-flow | bento-grid | code-diff | statement | metrics | bars | demo | footage
  Última: recap | cta con variant minimal-handle
storytelling-personal
  Primera: phrase-flow | breath | whisper-line
  Centro: phrase-flow | whisper-line | breath | verses | footage
  Última: soft-close | cta con variant minimal-handle
editorial-essay
  Primera: cover | pull-quote | marked-text
  Centro: chapter | pull-quote | marked-text | footage
  Última: colophon | cta con variant minimal-handle

Campos obligatorios:
  metric-impact: value (9, con un número), label (30)
  notification: kind (message, alert o error), app (24), time (14), text (90)
  split-compare: left y right, cada uno con label (18) y text (48)
  split-panel: value (9) y label (26); o lines (hasta 7 líneas de 36); o items (2 a 4, de 26)
  line-list: items (2 a 6, de 44)
  card-deck: items (2 a 5, de 44), label (24)
  timeline-flow: items (2 a 5, de 34)
  node-flow: items (2 a 5, de 28)
  bento-grid: items (2 a 4, de 44)
  terminal: title (28), lines (hasta 6, de 40; los comandos empiezan por "$ ")
  code-diff: title (30), lines (2 a 8, de 44; empiezan por "+ " o "- ")
  metrics: items (2 o 3), cada uno con value (12) y label (46)
  bars: items (2 a 5), cada uno con label (22), value (número mayor que 0) y display (14)
  recap: items (2 a 5, de 40)
  demo y footage: clip (nombre exacto de una grabación que yo tenga)
  cta: variant; query (40) para la dirección o el usuario; button (22); command (90) solo con command-copy
  Los demás no llevan campos.

Reglas:
- En line-list, card-deck, timeline-flow, node-flow, bento-grid y recap, "items" es una lista de textos simples.
- terminal y code-diff solo si te di el comando o el código. repo-card solo si el proyecto está en GitHub; en ese caso "query" lleva usuario/repositorio, sin "github.com/". demo y footage solo si tengo la grabación.
- Cualquier cifra de metric-impact, metrics, bars o split-panel debe estar en mis datos.
- No escribas colores, tipografías ni posiciones: de eso se encarga el tema.

PASO 5. ELIGE EL ASPECTO
Elige un "theme" según el carácter del video y dime por qué en una línea:
  brutalist-signal: contundente, para un gancho fuerte
  linear-dark: producto de software, oscuro y limpio
  swiss-editorial: revista, sobrio
  terminal-noir: consola, para desarrolladores
  kinetic-minimal: pocas cosas y mucho aire
  blueprint-tech: plano técnico, para explicar cómo funciona algo
Si te digo cuál usé en mi último video, elige otro.

PASO 6. REVISA ANTES DE RESPONDER
Comprueba y corrige sin contármelo: gancho concreto; datos solo míos; ninguna "voice" pasa de 12 palabras; suma total de palabras dentro del límite; tipos de escena permitidos y sin repetirse seguidos; textos dentro de su máximo; JSON válido, sin comentarios ni comas sobrantes.

QUÉ DEBES ENTREGAR
1. La idea en una frase, los tres ganchos y cuál elegiste.
2. brief.json completo en un bloque de código, con esta forma:
{
  "title": "el gancho, máximo 50 caracteres",
  "bigIdea": "la idea que debe quedar",
  "audience": "para quién",
  "goal": "qué quiero conseguir",
  "context": "los datos reales que te di y su origen; toda cifra del video debe estar aquí",
  "tone": "cercano | energico | didactico | profesional",
  "language": "es",
  "preset": "la red",
  "duration": 30,
  "resolution": "1080p",
  "videoType": "el tipo elegido",
  "theme": "el tema elegido",
  "motionProfile": "auto",
  "cta": "la acción final",
  "brand": { "name": "marca", "handle": "@usuario" },
  "pronunciation": { "PalabraRara": "como se dice en español" }
}
   "pronunciation" solo lleva nombres o palabras en inglés que una voz en español leería mal. Si no hay, quita ese campo.
3. guion.json completo en otro bloque de código, con esta forma:
{
  "title": "igual que en el brief",
  "scenes": [
    { "headline": "texto en *pantalla*", "voice": "Lo que se dice.", "visual": { "type": "..." } }
  ]
}
4. Una lista corta de lo que elegiste por mí y de los datos que me convendría comprobar.
```

</details>

Guarda los dos archivos en una carpeta dentro de `data/` y luego:

```bash
pnpm run revisar data/mi-video/brief.json --script data/mi-video/guion.json
pnpm run create data/mi-video/brief.json --script data/mi-video/guion.json
```

Si `revisar` muestra algo en `CORRIGE` o `MEJORA`, pega esa respuesta en el mismo chat. Si en tres vueltas sigue fallando, cambia la idea.

## 2. Encargo a un agente

Sirve también con modelos económicos: la guía es corta a propósito.

```text
Haz un video con ContextReel. Lee solo docs/HACER-UN-VIDEO.md y sigue sus pasos. No leas src/ ni cambies código.

Qué contar: [una o dos frases]
Para quién: [quién debería detenerse]
Datos reales: [cifras, funciones, límites; o la ruta de un archivo]
Acción final: [una sola]
Red y duración: [instagram-reels, 28 segundos]
Mis últimos videos eran: [tema y aspecto, para no repetirlos]

Antes de escribir escenas, cuéntame la historia en tres frases normales y tres ganchos. Espera mi respuesta.
Crea el video una sola vez. No publiques ni subas nada.
```

La espera es deliberada. En la prueba con un modelo económico, el video salió sin errores y plano: faltó revisar la historia.

## 3. Validar las ideas

Úsala cuando los apuntes estén hechos con IA o de memoria. De las seis ideas de arquitectura, cinco necesitaron ajustes y una de ellas citaba un estudio que decía otra cosa.

```text
Voy a hacer videos con estas ideas. No me fío de ellas: valídalas antes de escribir nada.

[pega tus ideas]

Para cada una:
1. Veredicto: correcta, correcta con matiz, o hay que corregirla.
2. Fuente primaria con autor, fecha y URL. Si no puedes comprobarlo, escribe [NO VERIFICADO].
3. Qué palabra exagera («siempre», «imposible», «rompe») y cuál usarías.
4. Qué prueba real puedo ejecutar en [mi proyecto] para enseñarlo en pantalla.

Si una fuente no dice lo que mis apuntes afirman, dilo claramente. No propongas ideas nuevas.
```

## 4. Plano continuo

Una sola acción de principio a fin. Requiere programar el dibujo; guía en [PLANO-CONTINUO](PLANO-CONTINUO.md).

```text
Haz un video de plano continuo con ContextReel. Lee docs/PLANO-CONTINUO.md y mira un ejemplo de examples/arquitectura/.

Idea única: [qué debe recordar quien lo vea]
Hecho real que la demuestra: [un experimento, una medición o una función que puedas ejecutar]
Marca: [@usuario]

Orden de trabajo:
1. Ejecuta el experimento en una copia y enséñame el resultado. Si sale distinto a lo esperado, el guion cambia.
2. Propón la acción en una frase y el mundo visual. Tiene que poder dibujarse; «aparece un texto» no vale.
3. Escribe de 5 a 8 voces cortas, entre 24 y 31 segundos en total.
4. Dibuja y enséñame una hoja de cuadros antes del render completo. Incluye la mitad de cada movimiento de cámara.
5. Renderiza una vez. Mide el ritmo y comprueba las palabras con una transcripción.

Reglas:
- El primer fotograma tiene el titular completo y la acción en marcha.
- Ninguna pausa pasa de 1 segundo, salvo que sea buscada.
- La pantalla dice menos que la voz: una o dos palabras, cuando se oyen.
- El cierre dura menos de 4 segundos y la acción sigue hasta el último cuadro.
- El texto no tapa lo importante. El titular cabe en el recorte 3:4 de la portada.
- Si algo es una metáfora o un ejemplo, dilo en el texto que acompaña al video.
```

## 5. Serie

```text
Haz una serie de [número] videos sobre [tema]. Usa las reglas de la plantilla de plano continuo.

Ideas: [una por episodio, ya validadas]

Igual en todos: voz, marca [@usuario], duración parecida y ritmo.
Distinto en cada uno: mundo visual, color, tipografía y acción central.

Primero dame una tabla: episodio, hecho real, acción en pantalla, mundo visual y frase de gancho.
Si dos filas podrían intercambiar su imagen, cambia una.

Después haz solo el episodio 1 como piloto y espera mi opinión. No sigas hasta que lo apruebe.

Que no caduque: nada de fechas, precios ni versiones.
```

Mundos ya usados: dibujo plano sobre lima, consola de píxeles, papel recortado, edificio en corte, juguetes en 3D, rayos X y torre de bloques. Conviene no repetirlos.

## 6. Video 0

La presentación de una serie. Hazla al final, cuando ya existan los episodios.

```text
Haz el video 0 de esta serie. No es un resumen ni un índice: tiene que funcionar para alguien que no vea ninguno más.

Episodios y su resultado: [lista]

- Busca lo que une a todos y conviértelo en una sola acción que avance un paso por episodio.
- El gancho abre una pregunta que solo se responde al final.
- Rompe el patrón en el último paso: que suene, se mueva o termine distinto.
- Cada episodio ocupa unos 3 segundos: una causa y su consecuencia.
- El cierre muestra las portadas reales y dice «Empieza por el uno».
- El mundo visual no se parece al de ningún episodio.
```

| Video 0 | Qué une a los episodios | Patrón que se rompe |
| --- | --- | --- |
| IA Local | Seis fallos y un contador que sigue en cero errores | Todo falla y nada avisa |
| Arquitectura | Seis golpes a una torre | El único golpe sin ruido la tumba |

## 7. Diagnóstico de un video flojo

Mide primero:

```bash
pnpm run ritmo ruta/al/video.mp4
```

```text
Este video no me convence: [tu impresión, sin suavizar]
Este otro sí: [cuál]
Resultado de la medición de ambos: [pega la salida]

Mira los dos y dime:
1. Qué pasa en los dos primeros segundos de cada uno.
2. Dónde se detiene la imagen y si tiene sentido que lo haga.
3. Si la imagen central es la acción real o una metáfora.
4. Si el texto repite la voz.
5. Cuántas ideas tiene.

Separa lo que mediste de lo que opinas. Después recomienda una sola opción: retocar gancho, cierre y audio, o rehacer el concepto. No cambies nada todavía.
```

**Retocar sirve si la idea es buena. Si falla el concepto, rehazlo.** A IA Local se le cambiaron gancho y cierre sin tocar el centro: la voz mejoró y las pausas crecieron.

## 8. Textos para publicar

```text
Escribe el texto para publicar este video. Guion: [pega el guion]

Descripción:
- La primera línea cuenta lo que pasó, sin «en este video».
- Explica el hecho en frases cortas. Después, una acción que se pueda probar hoy.
- Termina con una pregunta concreta, no con «¿qué opinas?».
- Cuatro hashtags, específicos.

Comentario fijado:
- El matiz técnico que no cupo y dónde deja de ser cierto.
- Qué es metáfora o ejemplo propio.
- Una fuente primaria con su URL.

No prometas nada que el video no demuestre.
```

Ejemplos reales: [textos de la serie de arquitectura](../examples/arquitectura/TEXTOS.md).
