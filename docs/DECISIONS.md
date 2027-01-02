# Decisiones de ContextReel

Decisiones tomadas durante la remediación de seguridad (2026-12-31). «Tomada» significa que ya está en el código de la rama; «Por confirmar» espera la respuesta del autor.

## Por confirmar

| # | Decisión | Qué hace hoy el código | Recomendación |
| --- | --- | --- | --- |
| D-1 | ¿Puede un guion activar por sí solo el modo largo? | Sí, como documenta el README. El plan pedía exigirlo en el brief o la CLI (`X-9f295bd5e8`). La duración del brief limita el resultado en ambos casos. | Mantenerlo: quitarlo rompería guiones existentes y el gasto ya está acotado. |
| D-2 | Topes por video: 12 000 caracteres de ElevenLabs y 60 minutos | Son los valores predeterminados y se cambian en `.env`. | Mantenerlos: un guion de 6 minutos usa unos 5 800 caracteres y puede necesitar dos pasadas. |
| D-3 | Validación en Windows | `taskkill`, la detección de enlaces y la ruta `LOCALAPPDATA` están escritas, pero no se han ejecutado en Windows. | Probar un video y una cancelación en la PC Windows antes de publicar una versión. |

## Tomadas

- **Motor de voz forzado no disponible:** error claro antes de escribir el guion, en vez de un video mudo.
- **Guion o duración sin aprobar:** el proceso se detiene. Si la voz ya se generó, el audio se conserva.
- **Segunda pasada de voz:** solo se hace si el guion acortado cabe al ritmo real medido; si no, se detiene sin volver a gastar.
- **Videos de 10 a 15 segundos:** pueden perder uno o dos puntos clave, porque cada escena dura al menos 2,7 segundos.
- **Tolerancia de 0,25 s:** la voz real y las pausas de lectura pueden superar en 0,25 s el margen del brief, nunca el máximo de la red social.
- **Drenaje de 5 s en `runCommand`:** si un proceso termina y un descendiente retiene sus tuberías, se espera 5 s y se cierra el grupo. Podría perderse salida tardía de ese descendiente; sin este límite bloquearía la única plaza de la cola.
- **Plazo de Kokoro:** se comprueba antes y después de cada llamada al modelo, no tras escribir el último audio, porque el trabajo ya está completo. El plazo común del video sigue vigente.
- **Telemetría de HyperFrames desactivada:** también su búsqueda de actualizaciones y sus instalaciones automáticas. Quien las quiera puede definir esas variables en `.env`.
- **Claves del equipo:** los subprocesos no reciben variables con nombre de credencial (`KEY`, `TOKEN`, `PASS`, `PWD`, `AUTH`…) ni direcciones con contraseña, salvo las de proxy. Es una lista de exclusión: un nombre poco común podría escaparse.
- **Modo aislado opcional en Linux:** `scripts/sandbox.sh`, con bubblewrap. Se eligió frente a Docker porque no necesita un servicio con permisos de administrador y se pudo probar de verdad.
- **`ws` forzado a 8.23.4 o posterior (rama 8):** HyperFrames 0.10.46 arrastra la 8.23.2, con dos avisos altos. Se quita cuando HyperFrames lo resuelva.

## Calidad para redes (2026-12-31)

- **La voz explica en vez de repetir el titular.** El compositor local lee la explicación completa o una frase entera de ella; si el video no cabe en la duración pedida, vuelve al titular antes de quitar puntos.
- **Un aviso de margen no recorta texto.** Antes, los avisos `outside_safe_zone` se trataban como falta de espacio y dejaban titulares sin sentido. Acortar no mueve el texto, así que ahora se informa y no se toca.
- **Márgenes de TikTok, Reels y Shorts** alineados con las zonas de HyperFrames 0.10.46. La franja inferior vacía es deliberada: ahí van los botones y la descripción. El preset `tiktok` cumple las tres.
- **Pronunciación solo en Kokoro en español**, comprobada con sus fonemas, no de oído. ElevenLabs y SAPI reciben el texto original.
- **Trabajos en curso con PID:** permite distinguir un video que crea la terminal de uno abandonado.

## Estilo `impacto` (2026-12-31), hoy tema `brutalist-signal`

- **Motor aparte, no otra plantilla.** Reutiliza guion, voz, control de calidad y render, pero dibuja en una sola composición: los efectos que cruzan escenas (cámara, barridos, música) no caben en sub-composiciones.
- **Cortes en el pulso (120 BPM).** Cada escena se redondea al medio segundo. A cambio, el video puede durar algo más que la voz.
- **Avisos de lectura sin corrección automática.** Alargar una escena rompería el ritmo; el aviso queda en el informe. Los errores siguen deteniendo el video. Solo un error de contraste cambia la paleta: un aviso suele ser una palabra a medio aparecer, y repintar por eso cambiaba los colores de marca.
- **Márgenes laterales del 6 % en Reels**, y 13 % a la derecha en TikTok, Shorts y X vertical. Es menos que el margen de los otros estilos, para que el texto sea grande; los subtítulos sí respetan el margen completo.
- **Se corrigió `pnpm create` en toda la documentación.** Ese comando nunca ejecutó ContextReel: pnpm buscaba en internet un paquete `create-…` con el nombre del archivo.

