# Truco online con voz

Truco argentino para jugar a la distancia, de 2, 4 o 6 jugadores. Tiene una llamada de voz adentro de la mesa y reconoce los cantos: decís "envido" y tu jugador canta envido, sin tocar nada.

## Qué trae

- Mesas con código de 4 letras y link de invitación.
- Equipos de 1, 2 o 3. Si falta gente, se completan con bots.
- Partidas a 15 o a 30, con flor o sin flor.
- Envido, real envido, falta envido (y todas sus combinaciones), truco, retruco, vale cuatro, quiero, no quiero, mazo. Con flor: flor, contraflor, contraflor al resto y "con flor me achico".
- Llamada de voz entre todos los de la mesa, con indicador de quién está hablando.
- Cantos por voz, con filtro para que no se confunda tu voz con la de tus amigos saliendo por el parlante.
- Anotador con fósforos y registro de lo que pasó en cada mano.
- Si se te corta o recargás la página, volvés a tu lugar con tus cartas.

## Probarlo en tu compu

Hace falta tener instalado [Node.js](https://nodejs.org) (versión 18 o más nueva). No hay nada más que instalar.

```
node server.js
```

Abrí http://localhost:3000, creá una mesa, sumá un bot y repartí. En `localhost` el micrófono funciona; para jugar con amigos tiene que estar publicado en internet con `https` (el navegador no da el micrófono a páginas sin candado).

## Publicarlo gratis para jugar con amigos

Sirve cualquier hosting que corra Node.js. Estos pasos son para Render, que tiene un plan gratuito:

1. Creá una cuenta en github.com y un repositorio nuevo (por ejemplo `truco-online`).
2. En el repositorio, elegí subir archivos y arrastrá **todo el contenido** de esta carpeta (`server.js`, `package.json`, las carpetas `lib`, `public` y `test`, etc.). Confirmá la subida.
3. Creá una cuenta en render.com entrando con tu GitHub.
4. Creá un servicio nuevo de tipo **Web Service** y elegí ese repositorio.
5. Si te pregunta: entorno **Node**, comando de build `npm install`, comando de inicio `node server.js`, plan **Free**.
6. Cuando termine, Render te da una dirección del estilo `https://truco-online-xxxx.onrender.com`. Esa es tu página: creá una mesa y pasales el link de invitación a tus amigos.

A tener en cuenta con el plan gratuito: si nadie usa la página por 15 minutos, el servidor se duerme y la primera vez tarda cerca de un minuto en despertar. Mientras haya una mesa abierta no se duerme. Las mesas viven en la memoria del servidor: si el servidor se reinicia, la partida en curso se pierde.

## Cómo se canta por voz

1. Entrá a la mesa y tocá **Entrar a la llamada**. El navegador te va a pedir permiso para el micrófono.
2. Los cantos por voz se prenden solos al entrar a la llamada (se pueden apagar con el botón **Cantos por voz**).
3. Decí el canto como en la mesa de verdad, en una frase corta:

| Decís | Hace |
|---|---|
| "truco" | Canta truco |
| "quiero retruco", "retruco" | Canta retruco |
| "quiero vale cuatro", "vale cuatro" | Canta vale cuatro |
| "envido", "real envido", "falta envido" | Canta o sube el envido |
| "el envido está primero" | Canta envido cuando te cantaron truco |
| "quiero" / "no quiero" | Contesta el canto pendiente |
| "flor", "contraflor", "contraflor al resto", "con flor me achico" | Flor (si se juega con flor) |
| "me voy al mazo" | Te vas al mazo (en tu turno) |

Detalles que ayudan:

- Podés cantar en medio de la charla: vale si el canto es lo último que decís ("bueno, a ver... envido") o lo primero ("truco, y a llorar a la iglesia"). Hablar del juego no canta: "no cantes truco" o "no sé si cantarle truco o esperar" no disparan nada.
- El reconocedor no conoce bien la palabra "envido" y a veces escribe "envío", "en vivo" o "enviado". El juego las toma igual como envido.
- Solo se acepta lo que se puede cantar en ese momento. Si decís "quiero" y no hay nada para contestar, no pasa nada.
- Abajo de tus cartas ves en vivo lo que el juego te va escuchando.
- Las cartas se tiran tocándolas. Todos los cantos también tienen botón, por si la voz falla.

## Limitaciones reales

- **Navegador.** El reconocimiento de voz funciona en Chrome y Edge de escritorio. Firefox no lo tiene, en Brave no funciona, y en celulares suele chocar con la llamada. En esos casos la llamada y el juego andan igual y se canta con los botones.
- **Auriculares.** Se recomiendan. Sin auriculares el juego igual filtra el eco, pero puede fallar si el volumen está muy alto.
- **Redes muy cerradas.** El audio va directo de navegador a navegador. En algunas redes (ciertas conexiones de datos móviles o redes de empresa) esa conexión directa no se logra y no se escuchan entre dos jugadores puntuales. La solución es sumar un servidor TURN: se configura con las variables de entorno `TURN_URLS`, `TURN_USERNAME` y `TURN_CREDENTIAL` en el hosting.
- **Seis jugadores.** Se juega siempre "redondo" (3 contra 3). No está el pica-pica.

## Reglas que usa

- Jerarquía: 1 de espada, 1 de basto, 7 de espada, 7 de oro, los 3, los 2, los 1 falsos, 12, 11, 10, los 7 falsos, 6, 5, 4.
- Parda en primera: gana quien gane la segunda. Parda en segunda o tercera: gana quien ganó la primera. Tres pardas: gana el mano. Después de una parda vuelve a salir el mismo jugador.
- Envido: 2. Real envido: 3. Falta envido: lo que le falta para ganar al equipo que va adelante. No querido: lo acumulado antes del último canto (mínimo 1).
- El envido se canta en la primera, antes de tirar tu carta y antes de que se quiera el truco. Si te cantan truco en la primera, podés contestar con envido.
- Truco 2, retruco 3, vale cuatro 4. Solo puede subir el equipo que dijo "quiero".
- Cualquiera del equipo puede contestar un canto.
- Irse al mazo le da al rival lo que valía la mano; en la primera, sin envido cantado, un punto más.
- Flor (opcional): 3 puntos. Si el rival también tiene: "con flor me achico" (4 al que cantó), contraflor (6 al mejor; 4 si no se quiere) o contraflor al resto (lo que falta para ganar).

## Ajustes del servidor (variables de entorno)

| Variable | Para qué | Por defecto |
|---|---|---|
| `PORT` | Puerto | 3000 |
| `PAUSA_MANO_MS` | Pausa entre manos | 6500 |
| `DEMORA_BOT_MS` | Cuánto "piensan" los bots | 1100 |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` | Servidor TURN para redes cerradas | sin TURN |
| `CLAVE_DUENO` | Clave para usar el personaje del dueño | sin clave: nadie lo usa |

## Pruebas

```
npm test
```

Juega miles de partidas automáticas contra las reglas, prueba el intérprete de frases y levanta el servidor para jugar partidas completas por red.

## Señas

En mesas de 4 o 6, a la derecha de la mesa hay un panel de señas: levantar las cejas, guiñar el ojo, mueca a la derecha, mueca a la izquierda, morderse el labio, tirar un beso, abrir la boca y "tengo envido". Al apretar una, el gesto aparece un par de segundos sobre la cara de tu personaje.

- Tu compañero siempre la ve, con un aviso y en la lista de señas de la mano.
- Cada rival tiene una chance en cuatro de "pescarla". Si la pesca, la ve igual que tu compañero, marcada como pescada. Vos no sabés quién la vio.
- Podés mentir: el juego no controla que la seña coincida con tus cartas.
- Los bots que te tocan de compañero te hacen señas según sus cartas, con la convención clásica: cejas = ancho de espada, guiño = ancho de basto, mueca a la derecha = siete de espada, mueca a la izquierda = siete de oro, morderse el labio = un tres, beso = un dos, abrir la boca = un ancho falso, y "tengo envido" con 27 o más.

**Cartas del compañero a la vista:** opción de la mesa, apagada por defecto. Quien armó la mesa la activa en la sala de espera o durante la partida desde el panel de señas. Con la opción activada, cada uno ve las cartas que le quedan a su compañero (pasando el mouse se agrandan); las de los rivales nunca.

## Personajes

Cada jugador elige uno de 33 personajes dibujados para el juego: los de la barra (El Tanardo, El Pinocho, El Tima, El Filo, El Muso, Feche, El Mago Titi, El Perno) y otros como El Parrillero, La Rubia, La Diva o El Gaucho. En una mesa no se repiten: si el que querías ya está tomado, te toca otro y lo podés cambiar en la sala de espera. Los bots también reciben uno.

Cada uno elige su personaje una vez adentro de la mesa, en la sala de espera.

### El personaje del dueño

"Joven Inversor" es exclusivo: aparece con corona en la lista, pero solo lo puede elegir quien entra con la clave del dueño. En la mesa se ve con un brillo dorado y una corona.

1. En Render, en **Environment** del servicio, agregá la variable `CLAVE_DUENO` con una clave que solo sepas vos, y volvé a desplegar.
2. Entrá una vez al juego desde tu navegador con `https://TU-SITIO.onrender.com/?dueno=TU_CLAVE`. La clave queda guardada en ese navegador y se borra de la dirección.
3. Desde ahí, en la sala de espera, el personaje te aparece habilitado. En otro navegador o compu, repetí el paso 2.

Sin la variable `CLAVE_DUENO`, nadie puede elegirlo. El fondo usa el logo de Joven Inversor (`herramientas/ji_mark_orange.png`), que es del dueño del juego.

Los retratos son SVG en `public/personajes/` y se generan con `python3 herramientas/personajes.py`: para cambiar o sumar un personaje, se edita ese archivo y se vuelve a correr.

## Créditos de los naipes

Las cartas son la "Baraja española completa" de Basquetteur, publicada en [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Baraja_espa%C3%B1ola_completa.png) con licencia Creative Commons Atribución-CompartirIgual (CC BY-SA). Acá están recortadas en una imagen por carta, en `public/cartas/`, y se comparten con esa misma licencia. El crédito también aparece en la pantalla de inicio del juego; hay que mantenerlo.

## Archivos

- `server.js`: mesas, tiempo real y señalización de la llamada.
- `lib/truco.js`: las reglas. `lib/bot.js`: los bots.
- `public/`: la página (`app.js`), la voz (`voz.js`), el intérprete de cantos (`cantos.js`) y el diseño (`estilo.css`).
