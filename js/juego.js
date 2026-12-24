import * as THREE from 'three';
import { Piloto } from './piloto.js';
import * as R from './recorrido.js';
import { Moto } from './moto.js';
import { VEHICULOS, FICHAS, VISTAS, cargarVehiculo } from './vehiculos.js';
import { Examen, INTENTOS } from './examen.js';
import { prenderSonido, tipoSonido, sonarMotor, efecto } from './sonido.js';
import { leerEntrada, armarMandos, cartel, tablero, ponerTipo, inclinar, inclinacion } from './interfaz.js';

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
// Línea de frenada más gruesa y "FRENÁ ACÁ" pintado antes (Santy, 15 dic: "no entiendo el del freno", "dice frená en
// los conos": se frenaba en el primer cono; lo que cuenta es la rueda de adelante en la línea del final de la fila).
franja(R.FRENADA_X, R.MITAD + 0.3, R.FRENADA_X, R.ANCHO - 0.3, 0.25);
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#eeeeea'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 130px sans-serif'; g.fillText('FRENÁ', 256, 72);
  g.fillText('ACÁ', 256, 190);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.6), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false }));
  // acostado en el piso, leyéndose desde la moto que viene por +x (arriba del texto hacia la línea)
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
  m.position.set(R.FRENADA_X - 5, 0.006, (R.MITAD + R.ANCHO) / 2 - 0.4);
  m.receiveShadow = true;
  escena.add(m);
}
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

// El piloto (js/piloto.js): se sienta en la moto y apoya uno o los dos pies moviendo sus huesos.
const piloto = new Piloto(inclNodo);
if (P.get('debug')) window.piloto = piloto;
const PIES_FIJOS = P.get('pies')?.split(',').map(Number);   // para capturas: ?pies=1,0
fetch('assets/piloto.json').then(r => r.json()).then(j => piloto.cargar(j)).catch(e => console.log('ERROR piloto', e));

