// Moto de calle de 150 cc con motor, embrague y caja de 5 marchas (1-N-2-3-4-5).
// Todo con las leyes de Newton (F = m·a): tracción, frenos, aire y también las curvas (ver dirección).
// el motor gira con su propia inercia, el embrague patina hasta que agarra, y si se frena
// en marcha sin embrague el motor se planta, como en una moto real.
// Posición = punto del piso entre las dos ruedas. Rumbo 0 = hacia +x; crece girando de +x hacia +z.

export const DISTANCIA_EJES = 1.27;      // medido sobre el modelo
export const RUEDA_DEL = 0.668 + 0.245;  // del centro de la moto a la punta de la rueda de adelante
export const MARCHAS = ['1', 'N', '2', '3', '4', '5'];   // orden de la palanca de cambios (1-N-2-3-4-5)
export const RALENTI = 1400, CORTE = 10200, ROJO = 9500;  // rpm

const G = 9.81;
const MASA = 205;              // kg: moto 130 + piloto 75
const R = 0.29;                // radio de la rueda trasera (m)
const I_MOTOR = 0.008;         // kg·m² del cigüeñal y el volante de una 150 (antes 0.02: pesaba como 140 kg más en 1ª)
const PRIMARIA_FINAL = 3.0 * 2.9;
const RELACION = { '1': 2.8, '2': 1.85, '3': 1.38, '4': 1.1, '5': 0.92 };
const RENDIMIENTO = 0.9;
const EMBRAGUE_MAX = 40;       // Nm que aguanta el embrague suelto (más que el motor: no patina)
const FRENO_DEL = 6.5, FRENO_TRAS = 3.0, AGARRE = 8.8;  // m/s²
const RADIO_MIN = 2.0;         // m: lo más cerrado que dobla con el manubrio a fondo (~32° de dirección, como una 150 de calle)
// Doblar es física, no un tope inventado: en una curva de radio r a velocidad v, la moto se inclina lo
// que pide el equilibrio, tan θ = v² / (g·r). Por eso despacio casi no se inclina, sin forzarlo.
// El límite es la goma: la aceleración hacia el centro de la curva no puede pasar el agarre (AGARRE),
// que da ~42° de inclinación como mucho. Lo más cerrado que dobla a cada velocidad sale de ahí y del manubrio.
// Además, una 150 de calle no se tumba más de ~35°: más abajo raspan los pedalines (director, 15 dic: "se sigue inclinando un montón").
const INCL_MAX = 35 * Math.PI / 180;
const TAN_MAX = Math.min(AGARRE / G, Math.tan(INCL_MAX));
const radioMin = v => Math.max(RADIO_MIN, v * v / (G * TAN_MAX));
const CAIDA_V = 1.4;           // m/s (~5 km/h): por debajo, la inclinación que no sostiene el manubrio tira la moto
const CAIDA_MARGEN = 6 * Math.PI / 180;   // lo que se aguanta con el cuerpo de más
const TUMBARSE = 0.2;          // s: lo que tarda en inclinarse hacia la curva despacio (no se tumba de golpe)
const ROLIDO_MAX = 1.3;        // rad/s (~75°/s): lo más rápido que se tumba o se levanta una moto de calle
const ROCE_CURVA = 0.05;       // doblando, la goma frena: 5 % de la fuerza hacia el centro de la curva
const RPS = Math.PI / 30;      // rpm -> rad/s

