# Cierre de la remediación de seguridad — ContextReel

- **Fecha:** 2026-12-31
- **Base:** [`auditoría`](2026-12-30-auditoria-seguridad.md) y [`plan`](2026-12-30-plan-remediacion-seguridad.md)
- **Decisiones:** [`docs/DECISIONS.md`](../DECISIONS.md)
- **Resultado:** 43 de 43 hallazgos y 4 de 4 primitivas implementados. Dos de ellos (`X-97d6cc2fc3` y `X-5dac1dc8f8`) no se han validado en Windows; ver la [lista de pruebas](../PRUEBAS-WINDOWS.md).

La rama original quedó en una sesión que no se pudo retomar. Las olas B y C se recuperaron de los diffs conservados; la Ola A, `job.js` y las pruebas se reescribieron y se revisaron de nuevo.

## Correcciones al PR #2

| ID | Control |
| --- | --- |
| `X-00b85bfac0` | El tope se comprueba otra vez tras leer la petición. |
| `F-e8e8414388` | La CLI rechaza opciones desconocidas. |

## Ola A

| ID | Control |
| --- | --- |
| `F-b410d1a273` | Conjunto de claves, corte al llegar a 5 puntos y máximo de 500 elementos leídos. |
| `F-632746d904` | `findFormat`, `resolvePreset` y `styleForBrief` solo aceptan propiedades propias. |
| `X-f28eeadf9f` | Reparto equilibrado solo hasta 120 palabras; por encima, división lineal. |
| `F-9a3f47c8bd` | `trimTrailingPunctuation` lineal y tope de 4000 caracteres por locución. |
| `X-a79c2d0a96` | La compresión sigue hasta caber o agotar el texto; lo imposible se rechaza al entrar. |
| `X-f5880a6539` | Mismos controles que `F-9a3f47c8bd` y `F-632746d904`. |
| `X-9f295bd5e8` | Topes por campo y rechazo de guiones imposibles o del doble de lo permitido. El modo largo activado por el guion se mantiene (D-1). |
| `X-f41199ba15` | Mismos controles que `X-f28eeadf9f`. |
| `X-8259bbcb08` | La estimación aplica el mínimo de 2,7 s por escena. |
| `X-5d187ff586` | Tope de 4000 caracteres también para el LLM. |
| `X-7cbeb8dc59` | Las pausas de lectura se reparten dentro del límite del brief y de la red. |
| `X-7726908928` | Mismo control que `X-7cbeb8dc59`. |
| `X-627e6b7f4f` | Usa `trimTrailingPunctuation`. |

## Ola B

| ID | Control |
| --- | --- |
| `F-2b92cc9d22` | Se detiene tras las etapas A y B si no están aprobadas. |
| `F-1513a9a8f0` | Lectura por partes con tope de 256 KiB y `max_tokens`. |
| `F-bf7bfd74f9` | Caracteres y plazo compartidos; sin reenvío de pago tras timeout o caída. |
| `F-e6b7f5764f` | 10 MiB por clip y 100 MiB por video. |
| `X-6983bcf996` | Errores leídos hasta 4 KiB, conservando su clasificación. |
| `X-b9b171d418` | El timeout del lote no relanza Kokoro por escena. |
| `X-1936bd2a48` | Plazo único; los MP3 pagados no se borran. |
| `F-13b92de6f5` | Valida tipo y cabecera MP3; FFmpeg solo abre archivos locales con formato fijado. |
| `X-89397429d0` | La segunda pasada usa el motor que funcionó. |
| `X-5e7e1f93da` | Los motores fallidos quedan excluidos del trabajo. |
| `X-9e9ca68b68` | Plazo común hasta la verificación; cerrar el servidor cancela el trabajo. |
| `F-031ca25ade` | Extracción lineal con tope de 100 KiB. |
| `X-2f932598af` | Mismo lector que `X-6983bcf996`. |
| `X-37edc9cd91` | `redirect: "error"`. |
| `X-6e317daf6c` | Redacción común de claves. |
| `X-83f109c437` | Dos intentos con un plazo único de 60 s y sin repetir la respuesta inválida. |
| `F-f1c0b3432b` | `redirect: "error"`. |
| `F-61cb44be97` | Redacción común, también con espacios o clave cortada por el tope. |

## Ola C

| ID | Control |
| --- | --- |
| `X-97d6cc2fc3` | Carpeta privada y rechazo de enlaces. **Sin validar en Windows.** |
| `X-b63c929a75` | Topes de caracteres, fragmentos, profundidad y tiempo. |
| `X-b199095d70` | Captura limitada y cierre del proceso si se excede. |
| `X-adf56de6ab` | `childEnv` en ffprobe y ffmpeg. |
| `X-5dac1dc8f8` | SIGTERM, SIGKILL y cierre del grupo de procesos. **Sin validar en Windows.** |
| `F-e16cc14e68` | `childEnv` en la normalización de audio. |

## Dependencias

`pnpm audit` señaló dos avisos altos en `ws` 8.23.2, que llega por HyperFrames: [GHSA-8862-65x6-997w](https://github.com/advisories/GHSA-8862-65x6-997w) y [GHSA-25qv-j4h4-x525](https://github.com/advisories/GHSA-25qv-j4h4-x525). Se fuerza la 8.23.4 y la auditoría queda sin avisos.

## Privacidad y modo aislado

- HyperFrames traía activadas la telemetría y la búsqueda de actualizaciones. ContextReel las desactiva en todos sus subprocesos.
- Los subprocesos ya no reciben otras claves del entorno del usuario.
- `scripts/sandbox.sh` (Linux) oculta la carpeta personal, corta la red y limita la escritura a la carpeta de datos. Probado con `demo` y `create` sin red, el estudio con `--red` y una cancelación sin procesos huérfanos. No probado con ElevenLabs ni un LLM.
- Kimi K3 revisó la rama y la aprobó con observaciones. Corregido después: el modo aislado fallaba si existía `.env`, una carpeta de datos mal elegida anulaba el aislamiento y algunas claves (`PGPASSWORD`, `DATABASE_URL`…) llegaban a los subprocesos.
- Segunda ronda de Kimi K3 sobre `a82f5bd`: aprobado, sin fallos pendientes. Retiró su aviso sobre colores inválidos, que un usuario no podía provocar; la CLI ahora los rechaza con un mensaje claro.
- Hallado al preparar las pruebas de Windows: un video interrumpido desaparecía del historial porque el trabajo borraba su registro inicial (también en `main`). Corregido y con prueba; es posterior a la aprobación de Kimi K3.
- Una carpeta ajena que ya contenga `projects/` se acepta como carpeta de datos.
- [NO VERIFICADO] Observó una única conexión a 162.159.140.245 (Cloudflare) en el primer render, sin poder atribuirla.
- Las pruebas de aislamiento se omiten donde no haya bubblewrap; en la CI de GitHub sí se ejecutaron.

## Verificación

- `pnpm test`: 116 de 116.
- `pnpm test:integration`: render real aprobado.
- Demo con voz Kokoro y guion de Discord (29 escenas, 365 s) completados.
- Olas A y C: GPT-6.3 Astra, aprobadas con observaciones.
- Ola B: Gemini 4 Neon, aprobada con observaciones en la segunda ronda, tras corregir seis fallos. La observación sobre claves cortadas por el tope se corrigió después y se probó en 317 posiciones.
- No se llamó a ElevenLabs ni a ningún LLM real.
