import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as R from './recorrido.js';
import { Moto, ROJO, CORTE } from './moto.js';
import { Examen, INTENTOS } from './examen.js';
import { leerEntrada, armarMandos, cartel, tablero } from './interfaz.js';

// Argumentos de prueba en la dirección: ?auto=1 (maneja solo), ?cam=1|3, ?sim=SEG (adelanta SEG segundos),
// ?linea=0, ?fija=x,y,z,mx,my,mz (cámara quieta mirando a un punto).
const P = new URLSearchParams(location.search);
// Lo guardado en el celular (cámara y línea). En algunos navegadores no hay: se sigue sin guardar.
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
const leer = k => { try { return localStorage.getItem(k); } catch { return null; } };

const lienzo = document.getElementById('lienzo');
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: P.has('sim') });
render.setPixelRatio(Math.min(devicePixelRatio, 2));
render.shadowMap.enabled = true;
render.shadowMap.type = THREE.PCFShadowMap;
render.outputColorSpace = THREE.SRGBColorSpace;

const escena = new THREE.Scene();
const CIELO = new THREE.Color('#a9c6dc');
escena.background = CIELO;
escena.fog = new THREE.Fog(CIELO, 70, 260);

// ---- Luz: sol bajo de la Patagonia
escena.add(new THREE.HemisphereLight('#dfeaf3', '#7a6d58', 1.6));
const sol = new THREE.DirectionalLight('#fff3df', 2.4);
sol.castShadow = true;
sol.shadow.mapSize.set(1024, 1024);
Object.assign(sol.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 60 });
sol.shadow.bias = -0.0008;
escena.add(sol, sol.target);
const SOL_DIR = new THREE.Vector3(-0.5, 0.75, 0.42).normalize();

// ---- Texturas hechas por código (cemento con manchas, campo seco)
function texturaRuido(tam, base, vars, manchas) {
  const c = document.createElement('canvas'); c.width = c.height = tam;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, tam, tam);
  const img = g.getImageData(0, 0, tam, tam), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = (Math.random() - 0.5) * vars;
    d[i] += r; d[i + 1] += r; d[i + 2] += r;
  }
  g.putImageData(img, 0, 0);
  for (const [color, n, rmin, rmax] of manchas) {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * tam, y = Math.random() * tam, r = rmin + Math.random() * (rmax - rmin);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = render.capabilities.getMaxAnisotropy();
  return t;
}

const texCemento = texturaRuido(512, '#9d9a93', 26, [['rgba(40,38,36,0.12)', 30, 10, 60], ['rgba(255,255,255,0.08)', 20, 20, 80]]);
texCemento.repeat.set(22, 5);
const texCampo = texturaRuido(256, '#8a7b5c', 34, [['rgba(70,80,45,0.35)', 40, 6, 30], ['rgba(170,150,110,0.3)', 30, 10, 40]]);
texCampo.repeat.set(60, 60);

// Marcas de goma en el playón (frenadas de los que rindieron antes)
function texturaGomas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(25,22,20,0.28)'; g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    g.lineWidth = 2 + Math.random() * 3;
    const x = Math.random() * 2048, y = Math.random() * 256, l = 40 + Math.random() * 220, a = (Math.random() - 0.5) * 0.6;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + l / 2, y + Math.sin(a) * l * 0.6, x + l * Math.cos(a), y + l * Math.sin(a));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---- El playón
const MX = R.LARGO / 2, MZ = R.ANCHO / 2;
{
  const campo = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshLambertMaterial({ map: texCampo, depthWrite: false }));
  campo.rotation.x = -Math.PI / 2; campo.position.set(MX, -0.02, MZ);
  campo.renderOrder = -1;   // se dibuja primero y todo lo tapa (si no, pelea con el playón a lo lejos)
  escena.add(campo);

  // el cemento llega hasta el alambrado (que deja lugar a la derecha para los ochos)
  const x1 = -7.3, x2 = R.LARGO + 7.3, z1 = R.OCHO.c1[1] - R.OCHO.afuera - 4.3, z2 = R.ANCHO + 8.3;
  const playon = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1),
    new THREE.MeshLambertMaterial({ map: texCemento }));
  playon.rotation.x = -Math.PI / 2; playon.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  playon.receiveShadow = true;
  escena.add(playon);

  const gomas = new THREE.Mesh(new THREE.PlaneGeometry(R.LARGO, R.ANCHO),
    new THREE.MeshLambertMaterial({ map: texturaGomas(), transparent: true, depthWrite: false }));
  gomas.rotation.x = -Math.PI / 2; gomas.position.set(MX, 0.002, MZ);
  gomas.receiveShadow = true;
  escena.add(gomas);
}

