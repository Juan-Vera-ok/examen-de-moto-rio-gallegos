// Sonido sintetizado en el navegador (22 dic): no hay una grabación de moto libre (CC0) que sirva, así que el motor se
// arma a partir de sus explosiones. Un motor de 4 tiempos explota una vez cada dos vueltas por cilindro: el
// monocilíndrico de una 150 a 1.400 rpm hace ~12 "pop" por segundo y la 900 de 4 cilindros, 4 veces más. Se genera un
// lazo de un segundo a 3.000 rpm y se lo acelera según las rpm (como se hacía con la grabación). Además: golpe de cono,
// caída, choque con el alambrado, chicharra de falta y campanita de aprobado.
//
// Los parlantes de un celular casi no dan graves (menos de ~200 Hz), así que cada explosión lleva también un chasquido
// agudo y la saturación suma armónicos: así se oye el golpeteo también en el celu.

const RPM_LAZO = 3000;

// Cómo suena cada motor: cilindros, resonancia del escape (Hz), cuánto dura, cuánto chasquido y cuánto ahogado
const MOTORES = {
  cambios: { cil: 1, res: 95, res2: 420, res3: 1500, dura: 0.010, ruido: 0.7, tic: 0.15, corte: 1 },
  semi: { cil: 1, res: 105, res2: 460, res3: 1650, dura: 0.009, ruido: 0.65, tic: 0.16, corte: 1 },
  auto: { cil: 1, res: 80, res2: 360, res3: 1200, dura: 0.012, ruido: 0.4, tic: 0.06, corte: 0.75 },   // motoneta: más ahogada
  grande: { cil: 4, res: 210, res2: 640, res3: 1900, dura: 0.0045, ruido: 0.35, tic: 0.06, corte: 1.4 },
};

let audio = null, fuente = null, filtro = null, volumen = null, salida = null, tipo = 'cambios';
const lazos = {};

// Se llama con el primer toque o tecla (los navegadores no dejan sonar antes)
export function prenderSonido() {
  if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
  try {
    audio = new AudioContext();
    salida = audio.createDynamicsCompressor(); salida.connect(audio.destination);
    volumen = audio.createGain(); volumen.gain.value = 0;
    filtro = audio.createBiquadFilter(); filtro.type = 'lowpass'; filtro.Q.value = 0.8;
    filtro.connect(volumen); volumen.connect(salida);
    ponerMotor(tipo);
  } catch { audio = null; }
}

export function tipoSonido(t) { tipo = MOTORES[t] ? t : 'cambios'; if (audio) ponerMotor(tipo); }

function ponerMotor(t) {
  if (fuente) { try { fuente.stop(); } catch { } fuente.disconnect(); }
  fuente = audio.createBufferSource();
  fuente.buffer = lazos[t] ??= armarLazo(MOTORES[t], audio.sampleRate);
  fuente.loop = true; fuente.connect(filtro); fuente.start();
}

// Un segundo de motor a RPM_LAZO: las explosiones con un poco de desparejo (un motor real no es un metrónomo).
// La cantidad de explosiones es entera, así el lazo empalma sin salto; lo que se pasa del final vuelve al principio.
function armarLazo(m, sr) {
  const porSeg = RPM_LAZO / 60 / 2 * m.cil, n = Math.round(porSeg), largo = Math.round(sr);
  const d = new Float32Array(largo), periodo = largo / n;
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const cola = Math.round(sr * m.dura * 6);
  for (let k = 0; k < n; k++) {
    const amp = (1 + (azar() - 0.5) * 0.25) * (m.cil === 4 ? [1, 0.9, 1.05, 0.93][k % 4] : 1);
    const ini = Math.round(k * periodo + (azar() - 0.5) * periodo * 0.06);
    for (let i = 0; i < cola; i++) {
      const t = i / sr;
      const v = Math.exp(-t / m.dura) * Math.sin(2 * Math.PI * m.res * t)
        + 0.6 * Math.exp(-t / (m.dura * 0.5)) * Math.sin(2 * Math.PI * m.res2 * t)
        + 0.35 * Math.exp(-t / (m.dura * 0.3)) * Math.sin(2 * Math.PI * m.res3 * t)
        + m.ruido * (azar() * 2 - 1) * Math.exp(-t / (m.dura * 0.4))
        + m.tic * Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t / 0.0012);
      d[((ini + i) % largo + largo) % largo] += amp * v;
    }
  }
  // un poco de "aire" de fondo (admisión), saturación suave y normalizado
  let pico = 0;
  for (let i = 0; i < largo; i++) { d[i] = Math.tanh(1.6 * (d[i] + (azar() * 2 - 1) * 0.03)); pico = Math.max(pico, Math.abs(d[i])); }
  const b = new AudioBuffer({ length: largo, sampleRate: sr, numberOfChannels: 1 });
  b.getChannelData(0).set(d.map(x => x / pico * 0.9));
  return b;
}

