# Serie de arquitectura

Siete videos verticales de 25 a 31 segundos hechos con [plano continuo](../../docs/PLANO-CONTINUO.md). Cada uno parte de algo que se ejecutó y tiene su propio mundo visual. Comparten voz, ritmo y marca.

| Carpeta | Mundo visual | Lo que se ejecutó |
| --- | --- | --- |
| `00-seis-golpes` | Torre de bloques en 3D | El derrumbe es una simulación de cuerpos rígidos. La torre es una metáfora |
| `01-sin-base-de-datos` | Dibujo plano | Sin la carpeta de infraestructura, las reglas resuelven un nivel. 74 imports entran al dominio y 0 salen |
| `02-cartucho` | Consola de píxeles | El mismo caso de uso con SQLite y con memoria: los dos terminan en 950 |
| `03-hola-es-un-correo` | Papel recortado | La clase `Email` rechaza «hola», «pepe@», «123» y el vacío |
| `04-chocar-gratis` | Edificio en corte | Con `throw` en vez de `return`: 7 choques, 0 movimientos cobrados, 0 errores de TypeScript |
| `05-cuatro-poderes` | Juguetes en 3D | Ejemplo propio: 16 clases con herencia simple; 1 clase y 4 piezas con composición |
| `06-seis-imports` | Rayos X de aeropuerto | `no-restricted-imports` sobre una versión anterior: 39 archivos, 6 avisos, ya corregidos |

Las pruebas usan copias de [Arrow Maze](https://github.com/NRC25783-G4-ArrowMaze/arrowmaze-game), un proyecto de equipo con licencia MIT, y de su backend.

## Crear un episodio

Desde la raíz del repositorio:

```bash
E=examples/arquitectura/02-cartucho
pnpm run create $E/brief.json --script $E/guion.json --shot-dir $E/plano --voice-dir $E/voz
```

- **Usa las voces incluidas.** Los dibujos leen `plano/palabras.json`, con el instante de cada palabra medido sobre esas voces. Con otra voz hay que medirlo de nuevo.
- **Los dos en 3D tardan mucho sin GPU.** El 0 necesitó unos 25 minutos en un equipo de 2 núcleos: HyperFrames agotó su tiempo y terminó el render de respaldo.
- **Las voces están comprimidas** para que pesen poco. Los videos finales usaron los originales sin comprimir, así que el archivo no será idéntico byte a byte. Comprobado con el episodio 2, creado desde esta carpeta: las 870 imágenes coinciden con las del video final (comparadas a 360 píxeles de ancho).
- Un `plano.js` es código. Léelo antes de ejecutar uno ajeno.

## Qué hay en cada carpeta

- `brief.json` y `guion.json`: la idea, las voces y los efectos de sonido.
- `plano/`: el dibujo, los datos y las fuentes.
- `voz/`: una locución por escena, creada con Gemini TTS.

Además, [TEXTOS.md](TEXTOS.md) reúne la descripción y el comentario fijado de cada video, y [`pruebas/`](pruebas/README.md), el código de los experimentos.

## Licencias de terceros

- **Three.js** (`three.module.min.js`): MIT.
- **Special Elite**, del episodio 3: Apache 2.0.
- **JetBrains Mono, Saira Stencil One, Press Start 2P, Caprasimo, Big Shoulders Display, Lilita One y Chakra Petch:** SIL Open Font License 1.1. Son versiones web, algunas recortadas a los caracteres necesarios. Avisos y texto completo en [LICENCIAS-FUENTES.txt](LICENCIAS-FUENTES.txt).