// Pintura en el piso: borde, línea del medio, línea de frenada y franja de llegada
const pintura = new THREE.MeshLambertMaterial({ color: '#eeeeea' });
const amarillo = new THREE.MeshLambertMaterial({ color: '#e8c030' });
function franja(x1, z1, x2, z2, ancho, mat = pintura, alto = 0.004) {
  const l = Math.hypot(x2 - x1, z2 - z1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(l, ancho), mat);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = -Math.atan2(z2 - z1, x2 - x1);
  m.position.set((x1 + x2) / 2, alto, (z1 + z2) / 2);
  m.receiveShadow = true;
  escena.add(m);
}
franja(0, 0, R.LARGO, 0, 0.12); franja(0, R.ANCHO, R.LARGO, R.ANCHO, 0.12);
franja(0, 0, 0, R.ANCHO, 0.12); franja(R.LARGO, 0, R.LARGO, R.ANCHO, 0.12);
for (let x = 12; x < R.LARGO - 1; x += 3) franja(x, R.MITAD, x + 1.8, R.MITAD, 0.1);
franja(R.FRENADA_X, R.MITAD + 0.3, R.FRENADA_X, R.ANCHO - 0.3, 0.12);
// recuadro de los ochos
{
  const O = R.OCHO, a = O.c1[0] - O.afuera - 1.2, b = O.c2[0] + O.afuera + 1.2, c = O.c1[1] - O.afuera - 1.2, d = -0.25;
  franja(a, c, b, c, 0.1); franja(a, d, b, d, 0.1); franja(a, c, a, d, 0.1); franja(b, c, b, d, 0.1);
}
franja(R.LLEGADA.x, R.LLEGADA.z1 + 0.15, R.LLEGADA.x, R.LLEGADA.z2 - 0.15, R.LLEGADA.franja, amarillo);

// Línea del recorrido (se puede apagar)
const linea = new THREE.Group();
{
  const pts = R.linea();
  const pos = [], idx = [];
  const w = 0.05;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l * w, nz = dx / l * w;
    pos.push(pts[i][0] + nx, 0.006, pts[i][1] + nz, pts[i][0] - nx, 0.006, pts[i][1] - nz);
    if (i) { const k = 2 * i; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: '#1d2b44', side: THREE.DoubleSide });
  linea.add(new THREE.Mesh(geo, mat));
  // flechitas cada 5 m
  const flecha = new THREE.Shape();
  flecha.moveTo(0.35, 0); flecha.lineTo(-0.15, 0.22); flecha.lineTo(-0.05, 0); flecha.lineTo(-0.15, -0.22);
  const fgeo = new THREE.ShapeGeometry(flecha); fgeo.rotateX(Math.PI / 2);
  let recorrido = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
    recorrido += Math.hypot(dx, dz);
    if (recorrido >= 5) {
      recorrido = 0;
      const f = new THREE.Mesh(fgeo, mat);
      f.position.set(pts[i][0], 0.007, pts[i][1]);
      f.rotation.y = -Math.atan2(dz, dx);
      linea.add(f);
    }
  }
  escena.add(linea);
}
const guardada = leer('linea');
linea.visible = P.get('linea') ? P.get('linea') !== '0' : guardada !== '0';

