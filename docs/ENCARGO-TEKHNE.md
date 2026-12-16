# Encargo académico registrado — Entrega final del caso de estudio (Revista Tekhné)

> **Estado:** guardado como referencia activa del usuario (16-dic-2026).
> **Uso previsto:** ContextReel debe poder producir el video explicativo de este encargo y servir de apoyo para el artículo y sus anexos. Este documento conserva el enunciado y la rúbrica completos para no depender de la memoria de la conversación.

## 1. Enunciado de la tarea

**Tarea:** Entrega final del caso de estudio — Artículo científico más un video explicativo (Material asociado - Revista Tekhné).

**Consigna textual:**

> Redacta un artículo de máximo cinco (5) páginas siguiendo la siguiente estructura:
>
> - **Resumen (Abstract):** resume brevemente el contenido del artículo.
> - **Introducción:** presenta el tema, explica su importancia, plantea el problema a estudiar y define los objetivos del trabajo.
> - **Materiales y métodos:** describe cómo abordaste el problema. Debes aplicar al menos dos herramientas o técnicas vistas en clase, utilizando conceptos de evaluación de sistemas informáticos, diseño de experimentos, análisis operacional y planificación de capacidades. Explica también qué pruebas estadísticas realizaste (por ejemplo: ANOVA, comparación de medias, entre otras).
> - **Resultados:** presenta los datos obtenidos y el análisis estadístico correspondiente.
> - **Discusión:** interpreta los resultados obtenidos y relaciónalos con el conocimiento previo.
> - **Conclusiones:** responde al problema planteado, y reflexiona sobre la importancia del tema y su utilidad profesional.
> - **Bibliografía:** incluye todas las fuentes citadas en formato académico.
>
> Realiza un video de máximo 7 minutos donde expliques los aspectos clave de tu trabajo. Puedes grabarte o utilizar herramientas de inteligencia artificial para generar el video. Si lo haces con IA, menciona en el video qué herramienta usaste y cómo fue el proceso.
>
> Anexa los soportes de tus mediciones y tus cálculos (ANOVA, Comparación de medias, entre otros).
>
> Comparte el artículo en formato descargable y el enlace del video en el espacio de tarea del aula virtual.

## 2. Entregables y condiciones

| Entregable | Condición |
| --- | --- |
| Artículo científico | Máximo 5 páginas; formato descargable; estructura: Resumen, Introducción, Materiales y métodos, Resultados, Discusión, Conclusiones, Bibliografía. |
| Video explicativo | Máximo 7 minutos; explica los aspectos clave del trabajo; puede ser grabado o generado con IA; si se usa IA debe mencionar la herramienta y cómo fue el proceso. |
| Anexos | Soportes de mediciones y cálculos (ANOVA, comparación de medias, entre otros). |
| Publicación | Artículo descargable + enlace del video en el espacio de tarea del aula virtual. |

## 3. Rúbrica de evaluación (20 puntos)

| Criterio | Pts | Cumple cabalmente | Cumple parcialmente | Cumple menos del 60 % |
| --- | ---: | --- | --- | --- |
| **Introducción**: informa el propósito, tema, problema y objetivos del estudio. | 1.5 | 1.5 pts | 0.75 pts | 0 pts |
| **Materiales y métodos**: describe la investigación con técnicas y diseño experimental. | 8 | 8 pts | 3 pts | 0 pts |
| **Resultados, discusión y conclusiones**: presenta análisis estadístico, interpretación y reflexiones finales. | 8 | 8 pts | 3 pts | 0 pts |
| **Claridad al hablar**: habla despacio y con claridad. | 0.5 | 0.5 pts | 0.25 pts | 0 pts |
| **Vocabulario técnico**: usa vocabulario técnico y define términos nuevos. | 0.5 | 0.5 pts | 0.25 pts | 0 pts |
| **Volumen de la voz**: la voz se escucha claramente todo el tiempo. | 0.5 | 0.5 pts | 0.25 pts | 0 pts |
| **Comprensión del tema y duración**: presenta con claridad el tema y cumple con la duración (5–7 min). | 0.5 | 0.5 pts | 0.25 pts | 0 pts |
| **Calidad de imagen y apoyo visual**: imagen nítida, incluye recursos visuales (infografías, fichas, etc.). | 0.5 | 0.5 pts | 0.25 pts | 0 pts |
| **Total** | **20** | | | |

