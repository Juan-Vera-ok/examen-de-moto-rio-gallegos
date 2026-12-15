# Examen de moto — Río Gallegos (práctica no oficial)

Simulador 3D para practicar desde el celular el examen práctico de moto de Río Gallegos (Santa Cruz, Argentina).

**Jugalo acá:** https://examenmotoriogallegos.vercel.app

![Moto en el playón del examen esquivando conos](og.jpg)

## Qué tiene

- El recorrido del examen tal como se rinde: recta y zigzag entre conos, vuelta en U, aceleración a fondo con frenada de emergencia en los conos, pasillo de pelotitas, frenada en la franja y dos ochos.
- Dos vehículos para elegir al entrar: moto con embrague y caja de 5 marchas (se sale en primera soltando el embrague de a poco, y si se suelta de golpe sin gas, la moto se planta) o motoneta automática (sin embrague ni cambios: el embrague centrífugo agarra solo).
- Un examinador que marca las faltas (tocar un cono, salirse del recorrido, apoyar el pie, que se apague la moto, no poner punto muerto en las frenadas, frenar mal) con 3 intentos y hoja de aprobado o desaprobado.
- Controles en pantalla para el celular acostado, repartidos como en una moto: embrague y manubrio con el pulgar izquierdo; acelerador, frenos y cambios con el derecho.
- Cámara desde el casco o detrás de la moto, y una línea del recorrido en el piso que se puede apagar.

## Controles en la compu

W / ↑ acelera · S / ↓ freno trasero · Espacio freno delantero · Shift embrague · E / Q sube y baja cambio · A / D o ← / → doblan · Enter arranca · C cámara · L línea del recorrido

## Correrlo en tu PC

Es HTML y JavaScript sin compilar ([three.js](https://threejs.org/)). Desde esta carpeta:

```bash
python3 -m http.server 8765
```

y abrí `http://127.0.0.1:8765/`.

## Créditos

- Moto: "[Motorcycle SZH2I2 Low Poly](https://sketchfab.com/3d-models/motorcycle-szh2i2-low-poly-90781bbcd91940318ece2b0f4cee98e5)" de ChamberSu, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (convertida de formato, con las ruedas separadas y las texturas achicadas).
- Motoneta: "[2004 Yamaha Vino 50 (XC50R/SA26J/5ST)](https://sketchfab.com/3d-models/2004-yamaha-vino-50-xc50rsa26j5st-46780b20bca2462e95d314227623ae66)" de jmadden64, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (agrandada a una 125-150, sin caballete, con las ruedas separadas y las texturas achicadas).
- Piloto: "[Biker](https://sketchfab.com/3d-models/biker-1594447c9f2d4b618dd59fd3272b6db6)" de Idris.Abass, hecho con [Ready Player Me](https://readyplayer.me); publicado como CC BY 4.0, y los avatares de Ready Player Me van bajo [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es) (sin fines comerciales). Texturas achicadas y postura armada por código.
- Sonido del motor: "[Racing car engine sound loops](https://opengameart.org/content/racing-car-engine-sound-loops)" de qubodup, CC0.
- [three.js](https://threejs.org/), licencia MIT.

## Aviso

Práctica no oficial. No tiene relación con la Municipalidad de Río Gallegos.

---

Desarrollado por **Juan Ignacio Vera** · [Portfolio](https://juanignaciovera.com) · [LinkedIn](https://www.linkedin.com/in/juan-ignacio-vera)