// ---- Conos y pelotitas (una sola malla repetida cada uno)
function conoGeo() {
  const perfil = [[0.001, 0.46], [0.03, 0.46], [0.13, 0.03], [0.13, 0.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(perfil, 18);
  const base = new THREE.BoxGeometry(0.34, 0.03, 0.34); base.translate(0, 0.015, 0);
  return [g, base];
}
const [geoCono, geoBase] = conoGeo();
// franja blanca reflectiva con colores por vértice
{
  const col = [], p = geoCono.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const blanco = y > 0.22 && y < 0.32;
    col.push(...(blanco ? [0.95, 0.95, 0.95] : [1.0, 0.36, 0.05]));
  }
  geoCono.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}
const conos = new THREE.InstancedMesh(geoCono, new THREE.MeshLambertMaterial({ vertexColors: true }), R.CONOS.length);
const bases = new THREE.InstancedMesh(geoBase, new THREE.MeshLambertMaterial({ color: '#e0560e' }), R.CONOS.length);
const m4 = new THREE.Matrix4();
const caidos = new Map();   // cono -> { t, dir }: los que tocó la moto en este intento
function ponerConos(dt = 0) {
  const q = new THREE.Quaternion(), e = new THREE.Vector3(), un = new THREE.Vector3(1, 1, 1);
  R.CONOS.forEach(([x, z], i) => {
    const c = caidos.get(i);
    if (!c) { m4.makeTranslation(x, 0, z); }
    else {
      c.t = Math.min(1, c.t + dt * 2.5);
      const k = c.t * c.t;   // se cae acelerando
      q.setFromAxisAngle(new THREE.Vector3(Math.sin(c.dir), 0, -Math.cos(c.dir)), k * 1.45);   // la punta cae hacia donde iba la moto
      e.set(x + Math.cos(c.dir) * 0.35 * k, 0.12 * Math.sin(Math.PI * c.t) + 0.1 * k, z + Math.sin(c.dir) * 0.35 * k);
      m4.compose(e, q, un);
    }
    conos.setMatrixAt(i, m4); bases.setMatrixAt(i, m4);
  });
  conos.instanceMatrix.needsUpdate = bases.instanceMatrix.needsUpdate = true;
}
ponerConos();
for (const m of [conos, bases]) { m.castShadow = true; m.receiveShadow = true; escena.add(m); }
const pelotitas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 16, 10),
  new THREE.MeshLambertMaterial({ color: '#f1d625' }), R.PELOTITAS.length);
R.PELOTITAS.forEach(([x, z], i) => { m4.makeTranslation(x, 0.1, z); pelotitas.setMatrixAt(i, m4); });
pelotitas.castShadow = true;
escena.add(pelotitas);

// ---- La moto y el piloto
// moto (rumbo) -> inclinación (rueda en el piso como eje) -> modelo
const motoNodo = new THREE.Group();
const inclNodo = new THREE.Group();
motoNodo.add(inclNodo);
escena.add(motoNodo);
let ruedaT = null, ruedaD = null;

const ropa = new THREE.MeshLambertMaterial({ color: '#2b3540' });
const casco = new THREE.MeshPhongMaterial({ color: '#d8dde2', shininess: 60 });
const visera = new THREE.MeshPhongMaterial({ color: '#1a1d22', shininess: 90 });
const guante = new THREE.MeshLambertMaterial({ color: '#1b1b1b' });
const piloto = new THREE.Group();
const cabeza = new THREE.Group();
function hueso(a, b, r, mat) {  // cilindro de a hasta b
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, va.distanceTo(vb), 4, 10), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = true;
  return m;
}
const brazos = new THREE.Group();
let piernaIzq = null, piernaAbajo = null;
{
  const torso = hueso([0, 0.9, -0.3], [0, 1.24, -0.02], 0.17, ropa);
  for (const s of [1, -1]) {
    // cada pierna cuelga de la cadera para poder bajar el pie (+X del modelo es la izquierda)
    const cad = new THREE.Vector3(0.12 * s, 0.86, -0.32), g = new THREE.Group();
    g.position.copy(cad);
    const rel = p => p.map((v, i) => v - cad.getComponent(i));
    g.add(hueso(rel([0.12 * s, 0.86, -0.32]), rel([0.19 * s, 0.66, 0.04]), 0.075, ropa));   // muslo
    g.add(hueso(rel([0.19 * s, 0.66, 0.04]), rel([0.17 * s, 0.36, -0.2]), 0.06, ropa));     // pierna
    piloto.add(g);
    if (s === 1) {
      piernaIzq = g;
      // la misma pierna estirada hasta el piso, al costado de la moto (se ve con la moto parada)
      piernaAbajo = new THREE.Group();
      piernaAbajo.add(hueso([0.12, 0.86, -0.32], [0.3, 0.47, -0.2], 0.075, ropa));
      piernaAbajo.add(hueso([0.3, 0.47, -0.2], [0.4, 0.06, -0.16], 0.06, ropa));
      const bota = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.26), guante);
      bota.position.set(0.41, 0.04, -0.1); piernaAbajo.add(bota);
      piernaAbajo.visible = false;
      piloto.add(piernaAbajo);
    }
    brazos.add(hueso([0.2 * s, 1.2, 0.0], [0.27 * s, 1.0, 0.22], 0.055, ropa));        // brazo
    brazos.add(hueso([0.27 * s, 1.0, 0.22], [0.31 * s, 0.9, 0.4], 0.05, ropa));        // antebrazo
    const mano = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), guante);
    mano.position.set(0.31 * s, 0.89, 0.42); brazos.add(mano);
  }
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), casco);
  const v = new THREE.Mesh(new THREE.SphereGeometry(0.152, 18, 10, -0.9, 1.8, 1.1, 0.8), visera);
  v.rotation.y = 0; c.castShadow = true;
  cabeza.add(c, v);
  cabeza.position.set(0, 1.4, 0.06);
  piloto.add(torso, cabeza, brazos);
  inclNodo.add(piloto);
}

