// Los vehículos para elegir (director, 15 dic). Cada uno viene en un .json con el .glb en base64 (así se puede servir
// en cualquier lado) y una función que lo deja con el frente en +z, el piso en y 0, el medio entre las ruedas en el
// origen y las ruedas en nodos propios (rueda_tras, rueda_del). Lo usan el juego y herramientas/fichas.html (fotos).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Lo que muestra la ficha de cada uno al elegir (director, 15 dic: "con su cilindrada, potencia, etc." y las vistas
// frontal, superior, lateral izquierda e isométrica SO). Potencia y máxima salen de la física de js/moto.js, no de
// catálogo: son las que de verdad tiene en el juego. Las fotos las saca herramientas/fichas.html.
export const FICHAS = {
  cambios: { nombre: 'Moto de calle', cc: 150, cv: 14, kg: 130, max: 110, caja: '5 marchas con embrague',
    dice: 'Como las de calle de 150: embrague en la mano izquierda y palanca 1 abajo, 2-3-4-5 arriba.' },
  semi: { nombre: 'Moto tipo Wave', cc: 110, cv: 10, kg: 98, max: 90, caja: '4 marchas sin embrague',
    dice: 'Cambios en fila, todos para arriba (N-1-2-3-4), sin embrague: el pedal desembraga solo.' },
  auto: { nombre: 'Motoneta', cc: 150, cv: 12, kg: 110, max: 100, caja: 'Automática',
    dice: 'Sin embrague ni cambios: acelerás y frenás. La izquierda es el freno trasero.' },
  grande: { nombre: 'Moto grande', cc: 900, cv: 125, kg: 212, max: 220, caja: '6 marchas con embrague',
    dice: 'Una 900 de cuatro cilindros: nueve veces la potencia de una 150. Soltá el embrague muy de a poco.' },
};
// Vistas por el método ISO (E) de la norma IRAM 4501 (pedido del director, profe de dibujo técnico): la frontal (A)
// es la moto de costado, con la trompa a la izquierda; la lateral izquierda (C) va a su derecha; la superior (B)
// debajo de la frontal; en el lugar que queda, la isométrica SO. En ese orden se arma la grilla de 2 x 2.
export const VISTAS = [['frontal', 'Frontal (A)'], ['lateral', 'Lateral izquierda (C)'], ['arriba', 'Superior (B)'], ['iso', 'Isométrica SO']];

export function cargarVehiculo(tipo) {
  return fetch(new URL('../' + VEHICULOS[tipo].modelo, import.meta.url)).then(r => r.json()).then(j => new Promise((ok, mal) => {
    const bin = Uint8Array.from(atob(j.glb), c => c.charCodeAt(0));
    new GLTFLoader().parse(bin.buffer, '', g => ok(VEHICULOS[tipo].preparar?.(g.scene) ?? g.scene), mal);
  }));
}

// Dos vehículos (director, 15 dic): la moto con cambios y la motoneta automática. Se elige al entrar
// (o con ?moto=cambios|auto en las pruebas). Cada uno viene en un .json con el .glb en base64 (así se puede
// servir en cualquier lado), con las ruedas en nodos propios (rueda_tras, rueda_del).
export const VEHICULOS = {
  grande: { modelo: 'assets/moto.json', salida: ['Para salir', 'Es una 900: soltá L muy de a poco y con poco gas'] },
  cambios: { modelo: 'assets/moto150.json', preparar: prepararTitan, salida: ['Para salir', 'L apretado, ▼ primera, un toque de ACEL y deslizá L hacia abajo despacio'] },
  semi: { modelo: 'assets/motowave.json', preparar: prepararCub, salida: ['Para salir', '▲ primera (no tiene embrague) y acelerá de a poco'] },
  auto: { modelo: 'assets/motoneta.json', salida: ['Para salir', 'Acelerá de a poco con ACEL: la motoneta no tiene cambios'], preparar: prepararMotoneta },
};
// La moto de calle 150 (director, 15 dic: "quiero otra moto como la mía, una Motomel S2 150"): "Honda Titan 160" de
// Crimson. Viene más grande que la real (entre ejes 1,75): se achica a 1,31 m. Las dos cubiertas vienen en una sola
// malla ("Torus"): se parte por la mitad para que cada una gire con su rueda.
function prepararTitan(m) {
  const K = 1.31 / 1.746, MEDIO = (0.993 - 0.753) / 2, Z_DEL = 0.993, Z_TRAS = -0.753, ALTO = -0.232;
  const g = new THREE.Group(), escala = new THREE.Group();
  m.position.set(0, 0.633, -MEDIO); escala.add(m); escala.scale.setScalar(K); g.add(escala);
  m.traverse(o => { if (o.isMesh) o.material.side = THREE.FrontSide; });
  const cubiertas = m.getObjectByName('Torus')?.children.find(o => o.isMesh) ?? m.getObjectByName('Torus');
  if (cubiertas?.isMesh) {   // separar las dos cubiertas por su posición a lo largo
    const geo = cubiertas.geometry, pos = geo.attributes.position, idx = geo.index.array, corte = (Z_DEL + Z_TRAS) / 2;
    const del = [], tras = [];
    for (let i = 0; i < idx.length; i += 3) ((pos.getZ(idx[i]) + pos.getZ(idx[i + 1]) + pos.getZ(idx[i + 2])) / 3 > corte ? del : tras).push(idx[i], idx[i + 1], idx[i + 2]);
    const otra = new THREE.Mesh(geo.clone(), cubiertas.material);
    geo.setIndex(tras); otra.geometry.setIndex(del);
    cubiertas.parent.add(otra); otra.position.copy(cubiertas.position); otra.quaternion.copy(cubiertas.quaternion); otra.scale.copy(cubiertas.scale);
  }
  g.updateMatrixWorld(true);
  const piezas = []; m.traverse(o => { if (o.isMesh) piezas.push(o); });
  for (const [nombre, z] of [['rueda_tras', Z_TRAS], ['rueda_del', Z_DEL]]) {
    const c = new THREE.Vector3(0, ALTO, z); escala.localToWorld(c.add(m.position));
    const eje = new THREE.Group(); eje.name = nombre; eje.position.copy(c); g.add(eje); eje.updateMatrixWorld(true);
    for (const o of piezas) {
      const b = new THREE.Box3().setFromObject(o), cc = b.getCenter(new THREE.Vector3()), t = b.getSize(new THREE.Vector3());
      if (Math.abs(cc.z - c.z) < 0.1 && Math.abs(cc.y - c.y) < 0.1 && t.y < 0.65 && t.z < 0.65) eje.attach(o);
    }
  }
  return g;
}

