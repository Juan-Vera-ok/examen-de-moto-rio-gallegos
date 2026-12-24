# Examen de moto — Río Gallegos (práctica no oficial)

Simulador 3D para practicar desde el celular el examen práctico de moto de Río Gallegos (Santa Cruz, Argentina).

**Jugalo acá:** https://examenmotoriogallegos.vercel.app

![Moto en el playón del examen esquivando conos](og.jpg)

## Qué tiene

- El recorrido del examen tal como se rinde: recta y zigzag entre conos, vuelta en U, aceleración a fondo con frenada de emergencia en los conos, pasillo de pelotitas, frenada en la franja y dos ochos.
- Cuatro vehículos para elegir al entrar: moto de calle de 150 con embrague y 5 marchas (se sale en primera soltando el embrague de a poco, y si se suelta de golpe sin gas, la moto se planta), moto tipo Wave (cambios en fila sin embrague), motoneta automática (el embrague centrífugo agarra solo) y moto grande de 900 cc con 6 marchas, muy potente.
- Ficha de cada vehículo al elegir: cilindrada, potencia, peso, caja y velocidad máxima (las de la simulación), con las vistas frontal, lateral izquierda y superior por el método ISO (E) de la norma IRAM 4501, más una isométrica.
- Un examinador que marca las faltas (tocar un cono, salirse del recorrido, apoyar el pie, que se caiga o se apague la moto, no poner punto muerto en las frenadas, no ir a fondo en el D, frenar mal) con 3 intentos y hoja de aprobado o desaprobado.
- Controles en pantalla para el celular acostado, repartidos como en una moto: embrague y manubrio con el pulgar izquierdo; acelerador, frenos y cambios con el derecho.
- Cámara desde el casco o detrás de la moto, y una línea del recorrido en el piso que se puede apagar (en el celular, las dos desde el menú ☰).
- En el celular, pocos botones: L (embrague) y R arriba, la palanca para doblar a la izquierda y ▲▼, FRENO y ACEL a la derecha. START aparece solo si se apaga el motor.
- En el celular, R frena con los dos frenos a la vez (como el freno combinado de muchas motos chicas), así un pulgar frena y el otro maneja el embrague. FRENO sigue siendo solo el trasero, para las maniobras lentas.
- En el celular también se puede doblar inclinando el teléfono como un volante: se prende en el menú ☰ ("Doblar inclinando el celu"). Va inclinado poquito: a 18° ya dobla a fondo. Si se lo inclina mucho, la pantalla puede pasar a vertical; en ese caso el juego se pausa solo.
- Frenada del D como en el examen: hay que ir a fondo (por lo menos 30 km/h) y dejar la rueda de adelante justo en la línea (hasta 10 cm antes). Un cartel cuenta los metros que faltan, se pone rojo con "¡FRENÁ!" cuando hay que frenar, mientras frenás dice "Aflojá un poco", "¡Más freno!" o "Así" y, al quedar quieto, a cuántos metros de la línea quedaste.
- Menú de pausa (Esc en la compu, ☰ en el celular): repetición del intento, mapa del playón con lo que hiciste, rendir de nuevo, elegir otra moto, cámara, línea del recorrido y doblar inclinando el celu.
- Sonido de motor de verdad (un monocilíndrico para la 150, la Wave y la motoneta, y un cuatro cilindros para la 900) y efectos al tocar un cono, caerse, chocar el alambrado, cometer una falta y aprobar.

## Controles en la compu

W / ↑ acelera · S / ↓ freno trasero · Espacio freno delantero · Shift embrague · E / Q sube y baja cambio · A / D o ← / → doblan · Enter arranca · C cámara · L línea del recorrido

## Con mando (joystick)

Sirve un mando por Bluetooth en el celular o por USB en la compu. Al usarlo se esconden los botones de la pantalla, que vuelven al tocarla. Los menús (elegir moto, pausa, resultado, mapa) también se manejan con el mando: cruceta o palanca para elegir, A para apretar y B para volver.

RT acelera · LT freno delantero · A o B freno trasero · LB embrague (en la motoneta y la tipo Wave, freno trasero) · palanca izquierda o cruceta ◀ ▶ doblan · Y o cruceta ▲ sube cambio · X o cruceta ▼ baja · START arranca · SELECT / VIEW menú · clic de la palanca derecha cámara · clic de la izquierda línea del recorrido

## Correrlo en tu PC

Es HTML y JavaScript sin compilar ([three.js](https://threejs.org/)). Desde esta carpeta:

```bash
python3 -m http.server 8765
```

y abrí `http://127.0.0.1:8765/`.

## Créditos

- Moto grande: "[Motorcycle SZH2I2 Low Poly](https://sketchfab.com/3d-models/motorcycle-szh2i2-low-poly-90781bbcd91940318ece2b0f4cee98e5)" de ChamberSu, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (convertida de formato, con las ruedas separadas y las texturas achicadas).
- Moto de calle: "[Mid Poly Motorcycle (Honda titan 160)](https://sketchfab.com/3d-models/mid-poly-motorcycle-honda-titan-160-d3c83ca58e86449b89b75d1986d57daf)" de [Crimson](https://sketchfab.com/Cr1mso0nn), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (achicada, con las ruedas separadas y las texturas achicadas).
- Moto tipo Wave: "[Honda Super CUB](https://sketchfab.com/3d-models/honda-super-cub-dfac2b92b05746709674bea223ee596d)" de [Azimut Cheng](https://sketchfab.com/AzimutCheng), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (agrandada, pintada de rojo, con las ruedas separadas y la malla aligerada).
- Motoneta: "[2004 Yamaha Vino 50 (XC50R/SA26J/5ST)](https://sketchfab.com/3d-models/2004-yamaha-vino-50-xc50rsa26j5st-46780b20bca2462e95d314227623ae66)" de jmadden64, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (agrandada a una 125-150, sin caballete, con las ruedas separadas y las texturas achicadas).
- Piloto: "[Biker](https://sketchfab.com/3d-models/biker-1594447c9f2d4b618dd59fd3272b6db6)" de Idris.Abass, hecho con [Ready Player Me](https://readyplayer.me); publicado como CC BY 4.0, y los avatares de Ready Player Me van bajo [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es) (sin fines comerciales). Texturas achicadas y postura armada por código.
- Sonido del motor: "[Startup, Idle & Rev](https://opengameart.org/content/engines-startup-idle-rev)" de IkBenAnders, CC-BY-SA 3.0 (los lazos recortados de `assets/sonidos/` quedan con esa licencia). Los efectos se sintetizan en el navegador.
- [three.js](https://threejs.org/), licencia MIT.

## Aviso

Práctica no oficial. No tiene relación con la Municipalidad de Río Gallegos.

---

Desarrollado por **Juan Ignacio Vera** · [Portfolio](https://juanignaciovera.com) · [LinkedIn](https://www.linkedin.com/in/juan-ignacio-vera)
