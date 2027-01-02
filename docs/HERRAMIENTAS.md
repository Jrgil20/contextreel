# Herramientas externas: qué usamos y qué no

Revisión de doce proyectos, hecha el 2 de enero de 2027 leyendo su licencia y su contenido. Las medidas son de un equipo de 2 núcleos sin GPU.

## Resultado

| Proyecto | Licencia | Decisión |
|---|---|---|
| [openai/whisper](https://github.com/openai/whisper) | [MIT](https://github.com/openai/whisper/blob/main/LICENSE) | **Integrado**, opcional: `--listen` |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | [Apache-2.0](https://github.com/heygen-com/hyperframes/blob/main/LICENSE) | **Ya en uso.** Se aprovecha además su hoja de cuadros |
| [Barty-Bart/motion-graphics](https://github.com/Barty-Bart/motion-graphics) | [MIT](https://github.com/Barty-Bart/motion-graphics/blob/main/LICENSE); [sonidos con licencia propia](https://github.com/Barty-Bart/motion-graphics/blob/main/skills/sound-effects/LICENSES.md) | **Alternativa**, sin integrar: otra forma de hacer ciertos videos. No se copió nada |
| [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) | [MIT](https://github.com/iart-ai/motion-skills/blob/master/LICENSE) | **Consulta**, sin integrar. Ojo: varias de sus skills y su motor local usan Remotion |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | [MIT](https://github.com/CloudAI-X/threejs-skills/blob/main/LICENSE) | **Consulta** para videos 3D, sin integrar. Sus consejos de velocidad no mejoraron el nuestro sin perder calidad |
| [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) | [MIT](https://github.com/kajisho5/ffmpeg-skill/blob/main/LICENSE), con partes de terceros | **Consulta** si hay que editar una grabación. Para lo demás ya usamos FFmpeg |
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | [Unlicense](https://github.com/yt-dlp/yt-dlp/blob/master/LICENSE); [los ejecutables hechos con PyInstaller, GPLv3+](https://github.com/yt-dlp/yt-dlp#licensing) | No hace falta: no usamos videos ajenos. La licencia del programa no da derechos sobre lo descargado |
| [kurbaitaev/ghost-editor](https://github.com/kurbaitaev/ghost-editor) | [MIT](https://github.com/kurbaitaev/ghost-editor/blob/main/LICENSE) | No sirve para nuestro equipo: está hecho para Mac con Apple silicon y no se ha probado en Linux |
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | [CC0](https://github.com/zhuyansen/awesome-claude-video-skills/blob/main/LICENSE) | **Consulta:** es una lista para buscar. Cada proyecto tiene su licencia |
| [AgriciDaniel/claude-shorts](https://github.com/AgriciDaniel/claude-shorts) | [MIT](https://github.com/AgriciDaniel/claude-shorts/blob/main/LICENSE), pero necesita Remotion | **Descartado por su dependencia:** [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) solo es gratis en ciertos casos |
| [mattypark/Motion-graphics-skill](https://github.com/mattypark/Motion-graphics-skill) | Sin licencia | **Descartado por licencia** |
| [LPengYang/MotionClone](https://github.com/LPengYang/MotionClone) | Sin licencia | **Descartado por licencia** |

Un repositorio público sin licencia se puede leer, pero no da permiso para copiar, modificar ni redistribuir su código.

## Consultar según el video

Estas skills no forman parte de ContextReel ni hay que instalarlas de antemano. Antes de empezar un video, mira si alguna encaja; si ninguna encaja, sigue sin ellas. Salvo lo que se mide más abajo, **no las hemos probado**: esto es lo que declara cada una.

| Si el video es… | Mira |
|---|---|
| Un producto contado en una sola toma, de 10 a 30 s | [explainer-engaging](https://github.com/Barty-Bart/motion-graphics/tree/main/skills/explainer-engaging), como alternativa a nuestro plano continuo |
| Una demo limpia de software, de 45 a 90 s | [explainer-default](https://github.com/Barty-Bart/motion-graphics/tree/main/skills/explainer-default) |
| Un anuncio rápido, de 12 a 20 s | [explainer-high-energy](https://github.com/Barty-Bart/motion-graphics/tree/main/skills/explainer-high-energy) |
| Una persona hablando a cámara | [motion-broll](https://github.com/Barty-Bart/motion-graphics/tree/main/skills/motion-broll) para los gráficos; [ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) para cortar y limpiar |
| Cualquiera que necesite efectos grabados | [sound-effects](https://github.com/Barty-Bart/motion-graphics/tree/main/skills/sound-effects): la biblioteca incluida es CC0; lo que descarga de Mixkit, no |
| Dibujado cuadro a cuadro con código | [javascript-animation](https://github.com/iart-ai/motion-skills/tree/master/skills/javascript-animation) |
| En 3D | [threejs-skills](https://github.com/CloudAI-X/threejs-skills), sobre todo física, materiales y luces |
| Ninguno de estos | [La lista de zhuyansen](https://github.com/zhuyansen/awesome-claude-video-skills), ordenada por tipo de video |

Al usar una:

1. Comprueba otra vez su licencia y la de lo que instala. Si depende de Remotion, no la uses.
2. Léela antes de ejecutarla: es código e instrucciones de otra persona.
3. Toma la técnica, no el aspecto. El concepto visual sigue siendo propio.
4. Si copias código, sonidos o fuentes, conserva su aviso de licencia y añade el crédito aquí.

## Whisper: cuándo se dice cada palabra

Sin `--listen`, el momento de cada palabra se estima con las pausas del audio. A veces toma la pausa equivocada y se desvía más de un segundo. Con `--listen`, Whisper oye cada escena y ContextReel:

1. empareja lo oído con el guion;
2. tras una pausa, ajusta la primera palabra al instante en que vuelve el sonido;
3. avisa de lo que se oye distinto, falta o sobra.

```bash
python3 -m pip install faster-whisper
pnpm run create brief.json --script guion.json --listen
```

Solo está en la línea de comandos, con voz en español o inglés y un video con tema o plano continuo. Si no se puede aplicar, avisa y sigue con la estimación.

El modelo `small` se descarga la primera vez. `CONTEXTREEL_WHISPER_MODEL=medium` usa el otro modelo probado: tarda más y dio menos avisos en tres episodios. El modo aislado sin red no puede descargarlo, pero usa el que ya tengas: ejecuta `--listen` una vez fuera de él.

### Lo medido

Con las voces de la serie de arquitectura, 47 escenas y 560 palabras:

- La estimación y la medida difieren 0,04 s en la mediana. En 50 palabras difieren más de 0,25 s; en 17, más de 0,5 s; la peor, 1,49 s.
- `small` tardó de 1,3 a 1,6 veces lo que dura la voz con el equipo libre, contando la carga del modelo. Con otros procesos en marcha, hasta 3,4 veces.
- Dio 14 avisos. Uno señala el «tomba» por «tumba» del video 0, un fallo ya conocido.

Límites:

- No hay una medida humana de referencia: que dos métodos difieran no dice cuál acierta. Como indicio, antes del ajuste, `small` se desvió 0,04 s en la mediana y 0,38 s como máximo del regreso del sonido tras una pausa. Son 29 de 32 arranques de los episodios 1, 4 y 6; los otros tres no se pudieron emparejar.
- La mayoría de los avisos son falsas alarmas: «throw no» se oye «trono». Dicen qué escuchar, no qué corregir.

### Créditos

- [Whisper](https://github.com/openai/whisper), de OpenAI: método y modelos originales. MIT, © 2022 OpenAI. Las fichas de [small](https://huggingface.co/openai/whisper-small) y [medium](https://huggingface.co/openai/whisper-medium) en Hugging Face indican Apache-2.0; las dos licencias permiten este uso.
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper), de Guillaume Klein y SYSTRAN: el programa que se ejecuta. [MIT](https://github.com/SYSTRAN/faster-whisper/blob/v1.2.1/LICENSE), © 2023 SYSTRAN. Probado con la 1.2.1.
- Modelos que se descargan: [faster-whisper-small](https://huggingface.co/Systran/faster-whisper-small) y [faster-whisper-medium](https://huggingface.co/Systran/faster-whisper-medium), conversiones de SYSTRAN. MIT.

`scripts/listen.py` y `src/pipeline/visual/listen.js` son código propio. Ni el programa ni los modelos se incluyen en este repositorio; cada quien los instala.

## HyperFrames: mirar antes de renderizar

La versión que usamos ya trae una hoja de cuadros. Con la composición creada:

```bash
pnpm exec hyperframes snapshot data/projects/<id>/composition --frames 8
```

Ocho cuadros del video 0, en 3D, tardaron 27 s; el render completo lleva minutos. Revisa ahí textos cortados, cuadros repetidos y choques antes de gastar el render.

Sigue fijado en 0.10.46. No se actualizó a 0.10.86: sus notas no mencionan una mejora que necesitemos, y cambiarlo obliga a repetir las pruebas de render.

## three.js: lo que se probó

Consejos de `threejs-performance` probados en el video 0 de arquitectura, cinco instantes. Cada medida incluye saltar al instante y capturar la imagen a 360 × 640, así que sirve para comparar, no como tiempo de render:

| Cambio | ms |
|---|---|
| Sin cambios | 584 |
| Mapa de sombras de 1024 en vez de 2048 | 585 |
| Actualizar las sombras a mano, una vez por cuadro | 586 |
| Sin suavizado de bordes | 492 |
| Sin sombras | 440 |

Lo único que ahorra empeora la imagen. No se probó congelar las sombras, porque en la escena casi todo se mueve, ni unir piezas: la escena tiene 132 llamadas de dibujo y 11.390 triángulos. Sirve como lectura si una escena futura es mucho más grande.