## Temas y director de arte (2026-12-31)

- **Todo brief sin `theme` pasa a automático, aunque tenga `style`.** Es lo pedido y lo que rompe la repetición. El `style` antiguo solo da un pequeño empujón a su tema más parecido; `theme: "classic"` conserva el aspecto anterior.
- **Más de 180 s, motor clásico.** Los cortes al ritmo y una sola composición no están pensados para lecciones largas.
- **Historial en la carpeta de datos** (`data/.contextreel/`), no en la raíz: es la única carpeta que el modo aislado puede escribir. Solo se anotan los videos terminados.
- **Lo que fija el autor gana al historial.** Un tema, una apertura o un cierre escritos en el brief o el guion se respetan aunque repitan los del video anterior, con un aviso. La excepción es repetir arquetipo en escenas seguidas: ahí se cambia la segunda y se conservan sus datos.
- **El director no inventa contenido.** Sin una comparación, una cifra o una dirección en el texto, esas escenas no aparecen.
- **Menos de 4 escenas en más de 15 s es un aviso, no un error:** no hay nada que variar; hace falta más guion.
- **Contraste en tonos medios.** La corrección elegía blanco sobre grises y naranjas donde el negro se lee mejor. Corregido también para el motor clásico.

## Tres capas: tipo, movimiento y tema (2026-12-31)

- **Un tipo escrito en el brief manda sobre el guion; el automático se adapta a él.** Si fijas `storytelling-personal`, una tarjeta del guion se redibuja como texto. Sus datos de tarjeta dejan de verse, pero la voz no cambia.
- **Orden: brief, LLM, clasificador local.** El clasificador funciona sin claves ni red. Sin pistas en el texto, elige explicativo.
- **`metrics`, `bars` y `statement` se comparten** entre lanzamiento y explicativo, porque son datos y no estructura. Los otros dos tipos no comparten escenas.
- **`brutalist-signal` pesa menos en lanzamientos.** Era casi siempre el elegido y los videos volvían a parecerse. Se puede fijar a mano.
- **La tarjeta de repositorio es ahora el cierre menos probable** con dirección de GitHub; antes van el comando y la búsqueda.
- **Cada tipo tiene su música** (ritmo, piano o pulso). No se pidió, pero con la misma base sonaban iguales.
- **El Reel de ejemplo fija `motionProfile: "theme"`** para conservar su aspecto.

## Grabaciones reales y registro de gastos

- **Las grabaciones se convierten en imágenes antes del render** (hasta 30 por segundo y 450 por escena; antes 15, que se notaba a saltos al lado del resto del video). Así cada fotograma depende solo del tiempo y el navegador no tiene que buscar dentro de un video.
- **La carpeta se indica con `--media-dir` y el guion solo lleva el nombre del archivo:** un guion ajeno no puede leer otras rutas. Tampoco se siguen enlaces simbólicos hacia fuera de la carpeta.
- **Las escenas con grabación no llevan caja de subtítulos.** Taparía lo que se muestra; el titular lleva el mensaje, así que conviene que diga casi lo mismo que la voz.
- **`demo` puede bajar hasta la zona de los botones de Instagram.** Con el margen completo la grabación quedaba ilegible. Lo importante debe ir en sus dos tercios superiores.
- **No se inventan grabaciones.** El modo automático no las propone; sin la carpeta, el video se detiene con un mensaje.
- **El costo se calcula con precios del usuario.** Un precio fijo en el código quedaría viejo sin avisar. Lo desconocido es `null`, no cero.
- **La voz local se anota al empezar cada pasada.** Si el guion se acorta y se vuelve a leer, cuentan las dos lecturas, porque con una voz de pago se cobrarían las dos.
- **Una petición rechazada se anota con 0 caracteres.** Se supone que el proveedor no la cobra; [NO VERIFICADO] para cada plan.

## Revisión del guion para modelos económicos (2027-01-01)

- **El ahorro está en leer menos.** En la única medición con DeepSeek, cerca del 97 % de los tokens fueron lecturas de caché y el proceso de video ocupó 72 s de 24 min. Por eso hay una guía de una página y un comando que responde sin voz ni render.
- **Reglas, no otro modelo.** Son gratis, dan siempre el mismo resultado y dicen qué cambiar.
- **Solo bloquea lo objetivo.** Lo que el sistema recortaría o cambiaría en silencio es `CORRIGE`. El estilo es `MEJORA`.
- **No puntúa la historia.** Un número daría una seguridad falsa; se hacen cuatro preguntas. Una prueba con DeepSeek pasó limpia con un guion plano; por eso el mensaje final ya no suena a visto bueno.
- **`create` no cambia.** La revisión es un paso aparte y los guiones anteriores siguen funcionando.
- **Un titular que copia la voz no es un aviso.** Se iba a marcar, pero es lo habitual en los guiones que mejor funcionaron.
- **«Apuntes» se mide por «:» y «;».** No se analiza si la frase tiene verbo: haría falta un analizador y fallaría con frases cortas que suenan bien.
- **Umbrales provisionales.** Se ajustaron con nueve guiones del repositorio y uno de DeepSeek: los mismos con los que se probaron. Falta medir con guiones nuevos.

