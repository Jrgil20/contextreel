# Producción de la serie de Reels sobre repositorios

Lecciones y datos de seis videos verticales hechos entre el 31 de diciembre de 2026 y el 1 de enero de 2027. Las versiones finales son montajes a medida: **no salen de `pnpm run create`**. Los guiones de la primera versión, hecha con ContextReel, están en `examples/repos/`.

Los tiempos son de máquina, en un equipo de 2 núcleos y 8 GB sin GPU, y son aproximados.

| Video | Concepto | Tiempo | Duración |
| --- | --- | --- | --- |
| Arrow Maze | Un reto para quien mira | cerca de 1 hora, sin medir | 13,7 s |
| mus3o | Cámara libre dentro del museo 3D | casi 2 horas | 26,7 s |
| GapTo10 | La fórmula como pelea retro | 9 min | 22,4 s |
| edge-clean-copilot | El código se ordena con el wifi apagado | 10 min | 25 s |
| animated-readme-kit | El README pasa por su propio kit | 10 min | 27,2 s |

El sexto, PerspectivaHoraria, quedó solo en su primera versión.

## Qué hace que un video funcione

- **La imagen central es la acción real del producto.** Una versión de animated-readme-kit usaba una sala de emergencias como metáfora. Era llamativa, pero ajena al proyecto, y se rehízo.
- **Gancho en el primer fotograma:** un reto, una orden o una confesión, nunca una presentación.
- **Nada se repite entre videos:** voz, tipografía, paleta, música y mecánica propias.
- **El proyecto se ejecuta antes de escribir el guion.** Así salieron el rechazo real de un dato inventado en animated-readme-kit y un error de cálculo en GapTo10.
- **Los límites se dicen en pantalla.** Si es una prueba de concepto o una toma acelerada, el video lo avisa.

## Método

1. Guion y gancho primero; lista cerrada de tomas con duración.
2. Voz completa, cortada por silencios. Los cambios de imagen se colocan sobre ella.
3. Unos 20 fotogramas de prueba antes del render completo. Deben incluir la mitad de cada movimiento de cámara: ahí se cortan los títulos.
4. Si un fotograma pasa de 2 s o de 3 GB, la escena se simplifica antes de seguir.
5. Tope de 20 minutos de grabación. Al llegar, plan B: captura fija con movimiento o escena dibujada.
6. Se transcribe la mezcla final para comprobar que la voz se entiende sobre la música.

## Fallas y arreglos

| Falla | Medida | Arreglo |
| --- | --- | --- |
| El museo 3D se dibujaba entero aunque no saliera en plano | 13,8 s por fotograma | Ocultar lo que queda fuera de la sala: 0,6 s |
| Grabar 3D a 1080×1920 llenó la memoria | 5,5 GB en un proceso | Grabar a 810×1440 |
| Las tomas 3D largas se bloqueaban | 3 tandas perdidas | Tramos de 14 fotogramas, un proceso por tramo, reanudables |
| Interpolar una toma con fundido la dejó borrosa | 1 render repetido | Interpolar solo si la cámara es lo único que cambia |
| Imágenes SVG animadas fuera de control y perspectiva CSS | 2,5 s por fotograma | Capturas fijas y sin perspectiva: 0,3 s |
| `display: none` reinicia las animaciones CSS | 1 tanda de pruebas | Usar `visibility` |

## Gastos por API

**Total facturable conocido: US$ 0.** El costo de la voz de pago no se puede ver: consume créditos del servicio con el que se generó. «No visible» no significa gratis.

| Tarea | Proveedor | Uso | Estado | Unidades | US$ |
| --- | --- | --- | --- | --- | --- |
| Revisión de X | grok_4_3 por API | 1 petición | rechazada | 0 tokens recibidos | 0 (no hubo respuesta; sin factura a la vista) |
| Revisión de X | Grok 4.7 como agente | 1 encargo | completado | no visible | no visible: consume créditos del servicio |
| Voz: edge-clean-copilot | Kokoro (local) | 4 intentos | completado | 1356 caracteres | 0 |
| Voz: gapto10 | Kokoro (local) | 6 intentos | completado | 1314 caracteres | 0 |
| Voz: arrow-maze | Kokoro (local) | 2 intentos | completado | 412 caracteres | 0 |
| Voz: perspectiva-horaria | Kokoro (local) | 4 intentos | completado | 997 caracteres | 0 |
| Voz: animated-readme-kit | Kokoro (local) | 3 intentos | completado | 787 caracteres | 0 |
| Voz: mus3o | Kokoro (local) | 3 intentos | completado | 832 caracteres | 0 |
| Guion de los seis videos | local, sin API |  | completado |  | 0 |
| Música de los seis videos | local, sin API |  | completado |  | 0 |
| Render de los seis videos | local, sin API |  | completado |  | 0 |
| Voz: Arrow Maze, versión 2 | Gemini TTS | 2 locuciones | completado | unos 460 caracteres | no visible: consume créditos del servicio |
| Revisión de voz: Arrow Maze, versión 2 | evaluador de audio | 2 evaluaciones | completado | no visible | no visible: consume créditos del servicio |
| Voz: mus3o, versión 2 | Gemini TTS | 3 locuciones | completado | 1101 caracteres | no visible: consume créditos del servicio |
| Voz: GapTo10, versión 2 | Gemini TTS | 1 locución | completado | 276 caracteres | no visible: consume créditos del servicio |
| Voz: animated-readme-kit, versión 2 | Gemini TTS | 1 locución | completado | 281 caracteres | no visible: consume créditos del servicio |
| Voz: edge-clean-copilot, versión 2 | Gemini TTS | 1 locución | completado | 357 caracteres | no visible: consume créditos del servicio |
| Voz: animated-readme-kit, versión 3 | Gemini TTS | 1 locución | completado | 370 caracteres | no visible: consume créditos del servicio |

La voz local leyó 5698 caracteres en 22 generaciones, incluidas las pruebas descartadas. Con una voz de pago se cobraría cada repetición: conviene probar con Kokoro y dejar la de pago para la versión final. Las pruebas anteriores a activar el registro no aparecen.

Los videos hechos con ContextReel anotan su gasto solos; se consulta con `node src/cli.js gastos`.
