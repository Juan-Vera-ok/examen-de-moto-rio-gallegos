// Sonido del motor: grabaciones de motos de verdad de IkBenAnders ("Startup, Idle & Rev", OpenGameArt, CC-BY-SA 3.0;
// 22 dic, el motor sintetizado "no convence"). De cada una se recortaron tramos parejos con una cantidad entera de
// explosiones y un fundido en la unión, así el lazo empalma sin salto (los recortes también son CC-BY-SA 3.0).
// Un solo lazo de ralentí acelerado hasta 7 veces "suena tipo juguete" (Juan, 22 dic): el monocilíndrico tiene dos, de
// la misma moto (090912-023), y se pasa de uno al otro según las rpm, así ninguno se acelera más de ~2 veces.
//   moto-1cil-bajo.wav: ralentí a 1.183 rpm (10 explosiones por segundo)    moto-1cil-alto.wav: sostenida a 6.171 rpm
//   moto-4cil.wav: cuatro cilindros en ralentí a 1.108 rpm (37 por segundo; 090913-001): la 900
// Los efectos cortos (cono, caída, alambrado, falta, aprobado) se sintetizan en el navegador.

const UN_CIL = [{ archivo: 'moto-1cil-bajo', rpm: 1183 }, { archivo: 'moto-1cil-alto', rpm: 6171 }];
// Grabaciones de cada motor y cuánto se cierra el filtro (la motoneta suena más ahogada)
const MOTORES = {
  cambios: { capas: UN_CIL, corte: 1 },
  semi: { capas: UN_CIL, corte: 1 },
  auto: { capas: UN_CIL, corte: 0.6 },
  grande: { capas: [{ archivo: 'moto-4cil', rpm: 1108 }], corte: 1.3 },
};
const MEZCLA = [2000, 4200];   // rpm: debajo suena solo el lazo bajo, arriba solo el alto, en el medio los dos

let audio = null, filtro = null, volumen = null, salida = null, tipo = 'cambios', capas = [];
const lazos = {};

// Se llama con el primer toque o tecla (los navegadores no dejan sonar antes)
export function prenderSonido() {
  if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
  try {
    audio = new AudioContext();
    salida = audio.createDynamicsCompressor(); salida.connect(audio.destination);
    volumen = audio.createGain(); volumen.gain.value = 0;
    filtro = audio.createBiquadFilter(); filtro.type = 'lowpass'; filtro.Q.value = 0.7;
    filtro.connect(volumen); volumen.connect(salida);
    ponerMotor(tipo);
  } catch { audio = null; }
}

export function tipoSonido(t) { tipo = MOTORES[t] ? t : 'cambios'; if (audio) ponerMotor(tipo); }

function ponerMotor(t) {
  const pedidas = MOTORES[t].capas.map(c => lazos[c.archivo] ??=
    fetch(`assets/sonidos/${c.archivo}.wav`).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)));
  Promise.all(pedidas).then(bufs => {
    if (tipo !== t) return;   // se cambió de moto mientras bajaba
    for (const c of capas) { try { c.fuente.stop(); } catch { } c.fuente.disconnect(); }
    capas = MOTORES[t].capas.map((c, i) => {
      const fuente = audio.createBufferSource(), g = audio.createGain();
      fuente.buffer = bufs[i]; fuente.loop = true; g.gain.value = i === 0 ? 1 : 0;
      fuente.connect(g); g.connect(filtro); fuente.start();
      return { ...c, fuente, g };
    });
  }, () => { });
}

// En cada cuadro: rpm del motor, puño (0..1) y si tiene que sonar
export function sonarMotor(rpm, acel, suena) {
  if (!capas.length) return;
  const m = MOTORES[tipo], t = audio.currentTime;
  // cuánto del lazo alto (en escala logarítmica, como se oye) y mezcla de igual potencia
  const k = capas.length < 2 ? 0 : Math.max(0, Math.min(1, Math.log(rpm / MEZCLA[0]) / Math.log(MEZCLA[1] / MEZCLA[0])));
  capas.forEach((c, i) => {
    c.fuente.playbackRate.setTargetAtTime(Math.max(0.3, Math.min(8, rpm / c.rpm)), t, 0.03);
    if (capas.length > 1) c.g.gain.setTargetAtTime(i === 0 ? Math.cos(k * Math.PI / 2) : Math.sin(k * Math.PI / 2), t, 0.05);
  });
  // con el puño abierto el escape suena más fuerte y más brillante
  filtro.frequency.setTargetAtTime(Math.min(10000, (1800 + 4000 * acel) * m.corte * (1 + rpm / 4000)), t, 0.05);
  volumen.gain.setTargetAtTime(!suena || rpm < 100 ? 0 : 0.35 + 0.45 * acel, t, 0.05);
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
