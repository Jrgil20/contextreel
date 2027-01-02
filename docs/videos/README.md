# Registro de videos

Todo lo que se hizo con ContextReel o a partir de él entre el 31 de diciembre de 2026 y el 1 de enero de 2027: **33 videos en 49 archivos**, contando las versiones descartadas. Incluye los flojos, qué fallaba y cómo se corrigió.

- **Plantillas para repetirlo:** [PLANTILLAS-DE-PROMPTS](../PLANTILLAS-DE-PROMPTS.md).
- **Datos completos:** [`registro.json`](registro.json), con duración, movimiento y huella SHA-256 de cada archivo.

Los MP4 no están en el repositorio porque pesan demasiado. Hay uno solo de ejemplo, `examples/reel-amnesia/reel.mp4`, guardado con Git LFS. La huella permite comprobar si un archivo es el que se midió, y las tiras de imágenes muestran cómo era.

## Cómo leer las tablas

- **Qué pasó** resume la opinión del autor al ver cada video. No hay datos de retención ni de público.
- **Pausa más larga** son los segundos seguidos en los que la imagen casi no cambia. Se mide con `pnpm run ritmo`.
- Una pausa corta no hace bueno a un video. Una larga sin intención suele hacerlo pesado.
- Muchas versiones finales son montajes a medida y no salen de un solo comando. Solo `examples/` dice qué se puede volver a crear.

## 1. Primeros Reels

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| dev-ai-toolkit | 1 | 25,5 s | 2,6 s | Primer video vertical de ContextReel. Sirvió como prueba técnica. |
| dev-ai-toolkit | 2 | 27,8 s | 2,2 s | **Flojo.** Correcto y sin errores, pero parecía una presentación. Se descartó. |
| dev-ai-toolkit | 3, final | 24 s | 0,5 s | **Gustó mucho.** Se rehízo desde cero con una sola idea: «Tu IA tiene amnesia». Está en `examples/reel-amnesia/`. |
| ContextReel | única | 28 s | 0,2 s | El estilo anterior llevado a la herramienta. Con el de fin de año formó un grupo de tres videos casi iguales. |
| Fin de año | 1 | 26 s | 0,6 s | **Flojo, el peor recibido.** Mensaje personal con aspecto de anuncio, y el mismo naranja y verde de los anteriores. |
| Fin de año | 2, final | 32 s | 1,5 s | **Gustó.** «La silla vacía»: sin plantilla, sin bloques de texto, una imagen que cuenta la ausencia. |

<details>
<summary>Ver las tiras de imágenes</summary>

**dev-ai-toolkit, versión 1**

![dev-ai-toolkit, versión 1](tiras/toolkit-v1.jpg)

**dev-ai-toolkit, versión 2**

![dev-ai-toolkit, versión 2](tiras/toolkit-v2.jpg)

**dev-ai-toolkit, versión 3, final**

![dev-ai-toolkit, versión 3, final](tiras/toolkit-v3.jpg)

**ContextReel (única)**

![ContextReel (única)](tiras/contextreel-v1.jpg)

**Fin de año, versión 1**

![Fin de año, versión 1](tiras/fin-de-ano-v1.jpg)

**Fin de año, versión 2, final**

![Fin de año, versión 2, final](tiras/fin-de-ano-v2.jpg)

</details>

## 2. Tipos de video

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| Explicativo | ejemplo | 23 s | 2,5 s | Comprobación de que cada tipo tiene su estructura. No se hicieron para publicar. |
| Lanzamiento | ejemplo | 18 s | 1,8 s | Ídem. |
| Historia personal | ejemplo | 28 s | 3,6 s | Ídem. Es el que más se detiene, a propósito: usa silencios. |

<details>
<summary>Ver las tiras de imágenes</summary>

**Explicativo (ejemplo)**

![Explicativo (ejemplo)](tiras/tipo-explicativo.jpg)

**Lanzamiento (ejemplo)**

