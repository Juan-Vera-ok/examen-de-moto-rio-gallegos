// Mandos en pantalla al estilo de una consola portátil, repartidos como en una moto de verdad:
//   L = embrague (mano izquierda: deslizar ↓ suelta de a poco)   R = los dos frenos (freno combinado; Mauri, 22 dic)
//   ▲▼ al lado del rombo = pedal de cambios (los toca el pulgar derecho al soltar el gas) ACEL = puño del acelerador (mano derecha)
//   cruceta ◀▶ y palanca = manubrio (así el pulgar izquierdo queda para L y doblar)        FRENO = freno trasero (pie derecho)
//   START = arranque                        CÁM y LÍNEA = cámara y línea del recorrido
// Y el teclado en la compu.

const est = {
  acel: 0, palanca: null, frenoD: false, frenoT: false, izq: false, der: false, eje: null,
  cambios: 0,      // toques del pedal de cambios que todavía no se usaron (+ sube, - baja)
  arranque: false, // se apretó START
};
const tec = { acel: false, embrague: false, frenoD: false, frenoT: false, izq: false, der: false };
// Mando (joystick) por Bluetooth en el celular o USB en la compu, con la distribución estándar de la Gamepad API
// (Mauri, 22 dic: "con joystick yo creo que sí va"): RT acelera (analógico), LT freno delantero, A o B freno trasero,
// LB embrague (sin embrague: freno trasero), palanca izquierda o cruceta ◀▶ doblan, Y o cruceta ▲ sube cambio,
// X o cruceta ▼ baja, START arranca, SELECT/VIEW abre el menú, clic de la palanca derecha cámara, de la izquierda línea.
const pad = { acel: 0, frenoD: false, frenoT: false, embrague: false, izq: false, der: false, eje: null };

// Doblar inclinando el celular como un volante (22 dic: "más de 2 dedos en la pantalla"): libera el pulgar izquierdo.
// Del giro del celu (beta, gamma) sale hacia dónde cae la gravedad en el plano de la pantalla; el ángulo de esa caída
// respecto de la vertical de la pantalla es lo inclinado del volante. Lleno a 18°: así no hace falta inclinarlo tanto
// como para que el celu pase a vertical (pasa a ~45-60° según el teléfono; si pasa, el juego se pausa).
const INCL_ZONA = 2.5, INCL_LLENO = 18;   // grados
const incl = { prendido: false, grados: 0, eje: null };
function alInclinar(e) {
  if (e.beta == null || e.gamma == null) return;
  const r = Math.PI / 180, b = e.beta * r, g = e.gamma * r;
  const ang = ((screen.orientation?.angle ?? window.orientation ?? 0) % 360 + 360) % 360;
  if (ang === 0 || ang === 180) { incl.eje = null; incl.grados = 0; return; }   // vertical: no se dobla
  const t = ang * r, dx = Math.cos(b) * Math.sin(g), dy = -Math.sin(b);   // gravedad en el celu (x derecha, y arriba)
  const sx = dx * Math.cos(t) - dy * Math.sin(t), sy = dx * Math.sin(t) + dy * Math.cos(t);   // en la pantalla
  if (Math.hypot(sx, sy) < 0.25) { incl.eje = null; incl.grados = 0; return; }   // casi acostado: no se sabe para dónde está
  const a = Math.atan2(sx, -sy) / r;
  incl.grados = a;
  const k = Math.max(0, Math.min(1, (Math.abs(a) - INCL_ZONA) / (INCL_LLENO - INCL_ZONA))) * Math.sign(a);
  incl.eje = incl.eje == null ? k : incl.eje + (k - incl.eje) * 0.35;   // un poco suavizado
}
// Se prende desde el menú (en el iPhone el permiso se pide con un toque). Devuelve si quedó prendido.
export async function inclinar(si) {
  if (si) {
    try { if (typeof DeviceOrientationEvent?.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') return false; }
    catch { return false; }
    addEventListener('deviceorientation', alInclinar);
    try { screen.orientation?.lock?.('landscape').catch(() => { }); } catch { }
  } else { removeEventListener('deviceorientation', alInclinar); incl.eje = null; }
  incl.prendido = si;
  return si;
}
export const inclinacion = () => incl;
// Motoneta automática y moto tipo Wave: no hay palanca de embrague; L es el freno trasero (en la motoneta está en la
// mano izquierda; en la Wave es el pedal derecho, pero en el celular queda mejor a la izquierda). La motoneta además
// no tiene cambios ni START (arranca sola).
let automatica = false;   // sin embrague (motoneta o semiautomática)
export function ponerTipo(tipo) {
  automatica = tipo !== 'cambios' && tipo !== 'grande';
  document.body.classList.toggle('sin-embrague', automatica);
  document.body.classList.toggle('automatica', tipo === 'auto');
  document.querySelector('#b-l .txt').innerHTML = automatica ? 'L<small>freno trasero</small>' : 'L<small>embrague · deslizá ↓</small>';
}

// Sigue a un dedo mientras se arrastra; mover recibe (x, y) de -1 a 1 dentro del elemento.
function seguirDedo(el, mover, soltar, empezar) {
  let dedo = null;
  const pos = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); dedo = e.pointerId; try { el.setPointerCapture(dedo); } catch { }
    empezar?.(...pos(e)); mover(...pos(e));
    sonidoListo?.();
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === dedo) mover(...pos(e)); });
  const fin = e => { if (e.pointerId === dedo) { dedo = null; soltar(); } };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, fin);
}
function mantener(id, clave) {
  const b = document.getElementById(id);
  seguirDedo(b, () => { est[clave] = true; b.classList.add('apretado'); }, () => { est[clave] = false; b.classList.remove('apretado'); });
}