## Ritmo y plano continuo (2027-01-01)

Una serie de seis episodios pasó todos los controles y aun así resultó plana. Su video de presentación, hecho fuera de ContextReel en un solo plano, gustó más. Al medirlos, los seis episodios se detenían más de 3 s y la presentación, 0,6 s.

- **El movimiento se mide en el MP4, no en la composición.** Un cierre congelado se ve bien en cualquier imagen suelta. `ritmo` mide también videos hechos con otra herramienta.
- **Avisa, no bloquea.** Una pausa puede ser buscada, y moverse no es lo mismo que interesar.
- **El límite de 2 s es provisional.** Separa los seis episodios de la presentación y de las versiones finales de otros diez videos, pero son los mismos con los que se ajustó. No hay datos de retención.
- **El plano continuo dibuja todo el video en un archivo del autor.** ContextReel pone voz, momento de cada palabra, pulso, música, efectos, render y controles. Con escenas separadas no había forma de que una acción siguiera de principio a fin.
- **`plano.js` es código y solo entra por `--shot-dir`.** Ni el brief, ni el guion, ni el estudio web pueden pedirlo.
- **Un plano no usa los controles de variedad ni de tema** ni entra en el historial: no tiene escenas que comparar. HyperFrames tampoco ve lo que se mueve dentro de un lienzo; eso lo cubre la medición del MP4. Contraste, márgenes y lectura del texto los revisa una persona.
- **«El titular repite la voz» sigue sin ser un aviso.** Era un síntoma en la serie, pero también ocurre en guiones que funcionaron.
- **Una grabación cada dos escenas sí es un aviso, desde cuatro veces.** Los ejemplos buenos llegan a tres; los seis episodios, a cuatro o cinco.
- **Sin grabaciones a pantalla completa en la apertura y el cierre.** Se pensó, pero el plano continuo cubre esa necesidad sin cambiar las escenas.

## Reglas comunes de los respaldos (2027-01-01)

- **Lo forzado no se cambia.** Ya valía para voz y render; el guion con LLM forzado usaba el compositor local sin detenerse.
- **Un respaldo siempre se anuncia** y queda en `fallbacks` de `project.json`: un video terminado no debe ocultar que salió con menos calidad.
- **Primero un reintento, si el fallo es pasajero** (429 o 5xx). Una clave incorrecta no se reintenta.
- **Sin respaldo automático hacia otro servicio de pago:** enviaría el texto a otra empresa y podría cobrarse sin que nadie lo decidiera.
- **FFmpeg no tiene respaldo.** Todo depende de él; sin él, el trabajo se detiene al empezar.
- **Un presupuesto agotado no activa respaldos.** Es un límite puesto a propósito, no una avería.

## Render de respaldo (2027-01-01)

- **HyperFrames sigue por defecto.** El respaldo entra solo si falta o falla, con un aviso. Forzar `hyperframes` o `browser` desactiva el cambio automático.
- **Mismas composiciones, no otra plantilla.** El respaldo mueve las líneas de tiempo de GSAP al instante de cada fotograma y captura la página. Así un tema nuevo sirve para los dos.
- **Sin Puppeteer ni Remotion.** Chrome se controla por una tubería privada con las funciones de Node. Solo se añade `gsap`, la misma versión que trae HyperFrames, para que el respaldo funcione sin él.
- **El navegador solo lee la carpeta de la composición.** Cualquier otra petición se rechaza y detiene el render. Si el sistema no permite el aislamiento propio de Chrome, se abre sin él.
- **El control básico no equivale al completo.** Cuando HyperFrames no puede revisar, el video sale con un aviso que dice qué no se midió.
- **Un rechazo del control no activa el respaldo.** Una composición con errores debe corregirse, no dibujarse con otro motor.

## Límites conocidos

- **Borrar la carpeta de datos durante un trabajo aislado:** la creación recursiva de carpetas de Node entra en bucle porque el punto de montaje ya no existe. No afecta al modo normal; al detener el comando se cierra todo.
- Chrome crea su propio grupo de procesos. Si hay que cerrar HyperFrames con SIGKILL, Chrome podría quedar huérfano.
- HyperFrames deja un proceso auxiliar con Chrome listo durante 5 minutos después de cada revisión; se comprobó que se cierra solo.
- El tope de caracteres no garantiza que quede saldo en ElevenLabs.