![Lanzamiento (ejemplo)](tiras/tipo-lanzamiento.jpg)

**Historia personal (ejemplo)**

![Historia personal (ejemplo)](tiras/tipo-personal.jpg)

</details>

## 3. Repositorios

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| Arrow Maze | 1 | 20 s | 0,6 s | **Floja, como toda la primera tanda** (6 o 7 sobre 10): buen contenido, misma voz en los seis, poco dinamismo y sin gancho. |
| Arrow Maze | 2, final | 13,7 s | 0,5 s | **Gustó mucho.** Abre con un reto para quien mira. |
| mus3o | 1 | 23,5 s | 1,3 s | Ver Arrow Maze 1. |
| mus3o | 2, final | 26,7 s | 0,9 s | **Gustó mucho**, aunque tomó casi dos horas. De ahí salió el método para grabar 3D. |
| GapTo10 | 1 | 19 s | 2,5 s | Ver Arrow Maze 1. |
| GapTo10 | 2, final | 22,4 s | 0,1 s | Pelea retro contra la materia: la fórmula es la mecánica. Unos 9 minutos de trabajo. |
| PerspectivaHoraria | 1 | 19,5 s | 1,8 s | Quedó fuera: solo interesa a estudiantes de una universidad. |
| animated-readme-kit | 1 | 23 s | 2,7 s | Ver Arrow Maze 1. |
| animated-readme-kit | 2 | 21,5 s | 0,5 s | **Floja.** Una sala de emergencias llamativa, pero ajena al producto. |
| animated-readme-kit | 3, final | 27,2 s | 0,8 s | **Gustó.** El README cuenta cómo pasa por su propio kit: la acción real. |
| edge-clean-copilot | 1 | 25,5 s | 3,4 s | Ver Arrow Maze 1. |
| edge-clean-copilot | 2, final | 25 s | 0,8 s | **Convenció** y fijó la regla: la imagen central es lo que hace el producto. |
| STACK UP | única | 27,8 s | 0,8 s | La misma sala jugada de dos formas: a patadas y en sigilo. |

Los guiones de la primera versión están en `examples/repos/`; el método, las fallas y los tiempos, en [PRODUCCION-SERIE-REPOS](../PRODUCCION-SERIE-REPOS.md).

<details>
<summary>Ver las tiras de imágenes</summary>

**Arrow Maze, versión 1**

![Arrow Maze, versión 1](tiras/arrow-maze-v1.jpg)

**Arrow Maze, versión 2, final**

![Arrow Maze, versión 2, final](tiras/arrow-maze-v2.jpg)

**mus3o, versión 1**

![mus3o, versión 1](tiras/mus3o-v1.jpg)

**mus3o, versión 2, final**

![mus3o, versión 2, final](tiras/mus3o-v2.jpg)

**GapTo10, versión 1**

![GapTo10, versión 1](tiras/gapto10-v1.jpg)

**GapTo10, versión 2, final**

![GapTo10, versión 2, final](tiras/gapto10-v2.jpg)

**PerspectivaHoraria, versión 1**

![PerspectivaHoraria, versión 1](tiras/perspectiva-horaria-v1.jpg)

**animated-readme-kit, versión 1**

![animated-readme-kit, versión 1](tiras/readme-kit-v1.jpg)

**animated-readme-kit, versión 2**

![animated-readme-kit, versión 2](tiras/readme-kit-v2.jpg)

**animated-readme-kit, versión 3, final**

![animated-readme-kit, versión 3, final](tiras/readme-kit-v3.jpg)

**edge-clean-copilot, versión 1**

![edge-clean-copilot, versión 1](tiras/edge-clean-copilot-v1.jpg)

**edge-clean-copilot, versión 2, final**

![edge-clean-copilot, versión 2, final](tiras/edge-clean-copilot-v2.jpg)

**STACK UP (única)**

![STACK UP (única)](tiras/stack-up.jpg)

</details>