// La Super Cub (director, 15 dic: "la Super Cub pintada de rojo") viene muy chica, de costado (frente hacia +x) y negra:
// se agranda a entre ejes 1,27 m, se gira, se pinta la carrocería de rojo y el asiento de negro, y a las ruedas se las
// cuelga de un pivote en su eje (se reconocen por su caja: chicas y alrededor del eje de cada rueda).
function prepararCub(m) {
  const K = 1.27 / 0.168, PINTURA = { phong1: '#b8141c', lambert30: '#1f1b18', lambert9: '#2a2d31' };
  m.traverse(o => { if (o.isMesh && PINTURA[o.material.name]) { o.material = o.material.clone(); o.material.color.set(PINTURA[o.material.name]); } });
  const g = new THREE.Group(), giro = new THREE.Group();
  m.position.set(-0.008, 0.005, 0.027);            // medio entre las ruedas y el piso, en las medidas del modelo
  giro.add(m); giro.scale.setScalar(K); giro.rotation.y = -Math.PI / 2; g.add(giro);
  g.updateMatrixWorld(true);
  const EJES = { rueda_tras: -0.635, rueda_del: 0.635 }, ALTO = 0.295, R_RUEDA = 0.32;
  const piezas = [];
  m.traverse(o => { if (o.isMesh) piezas.push(o); });
  for (const [nombre, z] of Object.entries(EJES)) {
    const eje = new THREE.Group(); eje.name = nombre; eje.position.set(0, ALTO, z); g.add(eje); eje.updateMatrixWorld(true);
    for (const o of piezas) {
      const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), t = b.getSize(new THREE.Vector3());
      if (Math.abs(c.x) < 0.15 && Math.hypot(c.y - ALTO, c.z - z) < 0.12 && t.y < 2 * R_RUEDA && t.z < 2 * R_RUEDA) eje.attach(o);
    }
  }
  return g;
}

// La Vino viene a escala real de una 50 (1,66 m): se agranda a la de una 125-150 (distancia entre ejes 1,27 m, como la moto),
// con el piso en y 0 y el medio entre las ruedas en el origen. Las ruedas pasan a girar sobre su eje y se saca el caballete.
function prepararMotoneta(m) {
  const K = 1.08, PISO = -0.513, MEDIO = 0.046;
  m.getObjectByName('Kickstand_3')?.removeFromParent();
  const g = new THREE.Group(); g.add(m);
  m.scale.setScalar(K); m.position.set(0, -PISO * K, -MEDIO * K);
  g.updateMatrixWorld(true);
  for (const [nodo, nombre] of [['Backwheel_4', 'rueda_tras'], ['Frontwheel_6', 'rueda_del']]) {
    const r = g.getObjectByName(nodo); if (!r) continue;
    const c = new THREE.Box3().setFromObject(r).getCenter(new THREE.Vector3());
    const eje = new THREE.Group(); eje.name = nombre; eje.position.copy(c); g.add(eje); eje.updateMatrixWorld(true);
    eje.attach(r);
  }
  return g;
}