// La moto viene en un .json con el .glb en base64 (así se puede servir en cualquier lado).
fetch('assets/moto.json').then(r => r.json()).then(j => {
  const bin = Uint8Array.from(atob(j.glb), c => c.charCodeAt(0));
  new GLTFLoader().parse(bin.buffer, '', armarMoto, e => console.log('ERROR moto', e));
});
function armarMoto(g) {
  const m = g.scene;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ruedaT = m.getObjectByName('rueda_tras');
  ruedaD = m.getObjectByName('rueda_del');
  inclNodo.add(m);
  document.getElementById('cargando').classList.add('listo');
  listo = true;
  tramoVisto = 'Recta'; pastilla(R.TRAMOS.find(t => t.nombre === 'Recta'));
  cartel('Para salir', reloj, 7, 'L apretado, ▼ primera, un toque de ACEL y deslizá L hacia abajo despacio');
}

// ---- Cámaras
const camara = new THREE.PerspectiveCamera(60, 1, 0.08, 600);
let primera = (P.get('cam') ?? leer('cam')) === '1';
const camPos = new THREE.Vector3(), camMira = new THREE.Vector3();
let camIniciada = false;

function ponerCamara(dt) {
  const r = moto.rumbo, fx = Math.cos(r), fz = Math.sin(r);
  if (P.get('fija')) {
    const f = P.get('fija').split(',').map(Number);
    camara.position.set(f[0], f[1], f[2]); camara.up.set(0, 1, 0); camara.lookAt(f[3], f[4], f[5]);
    return;
  }
  if (primera) {
    // Desde el casco: un poco adelante de la cabeza, mirando la pista; se inclina con la moto (menos).
    camara.fov = 80;
    const ojo = new THREE.Vector3(0, 1.34, 0.2).applyMatrix4(inclNodo.matrixWorld);
    camara.position.copy(ojo);
    const mira = new THREE.Vector3(fx * 4, 0, fz * 4).add(motoNodo.position);
    camara.up.set(0, 1, 0).applyAxisAngle(new THREE.Vector3(fx, 0, fz), moto.incl * 0.5);
    camara.lookAt(mira);
  } else {
    camara.fov = 60;
    const dist = 4.8, alto = 2.5;
    const quiere = new THREE.Vector3(moto.x - fx * dist, alto, moto.z - fz * dist);
    const mira = new THREE.Vector3(moto.x + fx * 3, 0.7, moto.z + fz * 3);
    const k = camIniciada ? 1 - Math.exp(-4 * dt) : 1;
    camPos.lerp(quiere, k); camMira.lerp(mira, k);
    camIniciada = true;
    camara.position.copy(camPos); camara.up.set(0, 1, 0); camara.lookAt(camMira);
  }
  camara.updateProjectionMatrix();
  // en primera persona no se ve la propia cabeza ni el torso
  cabeza.visible = !primera;
  piloto.children.forEach(c => { if (c !== brazos) c.visible = !primera; });
}

function cambiarCamara() {
  primera = !primera; camIniciada = false;
  guardar('cam', primera ? '1' : '3');
}
function cambiarLinea() {
  linea.visible = !linea.visible;
  guardar('linea', linea.visible ? '1' : '0');
  document.getElementById('b-linea').classList.toggle('apagado', !linea.visible);
}
armarMandos({ camara: cambiarCamara, linea: cambiarLinea, primerToque: prenderSonido });
document.getElementById('b-linea').classList.toggle('apagado', !linea.visible);

