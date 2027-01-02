# Pruebas de la serie

Código de los experimentos, tal como se usó para escribir los guiones. Es evidencia, no una herramienta: está compacto y depende de una copia de Arrow Maze.

| Archivo | Qué comprueba | Dónde se ejecuta | Resultado |
| --- | --- | --- | --- |
| `ep0-derrumbe.mjs` | Calcula la caída de la torre | Carpeta con `@dimforge/rapier3d-compat` | `plano/torre.json`, 240 pasos |
| `ep2-juego.ts` y `ep2-memoria.ts` | Mismo caso de uso, dos repositorios | Raíz del cliente; guarda el segundo como `mem.ts` | 800, 800, 950, 950 en ambos |
| `ep3-email.ts` | Qué acepta la clase `Email` | Junto al backend | Rechaza los cuatro del video. Dos iguales dan `false` con `===` |
| `ep4-choques.ts` | Siete choques seguidos | Raíz del cliente | Con `return` cada choque resta uno; con `throw`, ninguno |
| `ep5-clases.mjs` | Genera las dos versiones y las compara | Carpeta vacía con una subcarpeta `e5` | 16 clases frente a 1 clase y 4 piezas; mismas combinaciones |
| `ep6-eslint.config.mjs` | Imports prohibidos entre capas | Raíz del cliente, en la versión del cambio `314787b` | 39 archivos, 6 avisos |

El episodio 1 no tiene archivo: se borró `src/infrastructure` en una copia, se jugó un nivel con las reglas y luego se añadió un import al revés hasta que dejó de compilar.

En el 4, el cambio consiste en lanzar un error en `Arrow.ts` donde `advance()` devuelve `outcome: 'blocked'`, en una copia.