// Motoneta automática (hasta 150 cc; director, 15 dic): sin embrague ni cambios. Transmisión variable (CVT): la
// relación se acomoda sola para que el motor gire alto acelerando y bajo andando tranquilo. Embrague centrífugo:
// suelto en ralentí, empieza a agarrar a ~2800 rpm y patina a poca velocidad (por eso no se planta).
// Moto semiautomática "tipo Wave" (110 cc; Mauri, 15 dic: "hay motos que tienen cambios todos para arriba"): cuatro
// marchas en fila N-1-2-3-4 (▲ sube, ▼ baja) y embrague centrífugo: no hay palanca de embrague; al pisar el pedal de
// cambios se desembraga solo un momento. Con el motor en ralentí no tira, así que no se planta.
// Moto grande (director, 15 dic: "que sea mucho más potente, como una de mucha cilindrada"): una naked de 900 cc de
// cuatro cilindros como la Kawasaki Z900 (ficha: 125 CV, 98,6 Nm a 7700 rpm, 212 kg, 6 marchas, primaria 1,627 ×
// final 44/15). Misma palanca 1-N-2-3-4-5-6 y embrague que la 150, pero con el triple de empuje: hay que dosificar.
const GRANDE = {
  marchas: ['1', 'N', '2', '3', '4', '5', '6'],
  relacion: { '1': 2.692, '2': 2.059, '3': 1.65, '4': 1.409, '5': 1.222, '6': 1.034 },
  primariaFinal: 1.627 * 2.933,
  masa: 287,                 // kg: moto 212 + piloto 75
  r: 0.31,                   // radio de la rueda trasera (180/55-17)
  iMotor: 0.03,              // cigüeñal de cuatro cilindros
  embMax: 160,               // Nm que aguanta el embrague suelto
  ralenti: 1100, rojo: 10500, corte: 11200,
  curva: [[0, 30], [1000, 45], [2000, 62], [4000, 78], [6000, 88], [7700, 98.6], [9500, 92], [10500, 85], [11500, 70]],
  freno: 3,                  // freno motor: x3 el de la 150
  aire: 0.5,                 // m²·Cd con el piloto
};
const SEMI = {
  marchas: ['N', '1', '2', '3', '4'],
  relacion: { '1': 2.615, '2': 1.555, '3': 1.136, '4': 0.916 },
  primariaFinal: 10.6,       // 4ª: ~90 km/h a 8000 rpm, como una Wave 110
  masa: 173,                 // kg: moto 98 + piloto 75
  par: 0.68,                 // un 110 tiene ~2/3 del par del 150
  agarra: 1900, pleno: 3200, // rpm: el centrífugo empieza a agarrar y agarra del todo
  embMax: 26,
  pedal: 0.2,                // s que queda desembragada al pisar el cambio
};
const AUTO = {
  masa: 185,                 // kg: motoneta 110 + piloto 75
  r: 0.25,                   // radio de la rueda (m)
  kMax: 22 / 0.25,           // rad/s del motor por m/s con la relación más corta (arranque)
  kMin: 9.2 / 0.25,          // con la más larga (máxima, ~95 km/h)
  agarra: 2800, pleno: 4400, // rpm: el centrífugo empieza a agarrar y agarra del todo
  embMax: 24,                // Nm que aguanta el centrífugo agarrado del todo
  rendimiento: 0.75,         // la correa de la CVT pierde más que la cadena
  giraA: [3000, 3500],       // rpm que busca la CVT: 3000 + 3500 × puño (a fondo, ~6500: par máximo)
};

// Par a fondo según las rpm (Nm), curva de un monocilíndrico de 150 cc.
const CURVA = [[0, 4], [1000, 6], [3000, 11], [6500, 13], [8500, 12], [10000, 9.5], [11000, 6]];
function parLleno(rpm, curva = CURVA) {
  for (let i = 1; i < curva.length; i++) {
    if (rpm <= curva[i][0]) {
      const [a, ta] = curva[i - 1], [b, tb] = curva[i];
      return ta + (tb - ta) * (rpm - a) / (b - a);
    }
  }
  return curva[curva.length - 1][1] * 0.5;
}
const rozamiento = rpm => 0.6 + 0.00025 * rpm;   // lo que frena el propio motor (Nm)