// ---- Alambrado alrededor del playón: la moto no puede irse a cualquier lado
const BORDE = { x1: -7, x2: R.LARGO + 7, z1: R.OCHO.c1[1] - R.OCHO.afuera - 4, z2: R.ANCHO + 8 };
{
  const poste = new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6); poste.translate(0, 0.75, 0);
  const lados = [[BORDE.x1, BORDE.z1, BORDE.x2, BORDE.z1], [BORDE.x2, BORDE.z1, BORDE.x2, BORDE.z2],
    [BORDE.x2, BORDE.z2, BORDE.x1, BORDE.z2], [BORDE.x1, BORDE.z2, BORDE.x1, BORDE.z1]];
  const pts = [];
  for (const [x1, z1, x2, z2] of lados) {
    const l = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(l / 3);
    for (let i = 0; i < n; i++) pts.push([x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n]);
  }
  const postes = new THREE.InstancedMesh(poste, new THREE.MeshLambertMaterial({ color: '#8f8a80' }), pts.length);
  pts.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); postes.setMatrixAt(i, m4); });
  postes.castShadow = true;
  escena.add(postes);
  const alambre = new THREE.MeshBasicMaterial({ color: '#5d5a55' });
  for (const [x1, z1, x2, z2] of lados) {
    for (const h of [0.45, 0.9, 1.35]) {
      const l = Math.hypot(x2 - x1, z2 - z1);
      const w = new THREE.Mesh(new THREE.BoxGeometry(l, 0.015, 0.015), alambre);
      w.position.set((x1 + x2) / 2, h, (z1 + z2) / 2); w.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      escena.add(w);
    }
  }
  // cordón de cemento al borde del playón
  const cordon = new THREE.MeshLambertMaterial({ color: '#b5b1a8' });
  for (const [x1, z1, x2, z2] of lados) {
    const l = Math.hypot(x2 - x1, z2 - z1);
    const c = new THREE.Mesh(new THREE.BoxGeometry(l + 0.3, 0.15, 0.3), cordon);
    c.position.set((x1 + x2) / 2, 0.075, (z1 + z2) / 2); c.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    c.receiveShadow = true; escena.add(c);
  }
}
function chocarBorde() {
  const m = 0.9;  // la moto mide ~1,8 m: su centro no pasa de 0,9 m del alambrado
  const x = Math.max(BORDE.x1 + m, Math.min(BORDE.x2 - m, moto.x));
  const z = Math.max(BORDE.z1 + m, Math.min(BORDE.z2 - m, moto.z));
  if (x !== moto.x || z !== moto.z) {
    moto.x = x; moto.z = z;
    if (moto.v > 0.5) cartel('¡Te chocaste el alambrado!', reloj);
    moto.v = 0; moto.trabado = false;
  }
}

// ---- Sonido del motor: una grabación que se acelera con las rpm (se prende con el primer toque)
let audio = null, fuente = null, volumen = null;
function prenderSonido() {
  if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
  try {
    audio = new AudioContext();
    volumen = audio.createGain(); volumen.gain.value = 0; volumen.connect(audio.destination);
    fetch('assets/sonidos/motor.wav').then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).then(buf => {
      fuente = audio.createBufferSource(); fuente.buffer = buf; fuente.loop = true;
      fuente.connect(volumen); fuente.start();
    });
  } catch { audio = null; }
}
function sonar() {
  if (!fuente) return;
  const t = audio.currentTime;
  // la grabación suena como un monocilíndrico a ~5200 rpm
  fuente.playbackRate.setTargetAtTime(Math.max(0.12, moto.rpm / 5200), t, 0.03);
  volumen.gain.setTargetAtTime(moto.rpm < 100 ? 0 : 0.18 + 0.35 * moto.acel, t, 0.05);
}