## 4. Temas sueltos

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| Guardar datos en Google Drive | única | 35,8 s | 1,2 s | Se corrigió un dato de la propuesta antes de grabar. |
| Modelos abliterated y uncensored | única | 39,6 s | 1,9 s | Explica la técnica. El gráfico de puntos es ilustrativo. |
| DeepSeek por proveedor | única | 37 s | 1,5 s | **Caduca:** depende de precios del 1 de enero de 2027. |
| Cuánto cuesta un video | 1 | 48 s | 1,6 s | **Con un dato equivocado:** atribuía a un video los tres intentos de otro. |
| Cuánto cuesta un video | 3, final | 58,9 s | 1,6 s | Dato corregido. **Caduca:** depende de tarifas. La versión 2 no se conservó. |
| Cómo funciona ContextReel | prueba | 28 s | 2,5 s | **Plano.** Lo escribió un modelo económico solo con la guía: sin errores, pero sin historia. |

<details>
<summary>Ver las tiras de imágenes</summary>

**Guardar datos en Google Drive (única)**

![Guardar datos en Google Drive (única)](tiras/byos.jpg)

**Modelos abliterated y uncensored (única)**

![Modelos abliterated y uncensored (única)](tiras/abliterated.jpg)

**DeepSeek por proveedor (única)**

![DeepSeek por proveedor (única)](tiras/deepseek-proveedores.jpg)

**Cuánto cuesta un video, versión 1**

![Cuánto cuesta un video, versión 1](tiras/costos-v1.jpg)

**Cuánto cuesta un video, versión 3, final**

![Cuánto cuesta un video, versión 3, final](tiras/costos-v3.jpg)

**Cómo funciona ContextReel (prueba)**

![Cómo funciona ContextReel (prueba)](tiras/prueba-deepseek.jpg)

</details>

## 5. Serie IA Local

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| 0. Seis fallos, cero errores | final | 24,9 s | 0,6 s | **El mejor de la serie.** Una idea, seis ejemplos y un plano que no se corta. |
| 1. Red en ceros | 1 | 39,2 s | 1,1 s | Buen contenido, sin gancho. |
| 1. Red en ceros | 2, final | 44 s | 4,3 s | Mejor gancho y voz, pero **sigue floja**. |
| 2. Prefill y decode | 1 | 37,2 s | 2 s | Buen contenido, sin gancho. |
| 2. Prefill y decode | 2, final | 41,5 s | 3,6 s | Mejor gancho y voz, pero **sigue floja**. |
| 3. LoRA o RAG | 1 | 40,7 s | 2,3 s | Buen contenido, sin gancho. |
| 3. LoRA o RAG | 2, final | 44,5 s | 3,3 s | Mejor gancho y voz, pero **sigue floja**. |
| 4. Anatomía de LoRA y QLoRA | 1 | 40,7 s | 2,6 s | Buen contenido, sin gancho. |
| 4. Anatomía de LoRA y QLoRA | 2, final | 44,5 s | 3,9 s | Mejor gancho y voz, pero **sigue floja**. |
| 5. Hard negatives | 1 | 39,7 s | 3,7 s | Buen contenido, sin gancho. |
| 5. Hard negatives | 2, final | 43 s | 3,5 s | Mejor gancho y voz, pero **sigue floja**. |
| 6. La trampa de eval_loss | 1 | 43,7 s | 2,4 s | Buen contenido, sin gancho. |
| 6. La trampa de eval_loss | 2, final | 48,5 s | 3,4 s | Mejor gancho y voz, pero **sigue floja**. |

La versión 2 mejoró la frase inicial y la voz, pero empeoró lo que más pesaba: la pausa más larga pasó de 1,1–3,7 s a 3,3–4,3 s, porque los cierres añadidos eran imágenes quietas. Además, los seis episodios compartían papel, tipografía y cuadrados, y eran metáforas en vez de pruebas.

No se rehizo. Sus causas dieron lugar a la medición de ritmo, al plano continuo y a la serie siguiente.