export class Moto {
  constructor(x, z, rumbo, tipo = 'cambios') {
    this.x = x; this.z = z; this.rumbo = rumbo;
    if (tipo === true) tipo = 'auto';
    this.tipo = tipo;               // 'cambios' (embrague y 5 marchas), 'semi' (tipo Wave) o 'auto' (motoneta)
    this.automatica = tipo === 'auto';   // motoneta: sin embrague ni cambios (ver AUTO)
    this.semi = tipo === 'semi';         // cambios sin embrague (ver SEMI)
    this.grande = tipo === 'grande';     // 900 cc (ver GRANDE)
    this.ralenti = this.grande ? GRANDE.ralenti : RALENTI;
    this.rojo = this.grande ? GRANDE.rojo : ROJO;
    this.corte = this.grande ? GRANDE.corte : CORTE;
    this.radio = this.grande ? GRANDE.r : R;
    this.iMotor = this.grande ? GRANDE.iMotor : I_MOTOR;
    this.pisando = 0;               // semi: segundos que sigue desembragada por el pedal
    this.kAuto = AUTO.kMax;         // relación actual de la CVT
    this.v = 0;           // m/s, nunca negativa (no hay marcha atrás)
    this.giro = 0;        // -1 a 1, suavizado
    this.incl = 0;        // inclinación que se ve (rad, + = hacia la derecha)
    this.ruedas = 0;      // ángulo de giro de las ruedas
    this.marcha = this.marchas.indexOf('N');   // índice en la lista de marchas: arranca en punto muerto
    this.motor = true;    // encendido
    this.we = this.ralenti * RPS;  // velocidad del cigüeñal (rad/s)
    this.emb = 1;         // embrague: 0 apretado, 1 suelto
    this.acel = 0;        // puño del acelerador 0..1
    this.frenoD = 0; this.frenoT = 0;   // 0..1
    this.trabado = false; // embrague agarrado del todo (motor y rueda juntos)
    this.arrancando = 0;  // segundos de burro de arranque que faltan
    this.aviso = '';      // por qué no hizo lo que se pidió (lo muestra la interfaz)
    this.plantada = 0;    // cuántas veces se apagó el motor
    this.caida = false;   // se cayó: casi parada y todavía inclinada
    this.rolido = 0;      // rad/s: qué tan rápido se está tumbando
    this.curva = 0;       // 1/m: la curva que hace en este paso
    this.pedidoCambio = 0; this.esperaCambio = 0; this.esperaArranque = 0;
    this.deTeclado = true;   // el último embrague vino del teclado (o de la prueba automática)
  }

  get rpm() { return this.we / RPS; }
  get marchas() { return this.semi ? SEMI.marchas : this.grande ? GRANDE.marchas : MARCHAS; }
  get sinEmbrague() { return this.automatica || this.semi; }
  get nombreMarcha() { return this.automatica ? 'A' : this.marchas[this.marcha]; }
  get enPuntoMuerto() { return !this.automatica && this.marchas[this.marcha] === 'N'; }
  relacion() {
    if (this.enPuntoMuerto) return 0;
    const m = this.marchas[this.marcha];
    return this.semi ? SEMI.relacion[m] * SEMI.primariaFinal : this.grande ? GRANDE.relacion[m] * GRANDE.primariaFinal : RELACION[m] * PRIMARIA_FINAL;
  }

  // Pedal de cambios: +1 sube, -1 baja. Sin embrague no entra (así se aprende el hábito), pero
  // el pedido espera un cuarto de segundo: se puede apretar el embrague y el pedal casi a la vez.
  // Como en una moto real, de 1ª se sube directo a 2ª y de 2ª se baja directo a 1ª; el punto
  // muerto ("medio cambio") se encuentra subiendo desde 1ª con la moto parada, o bajando de 2ª parado.
  cambiar(d) {
    if (this.automatica) return;
    if (this.semi) {   // el pedal desembraga solo: el cambio entra siempre, en fila
      this.marcha = Math.max(0, Math.min(SEMI.marchas.length - 1, this.marcha + d));
      this.pisando = SEMI.pedal; this.trabado = false;
      return;
    }
    this.pedidoCambio = d; this.esperaCambio = 0.25;
  }
  arrancar() { this.esperaArranque = 0.3; }

  _cambiar(d) {
    const M = this.marchas, m = M[this.marcha], parada = this.v < 0.3;
    let n;
    if (m === '1' && d > 0) n = parada ? 'N' : '2';
    else if (m === '2' && d < 0) n = parada ? 'N' : '1';
    else if (m === 'N') n = d > 0 ? '2' : '1';
    else n = M[Math.max(0, Math.min(M.length - 1, this.marcha + d))];
    if (m === '1' && d < 0) return;   // 1ª es la de más abajo
    this.marcha = M.indexOf(n); this.trabado = false;
  }