// ---- Manejo automático para pruebas: sigue la línea con embrague y cambios, como una persona
const LINEA = R.linea();
const A = { i: 0, frenadoHasta: 0, embHasta: 0, toques: 0 };
function autoEntrada() {
  let md = 1e9, mejor = A.i;
  for (let i = A.i; i < Math.min(LINEA.length, A.i + 40); i++) {
    const d = Math.hypot(LINEA[i][0] - moto.x, LINEA[i][1] - moto.z);
    if (d < md) { md = d; mejor = i; }
  }
  A.i = mejor;
  let j = A.i, acum = 0;
  const mirar = 1.2 + 0.3 * moto.v + 0.5 * Math.max(0, moto.v - 3);  // mira más lejos cuanto más rápido (la moto tarda en tumbarse)
  while (j < LINEA.length - 1 && acum < mirar) { acum += Math.hypot(LINEA[j + 1][0] - LINEA[j][0], LINEA[j + 1][1] - LINEA[j][1]); j++; }
  let ang = Math.atan2(LINEA[j][1] - moto.z, LINEA[j][0] - moto.x) - moto.rumbo;
  ang = Math.atan2(Math.sin(ang), Math.cos(ang));

  const x = moto.x, z = moto.z;
  let quiere = Number(P.get('zz')) || 2.6;            // zigzag, U y pasillo: despacio (~9 km/h); ?zz=m/s para probar el zigzag más rápido
  if (z < R.MITAD && x > 46) quiere = 9;
  if (x < 14 && !(z >= R.MITAD && x > 8)) quiere = 2.1;          // vuelta en U, muy cerrada
  if (z >= R.MITAD && x > 12 && x < R.FRENADA_X && !A.frenadoHasta) {
    const resta = R.FRENADA_X - (x + 0.913);
    quiere = resta < moto.v * moto.v / (2 * 6.0) + 0.9 ? 0 : 99;   // a fondo hasta la frenada
    if (quiere === 0 && moto.v < 0.05) A.frenadoHasta = reloj + 1.5;
  }
  if (A.frenadoHasta && reloj < A.frenadoHasta) quiere = 0;
  if (z >= R.MITAD - 1 && x > 59 && x < 78) quiere = 2.6;     // pasillo de pelotitas, bien despacio
  if (examen.paroFinal) quiere = x > R.OCHO.c2[0] + R.OCHO.afuera + 10 ? 6 : 2.3;   // ir hasta el fondo y los ochos, despacio
  else if (x > 80) {   // llegar con la rueda de adelante en el medio de la franja
    const resta = R.LLEGADA.x - 0.05 - (x + 0.913);
    quiere = resta < 0.08 ? 0 : Math.min(3, Math.sqrt(2 * 2.5 * resta));
  }

  // en las frenadas a 0, punto muerto antes de volver a salir
  if (examen.neutroPend && !moto.enPuntoMuerto) quiere = 0;
  if (examen.neutroPend && !moto.enPuntoMuerto && moto.v < 0.05 && reloj >= A.embHasta) { A.embHasta = reloj + 0.3; A.toques = moto.nombreMarcha === '1' ? 1 : -1; }   // de 1ª el punto muerto está arriba
  // marcha que corresponde a la velocidad
  const num = moto.enPuntoMuerto ? 0 : Number(moto.nombreMarcha);
  const objetivo = quiere === 0 ? num : moto.v < 5.5 ? 1 : moto.v < 9 ? 2 : moto.v < 13 ? 3 : 4;
  const e = { izq: false, der: false, eje: Math.max(-1, Math.min(1, ang * 5)), acel: 0, frenoD: false, frenoT: false, embrague: false, cambios: 0 };
  if (!moto.motor) { e.embrague = true; e.arranque = true; return e; }
  if (reloj < A.embHasta) {
    e.embrague = true;
    if (A.toques && moto.emb < 0.4) { e.cambios = A.toques; A.toques = 0; }
    return e;
  }
  const subir = num && num < objetivo && moto.rpm > 5500, bajar = num > objetivo && moto.rpm < 4000;
  if (num === 0 && quiere > 0) { A.embHasta = reloj + 0.35; A.toques = -1; return e; }     // N -> 1
  if (subir || bajar) {
    A.embHasta = reloj + 0.3;
    A.toques = subir ? 1 : -1;
    return e;
  }
  const fino = examen.paroFinal && quiere < 3;   // en los ochos, el puño fino
  if (fino) { if (moto.v < quiere - 0.1) e.acel = 0.12; else if (moto.v > quiere + 0.25) e.frenoT = true; return e; }
  if (moto.v < quiere - 0.3) e.acel = quiere > 20 ? 1 : num === 1 && moto.v < 2 ? 0.4 : 0.6;
  else if (moto.v > quiere + (x > 80 ? 0.15 : 0.6)) { e.frenoD = true; e.frenoT = true; }
  else e.acel = 0.15;
  if (quiere < 1.5 && moto.v < 4 || moto.v < 1.2 && moto.rpm < 1500) e.embrague = true;   // para no plantarla
  return e;
}

// ---- Bucle
const moto = new Moto(R.SALIDA.x, R.SALIDA.z, R.SALIDA.rumbo);
window.__moto = moto;   // para las pruebas
const examen = new Examen();
window.__examen = examen;
let pausaHasta = 0;       // después de una falta, unos segundos quieto antes de volver a la salida

function volverALaSalida() {
  Object.assign(moto, new Moto(R.SALIDA.x, R.SALIDA.z, R.SALIDA.rumbo));
  caidos.clear(); ponerConos();
  Object.assign(A, { i: 0, frenadoHasta: 0, embHasta: 0, toques: 0 });
  camIniciada = false; tramoVisto = 'Recta'; tramoActual = null;
  pastilla(R.TRAMOS.find(t => t.nombre === 'Recta'));
  cartel('Intento ' + examen.intento + ' de ' + INTENTOS, reloj, 2.5, '▼ primera y soltá L de a poco');
}