let sonidoListo = null;
export function armarMandos({ camara, linea, primerToque }) {
  sonidoListo = primerToque;

  // Cruceta: ◀ ▶ doblan mientras se mantienen.
  const cruceta = document.getElementById('cruceta');
  const fl = n => cruceta.querySelector('.flecha.' + n);
  seguirDedo(cruceta, (x, y) => {
    est.izq = x < -0.2; est.der = x > 0.2;
    fl('izq').classList.toggle('apretada', est.izq); fl('der').classList.toggle('apretada', est.der);
  }, () => { est.izq = est.der = false; fl('izq').classList.remove('apretada'); fl('der').classList.remove('apretada'); });

  // Pedal de cambios: un toque, un cambio.
  for (const [id, p] of [['b-sube', 1], ['b-baja', -1]]) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); est.cambios += p; navigator.vibrate?.(15); b.classList.add('apretado'); primerToque?.(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('apretado'));
  }

  // Palanca: dobla de a poco según cuánto se la corre.
  const palanca = document.getElementById('palanca'), perilla = palanca.querySelector('.perilla');
  seguirDedo(palanca, (x, y) => {
    const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1;
    x *= k; y *= k;
    est.eje = Math.abs(x) < 0.08 ? 0 : x;
    perilla.style.transform = `translate(calc(-50% + ${x * 40}%), calc(-50% + ${y * 40}%))`;
  }, () => { est.eje = null; perilla.style.transform = ''; });
  // Inclinando el celu, la perilla muestra cuánto se está doblando
  const mostrarIncl = () => {
    requestAnimationFrame(mostrarIncl);
    if (est.eje == null && incl.prendido) perilla.style.transform = `translate(calc(-50% + ${(incl.eje ?? 0) * 40}%), -50%)`;
  };
  mostrarIncl();

  // Acelerador: al tocar abre un 25 %; deslizando el dedo hacia arriba abre más y hacia abajo cierra (como girar el puño).
  const acel = document.getElementById('b-acel'), relleno = acel.querySelector('.relleno');
  let y0 = 0, base = 0.25;
  seguirDedo(acel, (x, y) => {
    est.acel = Math.max(0.05, Math.min(1, base + (y0 - y) * 0.9));
    relleno.style.height = Math.round(est.acel * 100) + '%';
    acel.classList.add('apretado');
  }, () => { est.acel = 0; relleno.style.height = '0%'; acel.classList.remove('apretado'); }, (x, y) => { y0 = y; });

  mantener('b-freno', 'frenoT');
  // Embrague (L): al tocar se aprieta la palanca entera; deslizando el dedo hacia abajo se la va
  // soltando de a poco (zona de fricción). Si se levanta el dedo de golpe, se larga el embrague.
  const bl = document.getElementById('b-l'), rl = bl.querySelector('.relleno');
  let ly0 = 0;
  seguirDedo(bl, (x, y) => {
    if (automatica) { est.frenoL = true; bl.classList.add('apretado'); return; }
    est.palanca = Math.max(0, Math.min(1, (y - ly0) / 3.2));
    rl.style.width = Math.round((1 - est.palanca) * 100) + '%';
    bl.classList.add('apretado');
  }, () => { est.palanca = null; est.frenoL = false; rl.style.width = '0%'; bl.classList.remove('apretado'); }, (x, y) => { ly0 = y; });
  mantener('b-r', 'frenoD');
  document.getElementById('b-start').addEventListener('pointerdown', e => { e.preventDefault(); est.arranque = true; primerToque?.(); });
  document.getElementById('b-camara').addEventListener('pointerdown', e => { e.preventDefault(); camara(); });
  document.getElementById('b-linea').addEventListener('pointerdown', e => { e.preventDefault(); linea(); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());

  // Teclado: W/↑ acelera, S/↓ freno trasero, Espacio freno delantero, Shift embrague,
  // E/Q sube/baja cambio, A/D o ←/→ doblan, Enter arranca, C cámara, L línea.
  const teclas = {
    ArrowUp: 'acel', KeyW: 'acel', ArrowDown: 'frenoT', KeyS: 'frenoT', Space: 'frenoD',
    ShiftLeft: 'embrague', ShiftRight: 'embrague', ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der',
  };
  addEventListener('keydown', e => {
    primerToque?.();
    if (teclas[e.code]) { tec[teclas[e.code]] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'KeyE') est.cambios++;
    if (e.code === 'KeyQ') est.cambios--;
    if (e.code === 'Enter') est.arranque = true;
    if (e.code === 'KeyC') camara();
    if (e.code === 'KeyL') linea();
  });
  addEventListener('keyup', e => { if (teclas[e.code]) tec[teclas[e.code]] = false; });
  addEventListener('blur', () => { for (const k in tec) tec[k] = false; });
  if (navigator.getGamepads) leerMando({ camara, linea, primerToque });
  addEventListener('pointerdown', () => document.body.classList.remove('con-mando'), true);
}