  _pedidos(dt) {
    if (this.esperaCambio > 0) {
      if (this.emb <= 0.5) { this._cambiar(this.pedidoCambio); this.esperaCambio = 0; }
      else if ((this.esperaCambio -= dt) <= 0) this.aviso = 'Apretá el embrague (L) para cambiar';
    }
    if (this.esperaArranque > 0) {
      if (this.motor) this.esperaArranque = 0;
      else if (this.enPuntoMuerto || this.emb <= 0.3) { this.arrancando = 0.6; this.esperaArranque = 0; }
      else if ((this.esperaArranque -= dt) <= 0) this.aviso = 'Para arrancar: punto muerto o embrague apretado (L)';
    }
  }

  paso(dt, ent) {
    if (this.caida) { this.v = 0; this.acel = 0; return; }   // en el piso: no anda más (la interfaz la muestra caída)
    // ent: { acel 0..1, frenoD, frenoT, izq, der, eje (-1..1 o null),
    //        palanca (0 apretada .. 1 suelta, mientras el dedo está en L; null si no),
    //        embrague (tecla apretada: al soltarla la palanca vuelve despacio) }
    // --- mandos: el puño, el embrague y los frenos no saltan de golpe
    const hacia = (v, obj, sube, baja) => v < obj ? Math.min(obj, v + sube * dt) : Math.max(obj, v - baja * dt);
    this.acel = hacia(this.acel, ent.acel || 0, 3, 8);
    // Embrague: con el dedo en L, la palanca va adonde la lleva el dedo (se suelta de a poco deslizando).
    // Si se levanta el dedo de golpe, la palanca salta (se "larga" el embrague: en 1ª sin gas, se planta).
    // Con el teclado no se puede dosificar: al soltar la tecla vuelve sola en ~1,2 s.
    if (ent.palanca != null) { this.emb = hacia(this.emb, ent.palanca, 6, 12); this.deTeclado = false; }
    else if (ent.embrague) { this.emb = hacia(this.emb, 0, 0, 9); this.deTeclado = true; }
    else this.emb = hacia(this.emb, 1, this.deTeclado ? 0.8 : 7, 9);
    this.frenoD = hacia(this.frenoD, ent.frenoD ? 1 : 0, 5, 8);
    this.frenoT = hacia(this.frenoT, ent.frenoT ? 1 : 0, 5, 8);
    this._pedidos(dt);

    // --- burro de arranque
    if (this.arrancando > 0) {
      this.arrancando -= dt;
      this.we = Math.max(this.we, 300 * RPS);
      if (this.arrancando <= 0) { this.motor = true; this.we = this.ralenti * RPS; }
    }

    // --- par del motor
    const rpm = this.rpm;
    let puño = 1 - (1 - this.acel) ** 2.5;   // el puño abre mucho al principio (como la mariposa de verdad)
    if (this.motor) puño = Math.max(puño, Math.min(0.25, Math.max(0, (this.grande ? 0.03 : 0.08) + (this.ralenti - rpm) * 0.0005)));  // ralentí
    let te = this.motor && rpm < this.corte ? puño * (this.grande ? parLleno(rpm, GRANDE.curva) : parLleno(rpm) * (this.semi ? SEMI.par : 1)) : 0;
    // La curva de par ya es lo que entrega neto (medido en el banco): el rozamiento interno solo se siente
    // como freno motor cuando se cierra el gas. Antes se restaba siempre y la moto andaba ~20 % menos.
    te -= (1 - puño) * rozamiento(rpm) * (this.grande ? GRANDE.freno : 1) * (this.we > 0 ? 1 : 0);

    // --- lo que frena a la moto (N): rodadura, aire y frenos
    // La goma tiene un solo agarre: lo que se usa para doblar no está para frenar (círculo de fricción).
    const aLat = this.v * this.v * Math.abs(this.curva || 0);
    const frenos = Math.min(Math.sqrt(Math.max(0, AGARRE * AGARRE - aLat * aLat)), FRENO_DEL * this.frenoD + FRENO_TRAS * this.frenoT);
    const masa = this.automatica ? AUTO.masa : this.semi ? SEMI.masa : this.grande ? GRANDE.masa : MASA;
    // doblando se pierde velocidad: la goma deformada de costado frena (ROCE_CURVA)
    const resiste = this.v > 0.01 ? masa * (0.015 * G + frenos + ROCE_CURVA * aLat) + 0.5 * 1.2 * (this.grande ? GRANDE.aire : 0.43) * this.v * this.v : 0;

    // --- embrague: trabado (motor y rueda giran juntos) o patinando
    let k, cap;
    if (this.automatica) {
      // CVT: busca la relación con la que el motor gira a lo que pide el puño (a fondo, cerca del par máximo)
      const quiere = (AUTO.giraA[0] + AUTO.giraA[1] * puño) * RPS / Math.max(this.v, 0.1);
      this.kAuto += (Math.max(AUTO.kMin, Math.min(AUTO.kMax, quiere)) - this.kAuto) * Math.min(1, 3 * dt);
      k = this.kAuto;
      // centrífugo: cuanto más gira el motor, más agarra (no depende del piloto)
      cap = AUTO.embMax * Math.max(0, Math.min(1, (rpm - AUTO.agarra) / (AUTO.pleno - AUTO.agarra))) ** 1.5;
    } else if (this.semi) {
      k = this.relacion() / this.radio;
      this.pisando = Math.max(0, this.pisando - dt);
      cap = this.pisando > 0 ? 0 : SEMI.embMax * Math.max(0, Math.min(1, (rpm - SEMI.agarra) / (SEMI.pleno - SEMI.agarra))) ** 1.5;
    } else {
      k = this.relacion() / this.radio;   // rad/s del cigüeñal por m/s
      cap = (this.grande ? GRANDE.embMax : EMBRAGUE_MAX) * Math.max(0, Math.min(1, (this.emb - 0.2) / 0.8)) ** 2.5;   // zona de fricción larga: se puede dosificar
    }
    let tc = 0;                               // par que pasa por el embrague (Nm, lado motor)
    if (k > 0 && this.trabado) {
      const masaEf = masa + this.iMotor * k * k;
      const a = (te * k * (this.automatica ? AUTO.rendimiento : RENDIMIENTO) - resiste) / masaEf;
      tc = te - this.iMotor * a * k;
      if (Math.abs(tc) > cap) this.trabado = false;
      else {
        this.v = Math.max(0, this.v + a * dt);
        this.we = this.v * k;
      }
    }
    if (!(k > 0 && this.trabado)) {
      // recién destrabado van juntos (dif 0): patina hacia donde empuja el motor (antes daba 0 y se volvía a trabar
      // en el mismo paso, así que con el embrague a medio soltar la moto no podía andar patinando)
      const dif = this.we - this.v * k, lado = dif !== 0 ? Math.sign(dif) : Math.sign(te) || -1;
      tc = k > 0 ? lado * cap : 0;
      this.we = Math.max(0, this.we + (te - tc) / this.iMotor * dt);
      const a = (tc * k * (this.automatica ? AUTO.rendimiento : RENDIMIENTO) - resiste) / masa;
      this.v = Math.max(0, this.v + a * dt);
      // si en este paso se igualaron, agarra
      if (k > 0 && cap > 0 && Math.sign(this.we - this.v * k) !== lado) {
        this.trabado = true; this.we = this.v * k;
      }
    }
    if (!this.sinEmbrague && this.motor && this.rpm < 700 && this.arrancando <= 0) {
      this.motor = false; this.plantada++; this.aviso = 'Se plantó el motor: START para arrancar';
    }
    if (!this.motor && this.arrancando <= 0 && k === 0) this.we = Math.max(0, this.we - 200 * dt);

    // --- dirección
    const quiere = ent.eje != null ? ent.eje : (ent.der ? 1 : 0) - (ent.izq ? 1 : 0);
    // Con los botones (todo o nada) el manubrio se va girando de a poco, como lo haría una persona: un toque corto
    // pide una curva suave y mantenerlo llega al máximo en ~0,4 s. Soltar o cambiar de lado endereza rápido.
    const suelta = quiere === 0 || Math.sign(quiere) !== Math.sign(this.giro);
    const rapido = ent.eje != null || suelta ? 4 + 2 * Math.min(this.v / 5, 1) : 2.5;
    this.giro += Math.max(-1, Math.min(1, (quiere - this.giro))) * Math.min(1, rapido * dt);
    // Lo que pide el piloto: una curva entre recta y la más cerrada posible a esta velocidad.
    const curvaPide = this.giro / radioMin(this.v);
    // La moto se inclina hacia lo que pide el equilibrio de esa curva, con un poco de demora.
    const inclQuiere = Math.atan(this.v * this.v * curvaPide / G);
    // Enderezarla cuesta más cuanto más despacio va (lo que la levanta es doblar hacia adentro, y eso necesita
    // velocidad): frenando fuerte en plena curva, la inclinación no baja a tiempo.
    // Cómo se tumba (director, 15 dic: "sigo viendo media rara la física de cuando doblás"): una moto no gira y
    // después se inclina; primero se cae hacia la curva y la inclinación es la que la hace doblar. Cuanto más rápido,
    // más le cuesta tumbarse (efecto giroscópico de las ruedas): ~0,2 s despacio, ~0,3 s a 40 km/h, y nunca más
    // rápido que ROLIDO_MAX. Enderezarla despacio cuesta más (lo que la levanta es doblar hacia adentro).
    const endereza = Math.abs(inclQuiere) < Math.abs(this.incl);
    const tau = endereza ? TUMBARSE / Math.max(0.15, Math.min(1, this.v / 3)) : TUMBARSE + 0.01 * this.v;
    const antes = this.incl;
    let rolido = (inclQuiere - this.incl) * Math.min(1, dt / tau) / dt;
    rolido = Math.max(-ROLIDO_MAX, Math.min(ROLIDO_MAX, rolido));
    this.incl = Math.max(-INCL_MAX, Math.min(INCL_MAX, this.incl + rolido * dt));
    this.rolido = (this.incl - antes) / dt;
    // Caída (director, 15 dic: "si te inclinás tanto y a tan poca velocidad, si no ponés el pie, te caés"):
    // andando, lo que sostiene la moto inclinada es la curva; casi parada (menos de ~5 km/h) ni el manubrio a fondo
    // alcanza. Si la moto sigue inclinada más de lo que aguanta (por ejemplo, frenar fuerte doblando), se va al piso.
    const aguanta = Math.atan(this.v * this.v / (G * RADIO_MIN)) + CAIDA_MARGEN;
    if (this.v < CAIDA_V && Math.abs(this.incl) > aguanta) {
      this.caida = true; this.aviso = 'Se te cayó la moto';
    }
    // Andando, la curva la hace la inclinación (tan θ · g / v²); solo casi parada (menos de ~3 km/h) la hace el
    // manubrio. Antes el cambio iba de 5 a 15 km/h, justo la velocidad del zigzag, la U y los ochos: ahí se mezclaban
    // las dos formas de doblar y la respuesta cambiaba en plena maniobra.
    // (Se probó sumar el contramanillar, que la moto se abra apenas hacia afuera al empezar a tumbarse: con los
    // botones del celular la hacía bambolear en la recta y no se nota a simple vista. Se dejó afuera.)
    const kInc = Math.max(0, Math.min(1, (this.v - 0.8) / 0.8));
    const curvaIncl = this.v > 0.5 ? G * Math.tan(this.incl) / (this.v * this.v) : 0;
    let curva = curvaPide * (1 - kInc) + curvaIncl * kInc;
    curva = Math.max(-1 / RADIO_MIN, Math.min(1 / RADIO_MIN, curva));
    this.curva = curva;
    this.rumbo += this.v * curva * dt;
    this.x += Math.cos(this.rumbo) * this.v * dt;
    this.z += Math.sin(this.rumbo) * this.v * dt;
    this.ruedas += this.v * dt / (this.automatica ? 0.227 : 0.25);   // la motoneta tiene ruedas de 10 pulgadas
  }

  // Punto del piso bajo la punta de la rueda de adelante.
  puntaDelantera() {
    return [this.x + Math.cos(this.rumbo) * RUEDA_DEL, this.z + Math.sin(this.rumbo) * RUEDA_DEL];
  }
}
