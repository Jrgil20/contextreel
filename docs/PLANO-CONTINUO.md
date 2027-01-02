# Plano continuo

Un video en una sola toma: tú dibujas la acción en `plano.js` y ContextReel pone la voz, el momento en que se dice cada palabra, la música, los efectos, el render y los controles.

Úsalo cuando **una misma acción pueda seguir de principio a fin**. Para presentar datos o listas, las escenas normales (`HACER-UN-VIDEO.md`) son más rápidas y suficientes.

`plano.js` es código. Ejecuta solo el tuyo o uno que hayas leído.

## Antes de dibujar

1. Escribe la acción en una frase: «tres filas avanzan y la tuya se atasca». Si solo sale un texto, falta la acción.
2. Que sea real si puede serlo: una simulación, un cálculo o datos de verdad, no una metáfora.
3. En una serie, conserva la voz y la marca, pero cambia el mundo visual de cada episodio.
4. Escribe 4 a 6 voces cortas. Una idea; 15 a 30 segundos.

## Archivos

```text
mi-video/
├── brief.json
├── guion.json      # escenas con headline y voice, sin visual; sound es opcional
└── plano/
    ├── plano.js    # export default async (kit) => (x, t) => { … }
    └── …           # imágenes, fuentes o bibliotecas que uses (sin descargas al dibujar)
```

```bash
pnpm run revisar mi-video/brief.json --script mi-video/guion.json --shot-dir mi-video/plano
pnpm run create mi-video/brief.json --script mi-video/guion.json --shot-dir mi-video/plano
```

Ejemplo completo: `examples/plano-continuo/`. Siete más, con datos reales, 2D y 3D: `examples/arquitectura/`.

## El dibujo

La función recibe `kit` una vez y devuelve otra que dibuja el instante `t`, en segundos. `x` es un lienzo 2D de `kit.W` por `kit.H` (1080 × 1920 en vertical).

**Todo depende de `t`.** Los fotogramas pueden pedirse en cualquier orden: no guardes estado entre uno y otro ni uses `Math.random`, `Date` o `requestAnimationFrame`. Una simulación con pasos se calcula entera al principio y luego se lee.

| `kit` | Para qué |
|---|---|
| `word("s2", "tres", 1)` | Segundo en que la voz dice esa palabra. Si no la dice, el video se detiene con un aviso |
| `scene("s2")` | `start`, `end`, `headline` y `words` de una escena |
| `total`, `beat` | Duración, y separación del pulso: 0,5 s. Las escenas empiezan en un pulso |
| `palette`, `fonts` | Colores y fuentes del tema |
| `title(x, t, [{ text, at, color }], { y, halo, until })` | Texto grande; cada línea cae en su momento |
| `ramp`, `land`, `leave`, `bounce`, `hit` | Curvas: suave, llegar, salir, rebotar, golpe que se apaga |
| `mix`, `clamp`, `random(n)`, `step` | Mezclar, limitar, azar repetible y valor por tramos |
| `blur(x, t, 5, pintar)` | Desenfoque de movimiento; `pintar(x, t)` se llama 5 veces |
| `image`, `font`, `asset` | Cargar archivos de la carpeta, con `await` |

Para 3D, guarda `three.module.min.js` en la carpeta, impórtalo con `import * as THREE from "./three.module.min.js"`, dibuja en su propio lienzo con `preserveDrawingBuffer: true` y cópialo con `x.drawImage`.

El momento de cada palabra se estima con las pausas del audio: suele acertar por una décima, pero a veces falla por más de medio segundo. Con `--listen` se mide (`docs/HERRAMIENTAS.md`). Comprueba siempre las palabras clave.

## El sonido

Opcional, en `guion.json`. Sin él, suena un golpe en cada cambio de escena.

```json
"sound": {
  "score": "pulse",
  "drop": { "scene": "s2" },
  "hits": [{ "scene": "s3", "word": "traba", "type": "impacto", "gain": 0.7 }],
  "mute": [{ "scene": "s3", "word": "traba" }]
}
```

- `score`: `beat`, `pulse` o `piano`. `drop`: dónde entra toda la música.
- `type`: impacto, golpe, toque, paso, caida, tecla, clic, burbuja, campana, subida. `after` lo mueve en segundos; `subida` termina en su momento y dura `length`.
- `mute`: silencia la música desde esa palabra hasta el final de la escena.
- Un efecto fuerte sobre una palabra clave la tapa: bájalo.

## Qué lo hace funcionar

- El primer fotograma ya tiene la acción en marcha y el titular completo.
- Algo cambia por la acción, no solo por la cámara. Un vaivén de fondo engaña a la medición, no a quien mira.
- La pantalla dice menos que la voz: una o dos palabras, en el momento en que se oyen.
- Cada escena cambia qué se mira: cerca, lejos, rápido, detenido.
- La última frase dura lo justo y la acción sigue hasta el corte.
- Texto entre el 20 % y el 65 % del alto; debajo van los botones de la red.

## Qué se revisa y qué no

Se comprueba la duración, que la composición no falle, el MP4 y las pausas. **No** se mide contraste, lectura, márgenes ni si se entiende: mira el video entero, con sonido, antes de entregarlo.