// Pantallas que se manejan con el mando: la de más arriba que esté abierta
function pantallaAbierta() {
  if (document.body.classList.contains('repitiendo')) return document.getElementById('repe');
  for (const id of ['ficha', 'mapa', 'menu', 'resultado', 'elegir']) {
    const el = document.getElementById(id);
    if (el?.classList.contains('visible')) return el;
  }
  return null;
}
const botonesDe = p => [...p.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent !== null);
const enfocado = p => botonesDe(p).find(b => b === document.activeElement);
// Mueve el foco al botón más cercano en esa dirección (o al primero si no había ninguno)
function moverFoco(p, dir) {
  const bs = botonesDe(p); if (!bs.length) return;
  const f = enfocado(p);
  if (!f || !dir) return enfocar(bs.find(b => b.matches('.rendir, [data-menu=seguir], #b-otra')) ?? bs[0]);
  const c = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [fx, fy] = c(f);
  let mejor = null, md = Infinity;
  for (const b of bs) {
    if (b === f) continue;
    const [bx, by] = c(b), dx = bx - fx, dy = by - fy, avance = dx * dir[0] + dy * dir[1];
    const costado = Math.abs(dx * dir[1] - dy * dir[0]);
    if (avance <= 4 || costado > avance * 1.2) continue;   // solo lo que está más o menos para ese lado
    const d = avance + costado * 3;
    if (d < md) { md = d; mejor = b; }
  }
  if (mejor) enfocar(mejor);
}
function enfocar(b) { try { b.focus({ focusVisible: true }); } catch { b.focus(); } }