function mostrarResultado() {
  const ok = examen.estado === 'aprobado';
  const r = document.getElementById('resultado');
  r.classList.toggle('aprobado', ok);
  document.getElementById('res-titulo').textContent = ok ? 'APROBADO' : 'DESAPROBADO';
  document.getElementById('res-sub').textContent = ok
    ? (examen.intento === 1 ? 'En el primer intento, sin faltas.' : `En el intento ${examen.intento} de ${INTENTOS}.`)
    : `Hiciste los ${INTENTOS} intentos.`;
  const lista = document.getElementById('res-lista');
  lista.replaceChildren(...examen.faltas.map((f, i) => {
    const li = document.createElement('li'); li.textContent = `Intento ${i + 1}: ${f}`; return li;
  }));
  r.classList.add('visible');
  document.title = `RESULTADO ${examen.estado} intento=${examen.intento} faltas=${examen.faltas.join(' / ')}`;
  console.log(document.title);
}
window.__mostrarResultado = mostrarResultado;

// Compartir: el menú del celular (WhatsApp, Instagram...); en la compu, copia el texto.
const URL_EXAMEN = 'https://examenmotoriogallegos.vercel.app';
function textoCompartir() {
  if (examen.estado === 'aprobado') {
    const como = examen.intento === 1 ? 'en el primer intento, sin faltas' : `en el intento ${examen.intento} de ${INTENTOS}`;
    return `¡Aprobé el examen de moto de Río Gallegos ${como}! 🏍️ ¿Vos lo pasás? ${URL_EXAMEN}`;
  }
  const ultima = examen.faltas[examen.faltas.length - 1];
  return `Me bocharon en el examen de moto de Río Gallegos 😅${ultima ? ` La última: «${ultima}».` : ''} ¿Vos lo pasás? ${URL_EXAMEN}`;
}
window.__textoCompartir = textoCompartir;
document.getElementById('b-compartir').addEventListener('click', async () => {
  const b = document.getElementById('b-compartir'), texto = textoCompartir();
  if (navigator.share) {
    try { await navigator.share({ title: 'Examen de moto — Río Gallegos', text: texto }); } catch { }
    return;
  }
  try { await navigator.clipboard.writeText(texto); b.textContent = '¡Copiado! Pegalo donde quieras'; }
  catch { window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener'); }
  setTimeout(() => { b.textContent = 'Compartir resultado'; }, 2500);
});
document.getElementById('b-otra').addEventListener('click', () => {
  document.getElementById('resultado').classList.remove('visible');
  examen.intento = 1; examen.faltas = []; examen.reiniciar();
  volverALaSalida();
});
let listo = false, reloj = 0, tramoVisto = '', pieVisto = 0, tramoActual = null;
const tramosVistos = new Set();   // el consejo de cada tramo sale solo la primera vez
// Arriba, siempre a la vista: el intento y la marcha y velocidad recomendadas para el tramo.
function pastilla(t) {
  document.getElementById('tramo').textContent = `Intento ${examen.intento} de ${INTENTOS}` + (t ? ` · ${t.sug}` : '');
}
const PASO = 1 / 120;

function pasoFisica() {
  const ent = P.get('auto') ? autoEntrada() : leerEntrada();
  if (ent.arranque) moto.arrancar();
  if (ent.cambios) moto.cambiar(Math.sign(ent.cambios));
  reloj += PASO;
  if (examen.estado === 'falta') {           // quieto mostrando la falta; después, otro intento o el resultado
    if (reloj >= pausaHasta) {
      document.getElementById('falta').classList.remove('visible');
      if (examen.siguiente()) volverALaSalida(); else mostrarResultado();
    }
    return;
  }
  if (examen.estado !== 'manejando') return;
  moto.paso(PASO, ent);
  chocarBorde();
  if (moto.aviso) { cartel(moto.aviso, reloj, 2.5); moto.aviso = ''; }
  const r = examen.paso(PASO, moto);
  if (!r) return;
  if (r.tipo === 'aviso') { const i = r.texto.indexOf('. '); cartel(i > 0 ? r.texto.slice(0, i) : r.texto, reloj, 4.5, i > 0 ? r.texto.slice(i + 2) : ''); }
  if (r.tipo === 'falta') {
    if (r.cono != null) caidos.set(r.cono, { t: 0, dir: moto.rumbo });
    moto.v = 0;
    const f = document.getElementById('falta');
    document.getElementById('falta-texto').textContent = r.texto;
    document.getElementById('falta-intento').textContent = examen.intento < INTENTOS
      ? `Intento ${examen.intento} de ${INTENTOS} terminado` : 'Era el último intento';
    f.classList.add('visible');
    document.getElementById('cartel').classList.remove('visible');
    try { navigator.vibrate?.(200); } catch { }
    pausaHasta = reloj + 2.8;
    console.log('FALTA', examen.intento, r.texto, `x=${moto.x.toFixed(2)} z=${moto.z.toFixed(2)}`);
  }
  if (r.tipo === 'aprobado') { cartel('¡Aprobado!', reloj, 2); setTimeout(mostrarResultado, 1200); }
}

function dibujar(dt) {
  motoNodo.position.set(moto.x, 0, moto.z);
  motoNodo.rotation.y = Math.PI / 2 - moto.rumbo;
  // parada: apoya el pie izquierdo y la moto se inclina un poco hacia ese lado
  const pie = Math.max(0, Math.min(1, (0.5 - moto.v) / 0.4));
  pieVisto += (pie - pieVisto) * Math.min(1, dt * 8);
  inclNodo.rotation.z = moto.incl - 0.07 * pieVisto;
  ponerConos(dt);
  if (ruedaT) { ruedaT.rotation.x = moto.ruedas; ruedaD.rotation.x = moto.ruedas; }
  sol.position.set(moto.x, 0, moto.z).addScaledVector(SOL_DIR, 30);
  sol.target.position.set(moto.x, 0, moto.z);
  motoNodo.updateMatrixWorld(true);
  ponerCamara(dt);
  if (piernaIzq) { piernaAbajo.visible = !primera && pieVisto > 0.5; piernaIzq.visible = !primera && pieVisto <= 0.5; }
  const t = R.TRAMOS.find(t => t.dentro(moto.x, moto.z));
  if (t && t.nombre !== tramoVisto) { tramoVisto = t.nombre; tramoActual = t; const primera = !tramosVistos.has(t.nombre); tramosVistos.add(t.nombre); cartel(t.nombre, reloj, primera && t.consejo ? 3.5 : 1.8, primera ? t.consejo : ''); pastilla(t); }
  // Avisa cuándo cambiar: el botón ▲ (y la marcha del tablero) se iluminan al llegar a la velocidad recomendada.
  const n = Number(moto.nombreMarcha) || 0, cambios = tramoActual?.cambios;
  const subi = !!cambios && examen.estado === 'manejando' && n >= 1 && n <= cambios.length && moto.v * 3.6 >= cambios[n - 1] && moto.frenoD + moto.frenoT < 0.1;
  document.getElementById('b-sube').classList.toggle('sugerido', subi);
  document.getElementById('marcha').classList.toggle('subi', subi);
  tablero(reloj, moto, ROJO, CORTE);
  sonar();
  render.render(escena, camara);
}

function tamano() {
  const w = innerWidth, h = innerHeight;
  render.setSize(w, h, false);
  camara.aspect = w / h; camara.updateProjectionMatrix();
}
addEventListener('resize', tamano); tamano();

let antes = performance.now(), sobra = 0;
function cuadro(ahora) {
  const dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
  if (listo) {
    sobra += dt;
    while (sobra >= PASO) { pasoFisica(); sobra -= PASO; }
  }
  dibujar(dt);
  requestAnimationFrame(cuadro);
}

if (P.has('sim')) {
  // Prueba: adelanta la simulación sin esperar y dibuja un solo cuadro (para capturas sin ventana).
  const esperar = () => {
    if (!listo) return setTimeout(esperar, 50);
    const n = Math.round(Number(P.get('sim')) / PASO);
    for (let i = 0; i < n; i++) pasoFisica();
    camIniciada = false;
    dibujar(1);
    document.title = `LISTO estado=${examen.estado} intento=${examen.intento} faltas=${examen.faltas.join('|')} x=${moto.x.toFixed(2)} z=${moto.z.toFixed(2)} v=${(moto.v * 3.6).toFixed(1)} t=${reloj.toFixed(1)} marcha=${moto.nombreMarcha} rpm=${Math.round(moto.rpm)} motor=${moto.motor} plantadas=${moto.plantada}`;
    console.log(document.title);
  };
  esperar();
} else {
  requestAnimationFrame(cuadro);
}