// En cada cuadro: rpm del motor, puño (0..1) y si tiene que sonar
export function sonarMotor(rpm, acel, suena) {
  if (!fuente) return;
  const t = audio.currentTime, vel = Math.max(0.25, Math.min(4, rpm / RPM_LAZO)), m = MOTORES[tipo];
  fuente.playbackRate.setTargetAtTime(vel, t, 0.03);
  // con el puño abierto el escape suena más fuerte y más brillante
  filtro.frequency.setTargetAtTime((1400 + 3000 * acel) * m.corte * Math.max(1, vel * 0.8), t, 0.05);
  volumen.gain.setTargetAtTime(!suena || rpm < 100 ? 0 : 0.22 + 0.4 * acel, t, 0.05);
}

// ---- Efectos cortos
function tono(f, ini, dura, { forma = 'sine', vol = 0.3, hasta = f, ataque = 0.005 } = {}) {
  const t = audio.currentTime + ini, o = audio.createOscillator(), g = audio.createGain();
  o.type = forma; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g); g.connect(salida); o.start(t); o.stop(t + dura + 0.02);
}
function ruido(ini, dura, { vol = 0.4, f = 1000, q = 1, tipoF = 'bandpass' } = {}) {
  const t = audio.currentTime + ini, n = Math.round(audio.sampleRate * dura);
  const b = audio.createBuffer(1, n, audio.sampleRate), c = b.getChannelData(0);
  for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = audio.createBufferSource(), fl = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = b; fl.type = tipoF; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol;
  s.connect(fl); fl.connect(g); g.connect(salida); s.start(t);
}

export function efecto(que) {
  if (!audio || audio.state !== 'running') return;
  if (que === 'cono') {          // cono de goma: un "tok" hueco
    tono(330, 0, 0.14, { vol: 0.45, hasta: 190 }); ruido(0, 0.05, { vol: 0.35, f: 1500, q: 2 });
  } else if (que === 'pelotita') {   // pelotita de tenis: más chico y agudo
    tono(620, 0, 0.08, { vol: 0.35, hasta: 420 }); ruido(0, 0.03, { vol: 0.25, f: 2500, q: 3 });
  } else if (que === 'caida') {  // moto al piso: golpe seco y raspón de chapa
    tono(90, 0, 0.35, { vol: 0.6, hasta: 45 }); ruido(0, 0.45, { vol: 0.6, f: 900, q: 0.7 });
    ruido(0.12, 0.5, { vol: 0.25, f: 3500, q: 1.5 });
  } else if (que === 'choque') { // alambrado: golpe y alambre que vibra
    tono(110, 0, 0.3, { vol: 0.55, hasta: 60 }); ruido(0, 0.3, { vol: 0.45, f: 700, q: 0.8 });
    tono(1250, 0.02, 0.5, { vol: 0.08, forma: 'triangle', hasta: 1180 });
  } else if (que === 'falta') {  // chicharra del examinador: dos toques graves
    for (const ini of [0, 0.24]) tono(196, ini, 0.18, { forma: 'square', vol: 0.12, ataque: 0.01 });
  } else if (que === 'aprobado') {   // campanita: do, mi, sol
    [523, 659, 784].forEach((f, i) => tono(f, i * 0.13, 0.6, { vol: 0.22 }));
  }
}
export { armarLazo as _armarLazo, MOTORES as _MOTORES };   // para las pruebas