## 4. Implicaciones para ContextReel

- [x] Modo explicativo largo: guion de hasta 7 minutos (5–7 min), con voz clara, volumen normalizado y vocabulario técnico definido (`longform`, subtítulos por fragmentos, narración a velocidad 0.95).
- [x] Escenas de apoyo visual nítidas: infografías con tarjetas de métricas y gráficos de barras animados para resultados de ANOVA, Tukey, Levene y análisis operacional.
- [x] Crédito explícito en el video: herramientas de IA utilizadas (OpenCode + DeepSeek, ContextReel + HyperFrames + FFmpeg, Kokoro-82M) y descripción del proceso.
- [ ] Anexo de mediciones y cálculos exportable junto al video: el artículo fuente ya incluye los anexos A y B; el video los referencia. El artículo final (máx. 5 páginas) y la publicación en el aula virtual quedan fuera de este repositorio.
- [x] El artículo (máx. 5 páginas) se trabaja como documento aparte; este repositorio guarda el encargo, el guion y el video explicativo.

## 5. Contexto específico del video

**Fuente de verdad:** `C:\Users\jrg\Downloads\Articulo_Tekhne_Discord_Cache_Castellano_Chirinos_Gil_Guilarte_Hurtado.docx.md` (documento aportado por el usuario; el artículo completo con sus anexos).

- **Título:** *Evaluación del rendimiento técnico de Discord y optimización estadística de su subsistema de caché*.
- **Autores:** Gabriel Castellano, Santiago Chirinos, Jesús Gil, Andrés Guilarte y Ainhoa Hurtado — Escuela de Ingeniería Informática, Facultad de Ingeniería, UCAB, Caracas, diciembre de 2026.
- **Curso:** Evaluación de Sistemas Informáticos (INFO 02027).

### Resumen del contenido que debe explicar el video

1. **Problema:** comunidad académica UCAB de 100 colaboradores que usa Discord como centro de coordinación; en alta demanda simultánea hay distorsiones de audio, retrasos de mensajes, carga lenta de archivos, demoras en webhooks y consumo sostenido de RAM/CPU. Sin medir no se distingue si la causa es concurrencia, red o caché local.
2. **Objetivo e hipótesis:** evaluar el rendimiento técnico de Discord e integrar el análisis estadístico y operacional de la caché cliente; hipótesis: la política de reemplazo influye más que aumentar la caché de forma aislada.
3. **Método:** marco factorial multi-servicio (concurrencia 15/50/100; red LAN vs. remota con 150 ms y 2 % de pérdida; archivos de 1 y 20 MB; entorno Intel Core i7, 16 GB RAM, Windows 11, servidores de Brasil, Opus 64 kbps, QoS < 100 ms RTT). Fase empírica ejecutada: factorial completo 3 × 3 (caché 4, 8 y 16 MB × FIFO, LRU y Óptimo), 50 réplicas por celda, N = 450 observaciones válidas; se excluyó la medición 51 duplicada de 4 MB sin alterar conclusiones. Pruebas: ANOVA de un factor, Tukey HSD, ANOVA de dos factores con réplica, Levene, η² (% SC) y leyes operacionales (X_sat = 1/S; U = X·S con X = 10 ops/s; λ_max = X_sat/N).
4. **Resultados clave:**
   - Medias de tiempo: mínimo 30,06 ms (16 MB Óptimo) y máximo 89,47 ms (4 MB FIFO); reducción total 66,4 %.
   - ANOVA de un factor por algoritmo: F(2, 447) = 883,49; p ≈ 4,98 × 10⁻¹⁵⁶; medias FIFO 79,50 ms, LRU 59,51 ms, Óptimo 39,69 ms; Tukey HSD = 2,23 ms, todos los pares significativos (p < 0,001).
   - ANOVA bifactorial: algoritmo F = 236 312,30 (p < 0,0001; 79,81 % de la varianza); caché F = 59 501,24 (p < 0,0001; 20,10 %); interacción F(4, 441) = 29,58 (p = 8,25 × 10⁻²²; solo 0,02 % de la varianza; efectos por celda ≤ 0,44 ms); error 0,07 % (CM = 2,51 × 10⁻⁷).
   - Levene: W = 29,81; p < 0,0001 (heterocedasticidad; DE 0,59–0,90 ms en 16 MB frente a 0,24–0,58 ms en 4 y 8 MB); el diseño balanceado y las F altas mantienen la robustez.
   - Análisis operacional: X_sat de 11,18 ops/s (4 MB FIFO) a 20,40 ops/s (16 MB LRU) y 33,27 ops/s (16 MB Óptimo, cota teórica). Con 10 ops/s: utilización 89,5 % (4 MB FIFO, crítico) frente a 49,0 % (16 MB LRU); λ(100) = 0,204 ops/s por usuario con 16 MB LRU.
   - Implicación práctica: en 8 MB, FIFO → LRU reduce el tiempo 19,59 ms y sube la capacidad de 12,57 a 16,67 ops/s (+32,7 %) sin hardware adicional; duplicar caché de 8 a 16 MB con FIFO rinde menos (10,09 ms; +14,5 %). Recomendación práctica: **LRU con 16 MB**. Óptimo (Belady) es cota teórica.