// El mando se lee en cada cuadro (también con el menú abierto, para poder cerrarlo con SELECT).
function leerMando({ camara, linea, primerToque }) {
  let antes = [], antesEje = [0, 0], antesP = null;
  const vuelta = () => {
    requestAnimationFrame(vuelta);
    const m = [...navigator.getGamepads()].find(g => g && g.connected);
    if (!m) { if (antes.length) { Object.assign(pad, { acel: 0, frenoD: false, frenoT: false, embrague: false, izq: false, der: false, eje: null }); antes = []; } return; }
    const b = i => m.buttons[i] ? m.buttons[i].value > 0.3 || m.buttons[i].pressed : false;
    const toco = i => b(i) && !antes[i];
    const x = m.axes[0] || 0;
    // Con una pantalla abierta (elegir moto, pausa, resultado, mapa, repetición) el mando la maneja y no la moto
    const p = pantallaAbierta();
    if (p !== antesP) { antesP = p; if (p && document.body.classList.contains('con-mando')) moverFoco(p, null); }   // marca el botón principal
    if (p) {
      Object.assign(pad, { acel: 0, frenoD: false, frenoT: false, embrague: false, izq: false, der: false, eje: null });
      const y = m.axes[1] || 0, eje = [x > 0.5 ? 1 : x < -0.5 ? -1 : 0, y > 0.5 ? 1 : y < -0.5 ? -1 : 0];
      const dir = toco(14) ? [-1, 0] : toco(15) ? [1, 0] : toco(12) ? [0, -1] : toco(13) ? [0, 1]
        : (eje[0] || eje[1]) && !(antesEje[0] || antesEje[1]) ? eje : null;
      antesEje = eje;
      if (dir) moverFoco(p, dir);
      if (toco(0) || toco(9)) { const f = enfocado(p); if (f) f.click(); else moverFoco(p, null); }
      if (toco(1) || toco(8)) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      if (m.buttons.some((_, i) => toco(i)) || dir) document.body.classList.add('con-mando');
      antes = m.buttons.map((_, i) => b(i));
      return;
    }
    antesEje = [0, 0];
    pad.acel = Math.max(m.buttons[7]?.value || 0, 0);
    pad.frenoD = b(6);
    pad.frenoT = b(0) || b(1);
    pad.embrague = b(4);
    pad.izq = b(14); pad.der = b(15);
    pad.eje = Math.abs(x) > 0.15 ? Math.sign(x) * (Math.abs(x) - 0.15) / 0.85 : null;
    if (toco(3) || toco(12)) est.cambios++;
    if (toco(2) || toco(13)) est.cambios--;
    if (toco(9)) est.arranque = true;
    if (toco(11)) camara();
    if (toco(10)) linea();
    if (toco(8)) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    if (m.buttons.some((_, i) => toco(i))) { primerToque?.(); document.body.classList.add('con-mando'); }
    antes = m.buttons.map((_, i) => b(i));
  };
  vuelta();
}

// Lo que se pide en este paso. Los toques del pedal y el arranque se entregan una sola vez.
export function leerEntrada() {
  const e = {
    acel: Math.max(est.acel, tec.acel ? 1 : 0, pad.acel), palanca: automatica ? null : est.palanca,
    embrague: !automatica && (tec.embrague || pad.embrague),
    frenoD: est.frenoD || tec.frenoD || pad.frenoD,
    frenoT: est.frenoT || est.frenoD || tec.frenoT || est.frenoL || pad.frenoT || (automatica && (tec.embrague || pad.embrague)),
    izq: est.izq || tec.izq || pad.izq, der: est.der || tec.der || pad.der,
    eje: est.eje ?? pad.eje ?? (est.izq || est.der || tec.izq || tec.der || pad.izq || pad.der || !incl.prendido ? null : incl.eje),
    cambios: est.cambios, arranque: est.arranque,
  };
  est.cambios = 0; est.arranque = false;
  return e;
}

let cartelHasta = 0;
// Cartel del medio: un título corto y, si hace falta, un renglón chico debajo.
export function cartel(texto, ahora, dura = 2.2, detalle = '') {
  const c = document.getElementById('cartel');
  const clave = texto + '|' + detalle;
  if (c.dataset.clave !== clave) {
    c.dataset.clave = clave;
    const b = document.createElement('b'); b.textContent = texto;
    c.replaceChildren(b);
    if (detalle) { const d = document.createElement('small'); d.textContent = detalle; c.append(d); }
  }
  c.classList.toggle('largo', texto.length > 40);
  c.classList.add('visible');
  cartelHasta = ahora + dura;
}

// Tablero: marcha, velocidad y cuentavueltas.
export function tablero(ahora, moto, rojo, corte) {
  if (ahora > cartelHasta) document.getElementById('cartel').classList.remove('visible');
  document.getElementById('velocidad').textContent = Math.round(moto.v * 3.6);
  const m = document.getElementById('marcha');
  m.textContent = moto.nombreMarcha;
  m.classList.toggle('neutro', moto.enPuntoMuerto);
  const rpm = moto.rpm;
  const barra = document.getElementById('rpm-barra');
  barra.style.width = Math.min(100, rpm / corte * 100) + '%';
  barra.classList.toggle('rojo', rpm > rojo);
  document.getElementById('rpm-texto').textContent = moto.motor ? Math.round(rpm / 100) * 100 + ' rpm' : 'APAGADO';
  document.getElementById('emb').classList.toggle('prendido', moto.emb < 0.5);
  document.getElementById('b-start').classList.toggle('llama', !moto.motor);
}
