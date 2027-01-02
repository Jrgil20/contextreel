# Herramientas externas: qué usamos y qué no

Revisión de doce proyectos, hecha el 2 de enero de 2027 leyendo su licencia y su contenido. Las medidas son de un equipo de 2 núcleos sin GPU.

## Resultado

| Proyecto | Licencia | Decisión |
|---|---|---|
| [openai/whisper](https://github.com/openai/whisper) | [MIT](https://github.com/openai/whisper/blob/main/LICENSE) | **Integrado**, opcional: `--listen` |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | [Apache-2.0](https://github.com/heygen-com/hyperframes/blob/main/LICENSE) | **Ya en uso.** Se aprovecha además su hoja de cuadros |
| [Barty-Bart/motion-graphics](https://github.com/Barty-Bart/motion-graphics) | [MIT](https://github.com/Barty-Bart/motion-graphics/blob/main/LICENSE); [sonidos con licencia propia](https://github.com/Barty-Bart/motion-graphics/blob/main/skills/sound-effects/LICENSES.md) | **Pendiente:** sus efectos CC0 pueden sustituir a los nuestros, pero hay que oírlos. No se copió ninguno |
| [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) | [MIT](https://github.com/iart-ai/motion-skills/blob/main/LICENSE) | No se integra. Su guía coincide con lo que ya medimos: evitar el pase de diapositivas. Su motor local usa Remotion |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | [MIT](https://github.com/CloudAI-X/threejs-skills/blob/main/LICENSE) | Probado, no se integra: no aceleró nuestro 3D |
| [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) | [MIT](https://github.com/kajisho5/ffmpeg-skill/blob/main/LICENSE), con partes de terceros | No hace falta: edita grabaciones y ya usamos FFmpeg directamente |
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | [Unlicense](https://github.com/yt-dlp/yt-dlp/blob/master/LICENSE) | No hace falta: no usamos videos ajenos. La licencia del programa no da derechos sobre lo descargado |
| [kurbaitaev/ghost-editor](https://github.com/kurbaitaev/ghost-editor) | [MIT](https://github.com/kurbaitaev/ghost-editor/blob/main/LICENSE) | No sirve para nuestro equipo: está hecho para Mac con Apple silicon y no se ha probado en Linux |
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | [CC0](https://github.com/zhuyansen/awesome-claude-video-skills/blob/main/LICENSE) | Es una lista. Sirve para buscar; cada proyecto tiene su licencia |
| [AgriciDaniel/claude-shorts](https://github.com/AgriciDaniel/claude-shorts) | MIT, pero necesita Remotion | **Descartado por licencia:** [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) solo es gratis en ciertos casos |
| [mattypark/Motion-graphics-skill](https://github.com/mattypark/Motion-graphics-skill) | Sin licencia | **Descartado por licencia** |
| [LPengYang/MotionClone](https://github.com/LPengYang/MotionClone) | Sin licencia | **Descartado por licencia** |

Un repositorio público sin licencia se puede leer, pero no da permiso para copiar, modificar ni redistribuir su código.

## Whisper: cuándo se dice cada palabra

Sin `--listen`, el momento de cada palabra se estima con las pausas del audio. Acierta casi siempre, pero a veces toma la pausa equivocada. Con `--listen`, Whisper oye cada escena y ContextReel:

1. empareja lo oído con el guion;
2. tras una pausa, ajusta la palabra al instante en que vuelve el sonido;
3. avisa de las palabras que se oyen distintas.

```bash
python3 -m pip install faster-whisper
pnpm run create brief.json --script guion.json --listen
```

Funciona con cualquier voz, sintética o propia. Si falta algo, avisa y sigue con la estimación. El modelo `small` se descarga la primera vez; `CONTEXTREEL_WHISPER_MODEL=medium` oye mejor y tarda más. En el modo aislado, sin red, descárgalo antes.

### Lo medido

Con las voces de la serie de arquitectura, 47 escenas y 560 palabras:

- La estimación y la medida difieren 0,05 s en la mediana. En 63 palabras difieren más de 0,25 s; en 18, más de 0,5 s; la peor, 1,49 s.
- `small` tarda de 1,3 a 1,6 veces lo que dura la voz, contando la carga del modelo en cada video.
- Encontró solo el «tomba» por «tumba» del video 0, que antes se detectó a mano.

Límites:

- No hay una medida humana de referencia. Whisper también se equivoca: antes del ajuste, en los arranques tras una pausa de los episodios 1, 4 y 6, `small` se desvió 0,04 s en la mediana y 0,38 s como máximo.
- La mayoría de los avisos son falsas alarmas: «throw no» se oye «trono». Dicen qué escuchar, no qué corregir.

### Créditos

- [Whisper](https://github.com/openai/whisper), de OpenAI: modelos y método. MIT, © 2022 OpenAI.
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper), de SYSTRAN: la versión que se ejecuta, más ligera en CPU. [MIT](https://github.com/SYSTRAN/faster-whisper/blob/master/LICENSE). Probado con la 1.2.1.

`scripts/listen.py` y `src/pipeline/visual/listen.js` son código propio. Ni el programa ni los modelos se incluyen en este repositorio; cada quien los instala.

## HyperFrames: mirar antes de renderizar

La versión que usamos ya trae una hoja de cuadros. Con la composición creada:

```bash
pnpm exec hyperframes snapshot data/projects/<id>/composition --frames 8
```

Ocho cuadros del video 0, en 3D, tardaron 27 s; el render completo lleva minutos. Revisa ahí textos cortados, cuadros repetidos y choques antes de gastar el render.

Sigue fijado en 0.10.46. No se actualizó a 0.10.86: sus notas no mencionan una mejora que necesitemos, y cambiarlo obliga a repetir las pruebas de render.

## three.js: lo que no aceleró

Consejos de `threejs-performance` probados en el video 0 de arquitectura, cinco instantes a 360 × 640, en milisegundos por cuadro:

| Cambio | ms |
|---|---|
| Sin cambios | 584 |
| Mapa de sombras de 1024 en vez de 2048 | 585 |
| Actualizar las sombras una vez por cuadro | 586 |
| Sin suavizado de bordes | 492 |
| Sin sombras | 440 |

Lo único que ahorra empeora la imagen. Unir piezas no se probó: la escena tiene 132 llamadas de dibujo y 11.390 triángulos. Sirve como lectura si una escena futura es mucho más grande.