5. **Limitaciones:** las mediciones empíricas cubren el subsistema de caché cliente; el diseño factorial de red para Discord queda formulado como protocolo listo para telemetría de campo; la validación extremo a extremo frente a 100 ms RTT (UIT-T G.114) queda como trabajo futuro.
6. **Divulgación de IA (obligatoria en el video):** herramientas usadas y proceso (ver `docs/ARTICULO-DISCORD-VIDEO.md`).

### Trazabilidad con la rúbrica

| Criterio | Cómo lo cubre el video |
| --- | --- |
| Introducción (propósito, tema, problema, objetivos) | Escenas 1–4: título, ruta, contexto/síntomas UCAB, pregunta, objetivo e hipótesis. |
| Materiales y métodos (técnicas y diseño experimental) | Escenas 5–10: arquitectura/servicios, marco factorial y entorno, experimento 3 × 3 con depuración, vocabulario FIFO/LRU/Óptimo, variables y pruebas, leyes operacionales. |
| Resultados, discusión y conclusiones | Escenas 11–25: tablas/medias, ANOVA y Tukey, interacción, Levene, X_sat, capacidad, hipótesis, comparación de coste-beneficio, LRU 16 MB, limitaciones y conclusiones. |
| Claridad al hablar | Voz Kokoro en español a velocidad 0.95, frases breves por escena, pausas entre escenas. |
| Vocabulario técnico | Definición explícita de caché, FIFO, LRU, Óptimo (Belady), X_sat, utilización, λ, ANOVA, Tukey HSD, Levene, η², QoS. |
| Volumen de la voz | Normalización de cada clip a −16 LUFS / −1.5 dBTP y verificación de pista AAC. |
| Comprensión y duración (5–7 min) | Guion de 29 escenas y ~928 palabras; duración final verificada en `docs/ARTICULO-DISCORD-VIDEO.md`. |
| Calidad de imagen y apoyo visual | Render 16:9 720p H.264; tarjetas de métricas y barras animadas; subtítulos por fragmentos; contraste WCAG y QA de HyperFrames. |

**Producción:** `docs/ARTICULO-DISCORD-VIDEO.md` · **Brief:** `examples/articulo-discord/brief.json` · **Guion:** `examples/articulo-discord/guion.json`.