<details>
<summary>Ver las tiras de imágenes</summary>

**0. Seis fallos, cero errores (final)**

![0. Seis fallos, cero errores (final)](tiras/ia-local-00.jpg)

**1. Red en ceros, versión 1**

![1. Red en ceros, versión 1](tiras/ia-local-01-v1.jpg)

**1. Red en ceros, versión 2, final**

![1. Red en ceros, versión 2, final](tiras/ia-local-01-v2.jpg)

**2. Prefill y decode, versión 1**

![2. Prefill y decode, versión 1](tiras/ia-local-02-v1.jpg)

**2. Prefill y decode, versión 2, final**

![2. Prefill y decode, versión 2, final](tiras/ia-local-02-v2.jpg)

**3. LoRA o RAG, versión 1**

![3. LoRA o RAG, versión 1](tiras/ia-local-03-v1.jpg)

**3. LoRA o RAG, versión 2, final**

![3. LoRA o RAG, versión 2, final](tiras/ia-local-03-v2.jpg)

**4. Anatomía de LoRA y QLoRA, versión 1**

![4. Anatomía de LoRA y QLoRA, versión 1](tiras/ia-local-04-v1.jpg)

**4. Anatomía de LoRA y QLoRA, versión 2, final**

![4. Anatomía de LoRA y QLoRA, versión 2, final](tiras/ia-local-04-v2.jpg)

**5. Hard negatives, versión 1**

![5. Hard negatives, versión 1](tiras/ia-local-05-v1.jpg)

**5. Hard negatives, versión 2, final**

![5. Hard negatives, versión 2, final](tiras/ia-local-05-v2.jpg)

**6. La trampa de eval_loss, versión 1**

![6. La trampa de eval_loss, versión 1](tiras/ia-local-06-v1.jpg)

**6. La trampa de eval_loss, versión 2, final**

![6. La trampa de eval_loss, versión 2, final](tiras/ia-local-06-v2.jpg)

</details>

## 6. Plano continuo y serie de arquitectura

| Video | Versión | Duración | Pausa más larga | Qué pasó |
| --- | --- | ---: | ---: | --- |
| Tu fila es la lenta | prueba | 17 s | 0,6 s | Comprobó la función nueva. Está en `examples/plano-continuo/`. |
| 0. Seis golpes a mi código | final | 31 s | 0,6 s | **Aprobado.** Torre en 3D que se derrumba con el único golpe que no suena. |
| 1. Le borré la base de datos | final | 28 s | 0,3 s | **Aprobado.** Piloto de la serie. |
| 2. La base de datos es un cartucho | final | 29 s | 0,9 s | **Aprobado.** Consola de píxeles. |
| 3. «Hola» es un correo | final | 30 s | 0,1 s | **Aprobado.** Papel recortado. |
| 4. Chocar salió gratis | final | 25,5 s | 1,1 s | **Aprobado.** Edificio visto en corte. |
| 5. Cuatro poderes, dieciséis clases | final | 29,5 s | 0 s | **Aprobado.** Juguetes en 3D. |
| 6. Seis imports se colaron | final | 28 s | 0 s | **Aprobado.** Rayos X de aeropuerto. |

Código, voces, textos de publicación y pruebas: [`examples/arquitectura/`](../../examples/arquitectura/README.md). Cada episodio parte de algo ejecutado, no de una metáfora.

<details>
<summary>Ver las tiras de imágenes</summary>

**Tu fila es la lenta (prueba)**

![Tu fila es la lenta (prueba)](tiras/plano-continuo-filas.jpg)

**0. Seis golpes a mi código (final)**

![0. Seis golpes a mi código (final)](tiras/arquitectura-00.jpg)

**1. Le borré la base de datos (final)**

![1. Le borré la base de datos (final)](tiras/arquitectura-01.jpg)

**2. La base de datos es un cartucho (final)**

![2. La base de datos es un cartucho (final)](tiras/arquitectura-02.jpg)

**3. «Hola» es un correo (final)**