// Pantalla de elegir: una tarjeta por vehículo (vista isométrica, cilindrada, potencia, caja) y al tocarla la ficha
// con las cuatro vistas y los datos; desde ahí se rinde.
function armarEleccion() {
  const caja = document.querySelector('#elegir .opciones'), ficha = document.getElementById('ficha');
  let elegido = null;
  for (const [tipo, f] of Object.entries(FICHAS)) {
    const b = document.createElement('button'); b.className = 'tarjeta'; b.dataset.tipo = tipo;
    const barra = Math.min(100, f.cv / 20 * 100);
    b.innerHTML = `<img src="assets/fichas/${tipo}-tarjeta.webp" alt=""><b>${f.nombre} <span class="cc">${f.cc} cc</span></b>
      <small><span>${f.cv} CV</span> · <span>${f.kg} kg</span><br>${f.caja}</small>
      <div class="potencia${f.cv > 20 ? ' pasada' : ''}"><i style="width:${barra}%"></i></div>`;
    b.addEventListener('click', () => {
      elegido = tipo;
      ficha.querySelector('.vistas').innerHTML = VISTAS.map(([v, n]) =>
        `<figure><img src="assets/fichas/${tipo}-${v}.webp" alt="Vista ${n.toLowerCase()}"><figcaption>${n}</figcaption></figure>`).join('');
      ficha.querySelector('h2').innerHTML = `${f.nombre} <span class="cc">${f.cc} cc</span>`;
      ficha.querySelector('dl').innerHTML = [['Cilindrada', `${f.cc} cc`], ['Potencia', `${f.cv} CV`], ['Peso', `${f.kg} kg`],
        ['Caja', f.caja], ['Máxima', `${f.max} km/h`]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      ficha.querySelector('.dice').textContent = f.dice;
      ficha.classList.add('visible');
    });
    caja.appendChild(b);
  }
  ficha.querySelector('.volver').addEventListener('click', () => ficha.classList.remove('visible'));
  ficha.querySelector('.rendir').addEventListener('click', () => { ficha.classList.remove('visible'); empezar(elegido); });
}
let TIPO = 'cambios';
const esAuto = () => TIPO === 'auto';
const sinEmbrague = () => TIPO !== 'cambios' && TIPO !== 'grande';
function empezar(tipo) {
  TIPO = tipo;
  ponerTipo(TIPO); tipoSonido(TIPO);
  Object.assign(moto, new Moto(R.SALIDA.x, R.SALIDA.z, R.SALIDA.rumbo, TIPO));
  document.getElementById('elegir').classList.remove('visible');
  cargarVehiculo(tipo).then(armarMoto, e => console.log('ERROR moto', e));
}
let modeloActual = null;
function armarMoto(m) {
  modeloActual = m;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ruedaT = m.getObjectByName('rueda_tras');
  ruedaD = m.getObjectByName('rueda_del');
  inclNodo.add(m);
  piloto.vehiculo(TIPO);
  document.getElementById('cargando').classList.add('listo');
  listo = true;
  tramoVisto = 'Recta'; pastilla(R.TRAMOS.find(t => t.nombre === 'Recta'));
  cartel(...VEHICULOS[TIPO].salida.slice(0, 1), reloj, 7, VEHICULOS[TIPO].salida[1]);
}

// ---- Cámaras
const camara = new THREE.PerspectiveCamera(60, 1, 0.08, 600);
let primera = (P.get('cam') ?? leer('cam')) === '1';
const camPos = new THREE.Vector3(), camMira = new THREE.Vector3();
let camIniciada = false;
let vistaGiro = 0;   // primera persona: cuánto se mira hacia adentro de la curva

function ponerCamara(dt) {
  const r = moto.rumbo, fx = Math.cos(r), fz = Math.sin(r);
  if (P.get('fija')) {
    const f = P.get('fija').split(',').map(Number);
    camara.position.set(f[0], f[1], f[2]); camara.up.set(0, 1, 0); camara.lookAt(f[3], f[4], f[5]);
    return;
  }
  if (P.get('orbita')) {  // para capturas: cámara alrededor de la moto (grados desde el frente, distancia, alto)
    // opcional: a qué punto de la moto mira (x izquierda, y, z adelante), p. ej. ?orbita=-60,0.6,0.9,0.22,0.72,0.4
    const [g, d, h, lx = 0, ly = 0.8, lz = 0] = P.get('orbita').split(',').map(Number), a = r + g * Math.PI / 180;
    const mira = new THREE.Vector3(lx, ly, lz).applyMatrix4(motoNodo.matrixWorld);
    camara.fov = 40;
    camara.position.set(mira.x + Math.cos(a) * d, h, mira.z + Math.sin(a) * d); camara.up.set(0, 1, 0);
    camara.lookAt(mira); camara.updateProjectionMatrix();
    return;
  }
  if (primera) {
    // Desde el casco: un poco adelante de la cabeza, mirando la pista; se inclina con la moto (menos).
    camara.fov = 80;
    const ojo = piloto.ojos()?.clone() ?? new THREE.Vector3(0, 1.34, 0.2).applyMatrix4(inclNodo.matrixWorld);
    camara.position.copy(ojo);
    // la vista va adonde va a ir la moto, no adonde apunta ahora: en una curva se mira hacia adentro (como se enseña)
    const giroVista = Math.max(-0.6, Math.min(0.6, moto.curva * 2.5));
    vistaGiro += (giroVista - vistaGiro) * Math.min(1, 5 * dt);
    const mira = new THREE.Vector3(Math.cos(r + vistaGiro) * 4, 0, Math.sin(r + vistaGiro) * 4).add(motoNodo.position);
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
}

function cambiarCamara() {
  primera = !primera; camIniciada = false;
  guardar('cam', primera ? '1' : '3');
  rotulosMenu();
}
function cambiarLinea() {
  linea.visible = !linea.visible;
  guardar('linea', linea.visible ? '1' : '0');
  rotulosMenu();
}
// Cámara y línea están en el menú de pausa (24 dic, menos botones en pantalla); en la compu siguen C y L
function rotulosMenu() {
  document.querySelector('#menu [data-menu=camara]').textContent = 'Cámara: ' + (primera ? 'del piloto' : 'de atrás');
  document.querySelector('#menu [data-menu=linea]').textContent = 'Línea del recorrido: ' + (linea.visible ? 'SÍ' : 'NO');
}
armarMandos({ camara: cambiarCamara, linea: cambiarLinea, primerToque: prenderSonido });
rotulosMenu();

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
    if (moto.v > 0.5) { cartel('¡Te chocaste el alambrado!', reloj); efecto('choque'); }
    moto.v = 0; moto.trabado = false;
  }
}

// ---- Sonido (js/sonido.js): se prende con el primer toque
function sonar() { sonarMotor(moto.rpm, moto.acel, listo && !(pausado && !repe)); }

