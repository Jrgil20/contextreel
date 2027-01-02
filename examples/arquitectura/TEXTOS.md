# Serie de arquitectura: textos para publicar

Cada episodio trae la descripción y un comentario para fijar. El comentario guarda el matiz técnico que no cabe en el video.

## 0. Seis golpes a mi código (presentación)

Publícalo antes del episodio 1 y déjalo fijado en el perfil.

**Descripción**

Le di seis golpes a mi código. Cinco hicieron ruido. El que lo tumba es el otro.

1. Le borré la base de datos: siguió en pie.
2. Le metí otra: ni se enteró.
3. Le dije que «hola» es un correo: rebotó.
4. Cambié una palabra: chocar salió gratis.
5. Pedí cuatro poderes: dieciséis clases.
6. Se colaron seis imports donde no van: nadie los vio.

Hice una miniserie de arquitectura con los seis. Empieza por el uno.

¿Cuál de los seis tumbaría tu proyecto?

#arquitecturadesoftware #cleanarchitecture #typescript #programacion

**Comentario fijado**

La torre es una metáfora: con los seis imports el juego seguía funcionando y las pruebas pasaban. Lo que se rompió fue la arquitectura, y por eso nadie lo notó. Los golpes salen de pruebas sobre Arrow Maze, hecho en equipo; el quinto es un ejemplo aparte.

## 1. Le borré la base de datos

**Descripción**

Le borré la base de datos a un juego y la partida siguió.

No es magia: sus reglas nunca la importaron. Conté los imports: 74 entran al dominio y ninguno sale. Por eso se puede jugar un nivel completo sin base de datos, sin red y sin pantalla.

Después metí un solo import al revés. Dejó de compilar.

Haz la prueba: en una copia, borra la carpeta de infraestructura y corre tus reglas. Si no arrancan, ya sabes qué flecha está al revés.

#arquitecturadesoftware #cleanarchitecture #typescript #programacion

**Comentario fijado**

Se invierte la dependencia del código, no la llamada: en ejecución, la aplicación sí usa la base de datos, a través de una interfaz. El juego es Arrow Maze, código abierto y hecho en equipo. La regla original: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html

## 2. La base de datos es un cartucho

**Descripción**

Le cambié la base de datos a un juego como si fuera un cartucho. Ni se enteró.

Mismo caso de uso, dos repositorios: uno con SQLite y otro en memoria. Los dos terminaron con el mismo récord: 950.

La ranura es el puerto: lo que tu aplicación pide. El cartucho es el adaptador: cómo se cumple.

Y los botones también son un puerto, pero de entrada. Por eso puede jugar una persona o una prueba automática.

Antes de elegir base de datos, escribe la interfaz. ¿Cuántos métodos necesitas de verdad?

#arquitecturahexagonal #puertosyadaptadores #typescript #programacion

**Comentario fijado**

Que encaje en la ranura no prueba que funcione igual: el adaptador de SQLite también necesita sus propias pruebas de integración. El artículo original de Cockburn: https://alistair.cockburn.us/hexagonal-architecture/

## 3. Para tu código, «hola» es un correo

**Descripción**

Si tu función recibe `email: string`, «hola» es un correo válido. También «pepe@», «123» y el vacío.

Los pasé por una clase `Email` que valida al crearse. Rechazó los cuatro. Y « PEPE@Correo.com » salió limpio: pepe@correo.com.

Eso es un value object: se valida al nacer, no cambia y se compara por su valor.

Una entidad es lo contrario: dos personas pueden llamarse Pepe y siguen siendo dos.

Busca un string en tu código. ¿Qué debería ser?

#domaindrivendesign #valueobject #typescript #programacion

**Comentario fijado**

Ojo en JavaScript y TypeScript: dos objetos con el mismo valor no son iguales con `===`. Lo probé y dio `false`. Agrega un método `equals`. Más sobre el tema: https://martinfowler.com/bliki/ValueObject.html

## 4. Chocar salió gratis

**Descripción**

Cambié una palabra en un juego: `return` por `throw`. Y chocar salió gratis.

Antes, chocar era un resultado: llegaba hasta la partida y restaba un movimiento. Como excepción, un `catch` intermedio la tomó por una falla y la partida no cobró nada.

Choqué siete veces y seguía con los mismos cinco movimientos. TypeScript no marcó ningún error.

Las excepciones son para lo inesperado. Si algo es parte del juego, devuélvelo.

¿Qué caso normal estás lanzando como excepción?

#manejodeerrores #typescript #cleancode #programacion

**Comentario fijado**

Es un criterio, no una ley: tampoco conviene envolver todo en un `Result`. A favor: https://martinfowler.com/articles/replaceThrowWithNotification.html. El contrapeso: https://fsharpforfunandprofit.com/posts/against-railway-oriented-programming/

## 5. Cuatro poderes, dieciséis clases

**Descripción**

Un robot con cuatro poderes: volar, disparar, rodar y escudo. ¿Cuántas clases necesitas para todas las combinaciones?

Con herencia simple, dieciséis. Con piezas, un robot y cuatro poderes. Comparé las dos versiones y salen las mismas combinaciones.

La herencia no es mala: sirve para familias cortas que casi no cambian. Pero si solo quieres sumar un poder, no le des otro padre. Ponle una pieza.

¿Cuál es la clase con más padres en tu proyecto?

#programacionorientadaaobjetos #composicion #typescript #programacion

**Comentario fijado**

El dieciséis sale de crear una clase por combinación, incluido el robot sin poderes: 2 × 2 × 2 × 2. Los robots son un ejemplo propio; ArrowSegment, Head y Segment sí son clases reales de Arrow Maze. De dónde viene «prefiere la composición»: https://people.csail.mit.edu/addy/pattern/chap1.htm

## 6. Seis imports se colaron

**Descripción**

Le escribimos las reglas a la IA. Seis imports se colaron igual.

La regla estaba en el repositorio: la aplicación nunca importa infraestructura. Un cambio hecho con ayuda de IA pasó las pruebas y la revisión con seis imports prohibidos.

Luego la convertimos en una regla del linter. La ejecuté sobre aquella versión: 39 archivos, seis avisos.

Da igual si lo escribió la IA o tú. Una regla que nadie ejecuta es solo un deseo.

¿Tu regla más importante está en un documento o en tu CI?

#inteligenciaartificial #arquitecturadesoftware #eslint #programacion

**Comentario fijado**

La regla se llama `no-restricted-imports` y viene con ESLint. En este caso la carpeta la movió una persona, no la IA: por eso el control tiene que revisar el código, no al autor. Un estudio sobre 1.779 commits encontró algo parecido: https://aclanthology.org/2026.groundlm-1.76/