![3. «Hola» es un correo (final)](tiras/arquitectura-03.jpg)

**4. Chocar salió gratis (final)**

![4. Chocar salió gratis (final)](tiras/arquitectura-04.jpg)

**5. Cuatro poderes, dieciséis clases (final)**

![5. Cuatro poderes, dieciséis clases (final)](tiras/arquitectura-05.jpg)

**6. Seis imports se colaron (final)**

![6. Seis imports se colaron (final)](tiras/arquitectura-06.jpg)

</details>

## Qué fallaba y qué lo corrigió

| Falla | Dónde | Corrección |
| --- | --- | --- |
| Parecía una presentación | dev-ai-toolkit 2, prueba con modelo económico | Una sola idea contada como historia, no una lista de funciones |
| Videos distintos con el mismo aspecto | dev-ai-toolkit, ContextReel y fin de año | Un concepto visual por video; temas separados de la estructura |
| La misma voz en todos | Primera tanda de repositorios | Una voz por video. En una serie ocurre al revés: misma voz, mundo visual distinto |
| Sin gancho | Primera tanda de repositorios, IA Local 1 | El primer fotograma plantea un reto, una confesión o un problema |
| Metáfora ajena al producto | animated-readme-kit 2 | La imagen central es la acción real |
| Imagen congelada | IA Local 2 | `pnpm run ritmo` la mide y el plano continuo la evita |
| Un dato atribuido al video equivocado | Cuánto cuesta un video 1 | Comprobar de qué habla cada cifra antes de grabar la voz |
| Ideas que exageraban o citaban mal | Apuntes de la serie de arquitectura | Validar con fuentes y ejecutar la prueba antes de escribir el guion |

## Qué funcionó

1. **Ejecutar antes de escribir.** En el episodio 4 de arquitectura, cambiar `return` por `throw` dejó los choques gratis sin un solo error de TypeScript. Ese resultado escribió el guion.
2. **Una sola acción que avanza.** Los dos videos 0 tienen una idea y seis ejemplos.
3. **Una serie se reconoce por la voz y la marca**, no por repetir la imagen.
4. **El silencio también es un efecto.** En «Seis golpes», el golpe que tumba la torre es el que no suena.
5. **Rehacer, no retocar**, cuando falla el concepto. Cambiar gancho y voz no salvó a IA Local.

## Gastos

**Total facturable conocido: US$ 0.** Las voces finales consumen créditos del servicio con el que se generaron y su costo no se ve: «no visible» no significa gratis. El detalle de los primeros repositorios está en [PRODUCCION-SERIE-REPOS](../PRODUCCION-SERIE-REPOS.md#gastos-por-api).

| Voz | Proveedor | Locuciones | Caracteres |
| --- | --- | ---: | ---: |
| STACK UP | Gemini TTS | 1 | 392 |
| Guardar datos en Google Drive | Gemini TTS | 1 | 595 |
| Modelos abliterated y uncensored | Gemini TTS | 1 | 676 |
| DeepSeek por proveedor | Gemini TTS | 1 | 650 |
| Cuánto cuesta un video, con dos correcciones | Gemini TTS | 3 | 1.411 |
| IA Local, versión 1 | Kokoro (local) | varias | sin contar |
| IA Local, versión 2 | Gemini TTS | 9 | unos 5.000 |
| IA Local, video 0 | Gemini TTS | 2 | unos 560 |
| Arquitectura, episodio 1 | Gemini TTS | 1 | 420 |
| Arquitectura, episodios 2 a 6 | Gemini TTS | 5 | 2.142 |
| Arquitectura, video 0 | Gemini TTS | 1 | 448 |

## Límites de este registro

- Las opiniones son de una persona, y algunas se dieron sobre una tanda completa, no sobre cada video.
- Aquí no consta cuáles se publicaron.
- Las voces se comprobaron con transcripción automática. En el video 0 de arquitectura, el programa oyó «tomba» donde el guion dice «tumba».