// ---- Manejo automático para pruebas: sigue la línea con embrague y cambios, como una persona
const LINEA = R.linea();
const GANANCIA_BOT = Number(P.get('gb')) || 1.3;
const A = { i: 0, frenadoHasta: 0, embHasta: 0, toques: 0, frenandoD: false };
// En la frenada del D el piloto dosifica el freno como una persona que mira la línea: suelta cuando con lo que le queda
// de lugar ya para frenando suave, y vuelve a apretar cuando no (la tolerancia es de 10 cm; 24 dic).
function autoEntrada() {
  const e = autoEntrada0();
  if (A.frenandoD && !examen.paroEnD) {
    e.acel = 0;
    if (!moto.automatica && !moto.semi) { e.embrague = true; e.palanca = 0; }   // embrague apretado toda la frenada: sin empuje del motor
    const resta = R.FRENADA_X - moto.puntaDelantera()[0] - moto.v * 0.1;   // menos lo que tarda en apretar el freno
    const suelta = moto.v > 0.3 && resta > 0.02 && moto.v * moto.v / (2 * resta) < 3;
    e.frenoD = e.frenoT = !suelta;
  }
  return e;
}
function autoEntrada0() {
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
    const resta = R.FRENADA_X - 0.04 - moto.puntaDelantera()[0];
    if (resta < moto.v * moto.v / (2 * 6.0) + 0.9) A.frenandoD = true;
    quiere = A.frenandoD ? 0 : 99;   // a fondo hasta la frenada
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
  if (!moto.semi && examen.neutroPend && !moto.enPuntoMuerto && moto.v < 0.05 && reloj >= A.embHasta) { A.embHasta = reloj + 0.3; A.toques = moto.nombreMarcha === '1' ? 1 : -1; }   // de 1ª el punto muerto está arriba
  // marcha que corresponde a la velocidad
  const num = moto.enPuntoMuerto ? 0 : Number(moto.nombreMarcha);
  const objetivo = quiere === 0 ? num : moto.v < 5.5 ? 1 : moto.v < 9 ? 2 : moto.v < 13 ? 3 : 4;
  // persecución pura: la curva que lleva al punto que mira, como fracción de la más cerrada posible a esta velocidad
  const curvaQuiere = 2 * Math.sin(ang) / mirar, radioMin = Math.max(2, moto.v * moto.v / (9.81 * Math.tan(35 * Math.PI / 180)));
  const e = { izq: false, der: false, eje: Math.max(-1, Math.min(1, P.get('gb') === '0' ? ang * 5 : curvaQuiere * radioMin * GANANCIA_BOT)), acel: 0, frenoD: false, frenoT: false, embrague: false, cambios: 0 };
  if (P.get('frenar') && reloj > Number(P.get('frenar'))) {   // prueba: clava los dos frenos doblando (?frenar=SEG)
    Object.assign(e, { frenoD: true, frenoT: true, embrague: true }); if (P.get('eje')) e.eje = Number(P.get('eje'));
    return e;
  }
  if (P.get('botones')) {   // prueba: maneja con los botones ◀▶ (todo o nada), como en el celular
    // como una persona con dos botones: mantiene apretado mientras el manubrio todavía no giró lo que quiere
    const k = e.eje; e.eje = null;
    e.der = k > 0.15 && moto.giro < k; e.izq = k < -0.15 && moto.giro > k;
  }
  if (moto.semi) {   // tipo Wave: cambios en fila sin embrague (▲ de N a 1ª; en las frenadas ▼ de 1ª a N)
    if (examen.neutroPend && !moto.enPuntoMuerto) { if (moto.v < 0.05 && moto.pisando === 0 && reloj >= A.embHasta) { e.cambios = -1; A.embHasta = reloj + 0.3; } return e; }
    if (num === 0 && quiere > 0) { if (reloj >= A.embHasta) { e.cambios = 1; A.embHasta = reloj + 0.3; } return e; }
    const sube = num && num < objetivo && moto.rpm > 5500, baja = num > objetivo && moto.rpm < 4000;
    if ((sube || baja) && reloj >= A.embHasta) { e.cambios = sube ? 1 : -1; A.embHasta = reloj + 0.5; }
  }
  if (moto.automatica || moto.semi) {   // motoneta y tipo Wave: solo puño y frenos
    const fino = examen.paroFinal && quiere < 3;
    if (fino) { if (moto.v < quiere - 0.1) e.acel = 0.1; else if (moto.v > quiere + 0.25) e.frenoT = true; return e; }
    if (quiere === 0) { if (moto.v > 0) { e.frenoD = true; e.frenoT = true; } return e; }   // sin embrague: para frenar a 0 hay que frenar
    if (moto.v < quiere - 0.3) e.acel = quiere > 20 ? 1 : moto.v < 2 ? 0.25 : 0.4;
    else if (moto.v > quiere + (x > 80 ? 0.15 : 0.6)) { e.frenoD = true; e.frenoT = true; }
    else e.acel = 0.1;
    return e;
  }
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
  if (fino && moto.grande) {   // la 900 en primera no va tan despacio: los ochos se hacen patinando el embrague
    e.acel = 0.07; e.palanca = moto.v < quiere - 0.1 ? 0.5 : 0.3;
    if (moto.v > quiere + 0.25) e.frenoT = true;
    return e;
  }
  if (fino) { if (moto.v < quiere - 0.1) e.acel = 0.12; else if (moto.v > quiere + 0.25) e.frenoT = true; return e; }
  if (moto.v < quiere - 0.3) e.acel = quiere > 20 ? 1 : num === 1 && moto.v < 2 ? 0.4 : 0.6;
  else if (moto.v > quiere + (x > 80 ? 0.15 : 0.6)) { e.frenoD = true; e.frenoT = true; }
  else e.acel = 0.15;
  if (moto.grande && quiere <= 20 && e.acel) e.acel *= 0.3;   // la 900 tiene nueve veces la potencia: menos gas
  if (quiere < 1.5 && moto.v < 4 || moto.v < 1.2 && moto.rpm < 1500) e.embrague = true;   // para no plantarla
  // la 900 en primera a paso de hombre (pelotitas, 9 km/h) va por debajo del ralentí: se anda patinando el embrague
  if (moto.grande && !e.embrague && moto.rpm < moto.ralenti + 400) {
    if (e.frenoD || e.frenoT) e.embrague = true;                                // frenando: embrague apretado
    else if (moto.v > 0.3) { e.palanca = 0.5; e.acel = Math.max(e.acel ?? 0, 0.25); }   // andando: patinándolo
  }
  return e;
}

// ---- Bucle
const moto = new Moto(R.SALIDA.x, R.SALIDA.z, R.SALIDA.rumbo);
window.__moto = moto;   // para las pruebas
const examen = new Examen();
window.__examen = examen;
let pausaHasta = 0;       // después de una falta, unos segundos quieto antes de volver a la salida

function volverALaSalida() {
  if (grab.length > 30) grabAnterior = grab;
  grab = [];
  Object.assign(moto, new Moto(R.SALIDA.x, R.SALIDA.z, R.SALIDA.rumbo, TIPO));
  caidos.clear(); ponerConos();
  Object.assign(A, { i: 0, frenadoHasta: 0, embHasta: 0, toques: 0, frenandoD: false });
  camIniciada = false; tramoVisto = 'Recta'; tramoActual = null;
  pastilla(R.TRAMOS.find(t => t.nombre === 'Recta'));
  cartel('Intento ' + examen.intento + ' de ' + INTENTOS, reloj, 2.5, esAuto() ? 'Acelerá de a poco' : TIPO === 'semi' ? '▲ primera y acelerá de a poco' : '▼ primera y soltá L de a poco');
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
document.getElementById('b-otra').addEventListener('click', () => rendirDeNuevo());
let listo = false, reloj = 0, tramoVisto = '', pieVisto = 0, pieDerVisto = 0, paradaT = 0, caidaT = 0, tramoActual = null;
const tramosVistos = new Set();   // el consejo de cada tramo sale solo la primera vez
// Arriba, siempre a la vista: el intento y la marcha y velocidad recomendadas para el tramo.
function pastilla(t) {
  document.getElementById('tramo').textContent = `Intento ${examen.intento} de ${INTENTOS}` + (t ? ` · ${esAuto() ? t.sugA : t.sug}` : '');
}
const PASO = 1 / 120;

function pasoFisica() {
  const ent = P.get('auto') ? autoEntrada() : leerEntrada();
  if (P.get('traza') && Math.floor(reloj * (P.get('traza') === '2' ? 20 : 2)) !== Math.floor((reloj - PASO) * (P.get('traza') === '2' ? 20 : 2))) console.log('TRAZA', reloj.toFixed(1), moto.x.toFixed(1), moto.z.toFixed(1), moto.v.toFixed(1), (moto.incl * 57.3).toFixed(0), moto.nombreMarcha, Math.round(moto.rpm));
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
  if (++grabPaso % GRAB_CADA === 0) grabar();
  if (moto.aviso) { cartel(moto.aviso, reloj, 2.5); moto.aviso = ''; }
  const r = examen.paso(PASO, moto);
  distanciaLinea();
  revisarInclinar();
  if (!r) return;
  // parado en el D: el cartel dice a cuánto quedó de la línea (y abajo, pie en el piso y punto muerto)
  if (r.tipo === 'aviso' && r.texto.startsWith('Bien: frenada del D') && examen.lineaD != null)
    r.texto = (examen.lineaD < 0.05 ? 'Bien: justo en la línea' : `Bien: a ${examen.lineaD.toFixed(1).replace('.', ',')} m de la línea`) + r.texto.slice(r.texto.indexOf('. '));
  if (r.tipo === 'aviso') { const i = r.texto.indexOf('. '); cartel(i > 0 ? r.texto.slice(0, i) : r.texto, reloj, 4.5, i > 0 ? r.texto.slice(i + 2) : ''); }
  if (r.tipo === 'falta') {
    if (r.cono != null) caidos.set(r.cono, { t: 0, dir: moto.rumbo });
    efecto(r.cono != null ? 'cono' : r.pelotita != null ? 'pelotita' : r.texto === 'Se te cayó la moto' ? 'caida' : 'falta');
    if (r.cono != null || r.pelotita != null || r.texto === 'Se te cayó la moto') setTimeout(() => efecto('falta'), 350);
    grabar(r.cono);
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
  if (r.tipo === 'aprobado') { cartel('¡Aprobado!', reloj, 2); efecto('aprobado'); setTimeout(mostrarResultado, 1200); }
}

// Llegando a la frenada del D, cuántos metros le faltan a la rueda de adelante para la línea, y "¡FRENÁ!" cuando
// con los dos frenos (o el delantero solo, un poco justo) ya no queda más lugar que el que hace falta para parar.
const FRENO_AVISO = 6;   // m/s²: algo menos que el delantero solo (6,5), así avisa con margen
let distHasta = 0, desacel = 0, vAntes = 0;
function distanciaLinea() {
  desacel += ((vAntes - moto.v) / PASO - desacel) * 0.15; vAntes = moto.v;   // cuánto está frenando (suavizado)
  const d = document.getElementById('distancia');
  const falta = R.FRENADA_X - moto.puntaDelantera()[0];
  const enD = examen.vueltaU && !examen.paroEnD && moto.z >= R.MITAD && Math.cos(moto.rumbo) > 0.7;
  const fmt = m => m.toFixed(m < 10 ? 1 : 0).replace('.', ',');
  if (enD && falta < 30 && falta > -0.5 && examen.estado === 'manejando') {
    const frenar = moto.v * moto.v / (2 * FRENO_AVISO) + moto.v * 0.15;   // + lo que tarda en apretarse el freno
    const m = fmt(Math.max(0, falta));
    // frenando: dónde va a quedar con lo que está frenando ahora (la tolerancia es de 10 cm, así que hay que dosificar)
    const frena = moto.frenoD + moto.frenoT > 0.3 && moto.v > 1 && desacel > 0.5;
    const sobra = frena ? falta - moto.v * moto.v / (2 * desacel) : 0;
    if (frena && sobra > 0.5) ponerDistancia(d, `Aflojá un poco · ${m} m`, 'visible antes');
    else if (frena && sobra < -0.05) ponerDistancia(d, `¡Más freno! · ${m} m`, 'visible ya');
    else if (frena) ponerDistancia(d, `Así · ${m} m`, 'visible bien');
    else if (moto.v > 1 && falta <= frenar + 0.5) ponerDistancia(d, `¡FRENÁ! · ${m} m`, 'visible ya');
    else ponerDistancia(d, `Línea a ${m} m`, 'visible');
    distHasta = reloj + 2.5;
  } else if (examen.estado === 'falta' && examen.lineaD != null && examen.faltas.at(-1) === 'Frenaste antes de la línea' && reloj < distHasta) {
    ponerDistancia(d, `Quedaste a ${fmt(examen.lineaD)} m de la línea`, 'visible antes');
  } else if (d.className) ponerDistancia(d, d.textContent, '');
}
function ponerDistancia(d, texto, clase) {
  if (d.textContent !== texto) d.textContent = texto;
  if (d.className !== clase) { d.className = clase; document.body.classList.toggle('con-distancia', clase !== ''); }
}

function dibujar(dt) {
  motoNodo.position.set(moto.x, 0, moto.z);
  motoNodo.rotation.y = Math.PI / 2 - moto.rumbo;
  // Despacio apoya el pie izquierdo y la moto se inclina un poco hacia ese lado; parada un rato, los dos pies
  // (el director, 15 dic: "que pueda bajar el pie o los 2 pies") y queda derecha.
  const pie = Math.max(0, Math.min(1, (0.5 - moto.v) / 0.4));
  pieVisto += (pie - pieVisto) * Math.min(1, dt * 8);
  paradaT = moto.v < 0.05 ? paradaT + dt : 0;
  pieDerVisto += ((paradaT > 0.6 ? 1 : 0) - pieDerVisto) * Math.min(1, dt * 5);
  inclNodo.rotation.z = moto.incl - 0.07 * pieVisto * (1 - pieDerVisto);
  // Caída: la moto termina de irse al piso del lado al que estaba inclinada (rápido al final, como cae algo pesado).
  caidaT = moto.caida ? caidaT + dt : 0;
  if (moto.caida) {
    const k = Math.min(1, caidaT / 0.55) ** 2, lado = Math.sign(moto.incl) || 1;
    inclNodo.rotation.z = moto.incl + (lado * 1.2 - moto.incl) * k;
  }
  ponerConos(dt);
  if (ruedaT) { ruedaT.rotation.x = moto.ruedas; ruedaD.rotation.x = moto.ruedas; }
  sol.position.set(moto.x, 0, moto.z).addScaledVector(SOL_DIR, 30);
  sol.target.position.set(moto.x, 0, moto.z);
  motoNodo.updateMatrixWorld(true);
  // Contrapeso (técnica de las maniobras lentas): despacio, la moto se inclina y el cuerpo queda más derecho.
  const contra = moto.caida ? 0 : moto.incl * 0.7 * Math.max(0, Math.min(1, (6 - moto.v) / 4));
  piloto.posar(moto.caida ? [0, 0] : PIES_FIJOS ?? [pieVisto, pieDerVisto], primera, contra);
  ponerCamara(dt);
  const t = R.TRAMOS.find(t => t.dentro(moto.x, moto.z));
  if (t && t.nombre !== tramoVisto && !repe) { tramoVisto = t.nombre; tramoActual = t; const primera = !tramosVistos.has(t.nombre); tramosVistos.add(t.nombre); const consejo = sinEmbrague() ? t.consejoA ?? t.consejo : t.consejo; cartel(t.nombre, reloj, primera && consejo ? 3.5 : 1.8, primera ? consejo : ''); pastilla(t); }
  // Avisa cuándo cambiar: el botón ▲ (y la marcha del tablero) se iluminan al llegar a la velocidad recomendada.
  const n = Number(moto.nombreMarcha) || 0, cambios = tramoActual?.cambios;
  const subi = !!cambios && examen.estado === 'manejando' && n >= 1 && n <= cambios.length && moto.v * 3.6 >= cambios[n - 1] && moto.frenoD + moto.frenoT < 0.1;
  document.getElementById('b-sube').classList.toggle('sugerido', subi);
  document.getElementById('marcha').classList.toggle('subi', subi);
  tablero(reloj, moto, moto.rojo, moto.corte);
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
  if (repe) avanzarRepe(dt);
  else if (listo && !pausado) {
    sobra += dt;
    while (sobra >= PASO) { pasoFisica(); sobra -= PASO; }
  }
  dibujar(dt);
  requestAnimationFrame(cuadro);
}

// ---- Menú de pausa (director, 16 dic: "falta volver a elegir moto, ver repetición, ver mapa... con Esc"); en el
// celular, el botón ☰. Mientras está abierto la simulación no avanza.
let pausado = false;
const menu = document.getElementById('menu');
function abrirMenu(si) {
  if (!listo) return;
  pausado = si; menu.classList.toggle('visible', si);
  menu.querySelector('[data-menu=repe]').disabled = !(grab.length > 30 || grabAnterior);
}
document.getElementById('b-menu').addEventListener('click', () => abrirMenu(true));
menu.addEventListener('click', e => {
  const que = e.target.dataset?.menu;
  if (!que) { if (e.target === menu) abrirMenu(false); return; }
  if (que === 'seguir') abrirMenu(false);
  if (que === 'camara') cambiarCamara();
  if (que === 'linea') cambiarLinea();
  if (que === 'inclinar') prenderInclinar(!inclinacion().prendido, true);
  if (que === 'repe') { menu.classList.remove('visible'); verRepe(); }
  if (que === 'mapa') { menu.classList.remove('visible'); verMapa(); }
  if (que === 'otra') { abrirMenu(false); rendirDeNuevo(); }
  if (que === 'elegir') { abrirMenu(false); elegirOtra(); }
});
addEventListener('keydown', e => {
  if (e.code !== 'Escape' || e.repeat) return;
  if (repe) return salirRepe();
  if (document.getElementById('mapa').classList.contains('visible')) return cerrarMapa();
  if (document.getElementById('ficha').classList.contains('visible')) return document.getElementById('ficha').classList.remove('visible');
  if (document.getElementById('resultado').classList.contains('visible') || !listo) return;
  abrirMenu(!pausado);
});
// ---- Doblar inclinando el celu (se prende en el menú y queda guardado)
const tactil = matchMedia('(pointer: coarse)').matches;
async function prenderInclinar(si, avisar) {
  const ok = await inclinar(si);
  const b = menu.querySelector('[data-menu=inclinar]');
  b.textContent = 'Doblar inclinando el celu: ' + (ok ? 'SÍ' : 'NO'); b.classList.toggle('prendido', ok);
  guardar('inclinar', ok ? '1' : '0');
  if (avisar && si && !ok) cartel('No se pudo usar la inclinación', reloj, 4, 'Este celular no lo permite');
  else if (avisar && ok) cartel('Doblás inclinando el celu', reloj, 4, 'Poquito, como un volante');
}
if (tactil && leer('inclinar') === '1') prenderInclinar(true, false);   // en el iPhone el permiso necesita un toque: queda en NO
// Si el celu pasa a vertical manejando (por inclinarlo de más), se pausa en vez de seguir sin poder ver
matchMedia('(orientation: portrait)').addEventListener('change', e => {
  if (e.matches && tactil && listo && !pausado && !repe && examen.estado === 'manejando') abrirMenu(true);
});
let pistaInclinar = !tactil || leer('pistaInclinar') === '1', avisoTorcido = 0;
function revisarInclinar() {
  if (!pistaInclinar && reloj > 9 && !document.getElementById('cartel').classList.contains('visible')) {
    pistaInclinar = true; guardar('pistaInclinar', '1');
    if (!inclinacion().prendido) cartel('También podés doblar inclinando el celu', reloj, 6, 'Prendelo en el menú ☰');
  }
  const i = inclinacion();
  if (i.prendido && i.eje != null && Math.abs(i.grados) > 32 && reloj > avisoTorcido) {
    avisoTorcido = reloj + 6; cartel('No lo inclines tanto', reloj, 2.5, 'Se puede dar vuelta la pantalla');
  }
}

function rendirDeNuevo() {
  document.getElementById('resultado').classList.remove('visible');
  document.getElementById('falta').classList.remove('visible');
  examen.intento = 1; examen.faltas = []; examen.reiniciar();
  volverALaSalida();
}
function elegirOtra() {
  document.getElementById('resultado').classList.remove('visible');
  document.getElementById('falta').classList.remove('visible');
  listo = false; pausado = false;
  modeloActual?.removeFromParent(); modeloActual = null; ruedaT = ruedaD = null;
  examen.intento = 1; examen.faltas = []; examen.reiniciar();
  grab = []; grabAnterior = null; tramosVistos.clear();
  document.getElementById('cargando').classList.remove('listo');
  document.getElementById('elegir').classList.add('visible');
  if (!document.querySelector('#elegir .tarjeta')) armarEleccion();
}

// ---- Repetición: se graba cada intento 30 veces por segundo (posición, inclinación, motor, mandos y los conos
// tirados) y se vuelve a dibujar con la cámara de atrás. Se ve el intento actual o, si recién empieza, el anterior.
const GRAB_CADA = Math.round(1 / 30 / PASO);
const GRAB_CAMPOS = ['x', 'z', 'rumbo', 'incl', 'ruedas', 'v', 'caida', 'giro', 'we', 'marcha', 'emb', 'acel', 'frenoD', 'frenoT', 'motor'];
let grab = [], grabAnterior = null, grabPaso = 0, repe = null;
function grabar(cono) {
  const f = {}; for (const k of GRAB_CAMPOS) f[k] = moto[k];
  if (cono != null) f.cono = cono;
  grab.push(f);
}
function verRepe() {
  const cuadros = grab.length > 30 ? grab : grabAnterior;
  if (!cuadros) return abrirMenu(false);
  const guardado = {}; for (const k of GRAB_CAMPOS) guardado[k] = moto[k];
  repe = { cuadros, t: 0, guardado, caidos: new Map(caidos), primera, cartel: document.getElementById('cartel').className };
  pausado = true; primera = false; camIniciada = false; caidos.clear(); ponerConos();
  document.getElementById('repe-intento').textContent = cuadros === grab ? 'Este intento' : 'Intento anterior';
  document.body.classList.add('repitiendo');
  document.getElementById('repe').classList.add('visible');
  document.getElementById('resultado').classList.remove('visible');
}
function avanzarRepe(dt) {
  repe.t += dt;
  const i = Math.min(repe.cuadros.length - 1, Math.floor(repe.t * 30));
  const f = repe.cuadros[i];
  for (const k of GRAB_CAMPOS) moto[k] = f[k];
  for (let j = repe.ultimo ?? 0; j <= i; j++) if (repe.cuadros[j].cono != null) caidos.set(repe.cuadros[j].cono, { t: 0, dir: repe.cuadros[j].rumbo });
  repe.ultimo = i + 1;
  if (repe.t > repe.cuadros.length / 30 + 1.5) salirRepe();
}
function salirRepe() {
  if (!repe) return;
  for (const k of GRAB_CAMPOS) moto[k] = repe.guardado[k];
  caidos.clear(); for (const [k, v] of repe.caidos) caidos.set(k, v); ponerConos();
  primera = repe.primera; camIniciada = false;
  repe = null;
  document.body.classList.remove('repitiendo');
  document.getElementById('repe').classList.remove('visible');
  if (examen.estado === 'aprobado' || examen.estado === 'desaprobado') { pausado = false; mostrarResultado(); }
  else abrirMenu(true);
}
document.getElementById('b-repe-salir').addEventListener('click', salirRepe);
document.getElementById('b-res-repe').addEventListener('click', verRepe);

// ---- Mapa del playón visto de arriba (el plano del examen): la línea del recorrido, los conos, lo que hizo el
// intento (actual o el anterior) y dónde está la moto.
function verMapa() {
  const caja = document.getElementById('mapa'); caja.classList.add('visible');
  const c = document.getElementById('mapa-lienzo'), r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = r.width * dpr; c.height = r.height * dpr;
  const g = c.getContext('2d');
  const x0 = -2, x1 = R.LARGO + 2, z0 = R.OCHO.c1[1] - R.OCHO.afuera - 1.5, z1 = R.ANCHO + 1.5;
  const k = Math.min(c.width / (x1 - x0), c.height / (z1 - z0));
  const ox = (c.width - (x1 - x0) * k) / 2, oz = (c.height - (z1 - z0) * k) / 2;
  const X = x => ox + (x - x0) * k, Z = z => oz + (z - z0) * k;
  g.fillStyle = '#6f6c66'; g.fillRect(X(0), Z(0), R.LARGO * k, R.ANCHO * k);
  const O = R.OCHO; g.fillRect(X(O.c1[0] - O.afuera), Z(O.c1[1] - O.afuera), (O.c2[0] - O.c1[0] + 2 * O.afuera) * k, (2 * O.afuera) * k);
  g.strokeStyle = '#eee'; g.lineWidth = Math.max(1, 0.12 * k);
  g.setLineDash([1.8 * k, 1.2 * k]); g.beginPath(); g.moveTo(X(12), Z(R.MITAD)); g.lineTo(X(R.LARGO - 1), Z(R.MITAD)); g.stroke(); g.setLineDash([]);
  g.lineWidth = Math.max(2, 0.25 * k); g.beginPath(); g.moveTo(X(R.FRENADA_X), Z(R.MITAD + 0.3)); g.lineTo(X(R.FRENADA_X), Z(R.ANCHO - 0.3)); g.stroke();
  g.strokeStyle = '#e8c030'; g.lineWidth = Math.max(2, R.LLEGADA.franja * k);
  g.beginPath(); g.moveTo(X(R.LLEGADA.x), Z(R.LLEGADA.z1)); g.lineTo(X(R.LLEGADA.x), Z(R.LLEGADA.z2)); g.stroke();
  const trazo = (pts, color, ancho) => { g.strokeStyle = color; g.lineWidth = ancho; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); };
  trazo(R.linea(), '#4fa8ff', Math.max(2, 0.12 * k));
  const hecho = grab.length > 30 ? grab : grabAnterior ?? grab;
  if (hecho.length > 1) trazo(hecho.map(f => [f.x, f.z]), '#ffd34a', Math.max(2, 0.16 * k));
  for (const [x, z] of R.CONOS) { g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(X(x), Z(z), Math.max(2.5, 0.22 * k), 0, 7); g.fill(); }
  for (const [x, z] of R.PELOTITAS) { g.fillStyle = '#f1d625'; g.beginPath(); g.arc(X(x), Z(z), Math.max(2, 0.12 * k), 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.font = `700 ${Math.max(11, 0.75 * k)}px system-ui, sans-serif`; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 4;
  for (const [t, x, z] of [['Salida', R.SALIDA.x, 1.2], ['Zigzag', 32.5, 0.9], ['Vuelta en U', 6, R.MITAD + 0.3], ['A fondo', 34, R.ANCHO - 0.7],
    ['Frená en la línea', R.FRENADA_X, R.ANCHO + 1.1], ['Pelotitas', 68, R.ANCHO - 0.7], ['Franja', R.LLEGADA.x - 2, R.ANCHO + 1.1], ['Dos ochos', 9.25, O.c1[1] - O.afuera - 0.4]])
    g.fillText(t, X(x), Z(z));
  g.shadowBlur = 0;
  // la moto: un punto con una flecha hacia donde mira
  const mx = X(moto.x), mz = Z(moto.z), d = Math.max(9, 0.9 * k);
  g.fillStyle = '#ff4a3a'; g.beginPath(); g.moveTo(mx + Math.cos(moto.rumbo) * d, mz + Math.sin(moto.rumbo) * d);
  g.lineTo(mx + Math.cos(moto.rumbo + 2.5) * d * 0.6, mz + Math.sin(moto.rumbo + 2.5) * d * 0.6);
  g.lineTo(mx + Math.cos(moto.rumbo - 2.5) * d * 0.6, mz + Math.sin(moto.rumbo - 2.5) * d * 0.6); g.fill();
}
function cerrarMapa() { document.getElementById('mapa').classList.remove('visible'); abrirMenu(true); }
document.getElementById('b-mapa-cerrar').addEventListener('click', cerrarMapa);
window.__menu = { abrirMenu, verRepe, salirRepe, verMapa, cerrarMapa, elegirOtra, rendirDeNuevo };
if (P.has('sim')) window.__avanzarRepe = dt => { if (repe) avanzarRepe(dt); dibujar(dt); };   // pruebas: sin requestAnimationFrame

// Al entrar se elige el vehículo (en las pruebas, ?moto=cambios|auto lo salta)
if (P.get('moto')) empezar(VEHICULOS[P.get('moto')] ? P.get('moto') : 'cambios');
else {
  document.getElementById('elegir').classList.add('visible');
  armarEleccion();
}

if (P.has('sim')) {
  // Prueba: adelanta la simulación sin esperar y dibuja un solo cuadro (para capturas sin ventana).
  const esperar = () => {
    if (!listo || !piloto.listo) return setTimeout(esperar, 50);   // también el piloto (si la moto carga antes, salía sin piloto)
    const n = Math.round(Number(P.get('sim')) / PASO);
    for (let i = 0; i < n; i++) pasoFisica();
    camIniciada = false;
    dibujar(1);
    window.__avanzar = (seg, cuadro = 1 / 30) => { const n = Math.round(seg / PASO); for (let i = 0; i < n; i++) pasoFisica(); dibujar(cuadro); };   // para grabar secuencias
    document.title = `LISTO estado=${examen.estado} intento=${examen.intento} faltas=${examen.faltas.join('|')} x=${moto.x.toFixed(2)} z=${moto.z.toFixed(2)} v=${(moto.v * 3.6).toFixed(1)} t=${reloj.toFixed(1)} marcha=${moto.nombreMarcha} rpm=${Math.round(moto.rpm)} motor=${moto.motor} plantadas=${moto.plantada}`;
    console.log(document.title);
  };
  esperar();
} else {
  requestAnimationFrame(cuadro);
}
