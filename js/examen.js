// El examinador: mira la moto en cada paso y decide si hubo falta, si se aprobó o si sigue.
// Reglas (director, 15 dic): 3 intentos; la primera falta corta el intento.
// Faltas: tocar un cono o una pelotita, salirse del recorrido, apoyar el pie (salvo en las frenadas a 0,
// donde hay que apoyarlo), que se apague la moto y frenar mal. Con la motoneta automática no hay punto muerto
// que poner ni motor que se plante.
import * as R from './recorrido.js';
import { RUEDA_DEL } from './moto.js';

export const INTENTOS = 3;

// Silueta de la moto en el piso (m, en el sentido de la marcha y de costado)
const ATRAS = 0.86, ADELANTE = RUEDA_DEL;
const MEDIO_ANCHO_CONO = 0.22;      // a la altura de un cono: pedalines, piernas y motor
const MEDIO_ANCHO_PELOTA = 0.07;    // a ras del piso: solo las cubiertas
const RADIO_CONO = 0.15, RADIO_PELOTA = 0.1;
const LENTO = 0.5;                  // m/s (1,8 km/h): más despacio que esto, se apoya el pie
const PARADA = 0.05;                // m/s: quieta
const ZONA_PARADA_D = 4;            // m antes de la línea donde frenar del todo se juzga como la frenada del D

export class Examen {
  constructor() { this.intento = 1; this.faltas = []; this.estado = 'manejando'; this.reiniciar(); }

  // Empieza un intento: todo vuelve a la salida.
  reiniciar() {
    this.estado = 'manejando';
    this.lineaD = null;       // metros entre la rueda de adelante y la línea al parar en el D (para el aviso)
    this.maxD = 0;            // la más rápida que fue en el D (para ver si fue a fondo)
    this.zigzag = 0;          // conos del zigzag pasados
    this.vueltaU = false;     // pasó por la izquierda del cono del medio de la U
    this.paroEnD = false;     // hizo la frenada del D
    this.gracia = true;       // recién salido o recién parado: puede ir despacio sin que sea falta
    this.lento = 0;           // segundos seguidos yendo muy despacio
    this.salio = false;       // se alejó de la salida
    this.pelotitas = 0;       // puertas de pelotitas pasadas
    this.prev = null;
    this.paroFinal = false;   // frenó en la franja: faltan los ochos
    this.neutroPend = false;  // frenó a 0 y todavía no puso punto muerto (obligatorio, director 15 dic)
    this.giros = [0, 0];      // cuánto giró alrededor de cada cono del ocho (rad, con signo)
    this.ang = null;          // último ángulo alrededor del cono de la vuelta donde está
    this.tocados = [];        // conos que se cayeron en este intento (índices)
  }

  // Devuelve null si sigue, o { tipo: 'falta' | 'aprobado', texto, cono?, pelotita? }
  paso(dt, moto) {
    if (this.estado !== 'manejando') return null;
    const x = moto.x, z = moto.z, [px] = moto.puntaDelantera();
    const f = [Math.cos(moto.rumbo), Math.sin(moto.rumbo)];
    const prev = this.prev || { x, z }; this.prev = { x, z };
    if (!this.salio && Math.hypot(x - R.SALIDA.x, z - R.SALIDA.z) > 2) this.salio = true;

    // 1. Tocar un cono o una pelotita
    const toca = (cx, cz, medio, radio) => {
      const dx = cx - x, dz = cz - z;
      const a = dx * f[0] + dz * f[1], b = -dx * f[1] + dz * f[0];
      return a > -ATRAS - radio && a < ADELANTE + radio && Math.abs(b) < medio + radio;
    };
    for (let i = 0; i < R.CONOS.length; i++) {
      if (toca(R.CONOS[i][0], R.CONOS[i][1], MEDIO_ANCHO_CONO, RADIO_CONO))
        return this._falta('Tocaste un cono', { cono: i });
    }
    for (let i = 0; i < R.PELOTITAS.length; i++) {
      if (toca(R.PELOTITAS[i][0], R.PELOTITAS[i][1], MEDIO_ANCHO_PELOTA, RADIO_PELOTA))
        return this._falta('Tocaste una pelotita', { pelotita: i });
    }

    // 2. Salirse del recorrido
    const O = R.OCHO;
    if (this.paroFinal) {
      if (x < O.c1[0] - O.afuera - 1.5 || x > R.LARGO + 3 || z < O.c1[1] - O.afuera - 1.5 || z > R.ANCHO - 0.2)
        return this._falta('Te fuiste de los ochos');
    } else if (x < 0.2 || x > R.LARGO - 0.2 || z < 0.2 || z > R.ANCHO - 0.2) return this._falta('Te saliste del playón');
    if (x > 12 && !this.paroFinal) {
      if (!this.vueltaU && z > R.MITAD) return this._falta('Te pasaste al otro carril');
      if (this.vueltaU && z < R.MITAD) return this._falta('Te pasaste al otro carril');
    }
    // zigzag: cada cono se pasa del lado que toca (abajo, arriba, abajo)
    for (let i = 0; i < R.ZIGZAG.length; i++) {
      const cx = R.ZIGZAG[i];
      if (prev.x > cx && x <= cx && !this.vueltaU) {
        const lado = i % 2 === 0 ? 1 : -1;
        if (Math.sign(z - R.Z_ARRIBA) !== lado || this.zigzag !== i) return this._falta('No hiciste bien el zigzag');
        this.zigzag++;
      }
    }
    if (!this.vueltaU && x < R.U_CENTRO.x) {
      if (this.zigzag < R.ZIGZAG.length) return this._falta('No hiciste el zigzag');
      this.vueltaU = true;
    }
    // pasillo: entrar y salir entre las pelotitas, y pasar por arriba de la columna de conos
    const puerta = (gx, z1, z2) => prev.x < gx && x >= gx && this.vueltaU && !this.paroFinal;
    if (puerta(63) || puerta(75)) {
      if (z < 7.8 || z > 9.2) return this._falta('No pasaste por el pasillo de pelotitas');
      this.pelotitas++;
    }
    if (prev.x < R.F_COLUMNA_X && x >= R.F_COLUMNA_X && this.vueltaU && !this.paroFinal && z > 7.55)
      return this._falta('No rodeaste la columna de conos');

    // 4. Frenar mal: la rueda de adelante no puede pasar la línea del D ni la franja de llegada
    const enD = this.vueltaU && !this.paroEnD;
    if (enD && z >= R.MITAD) this.maxD = Math.max(this.maxD, moto.v);
    if (enD && px > R.FRENADA_X + 0.05) return this._falta('Te pasaste de la línea de frenada');
    const franja1 = R.LLEGADA.x - R.LLEGADA.franja / 2, franja2 = R.LLEGADA.x + R.LLEGADA.franja / 2;
    if (this.paroEnD && !this.paroFinal && px > franja2 + 0.05) return this._falta('Te pasaste de la franja de llegada');

    // Los dos ochos: se cuenta cuánto gira alrededor del cono de cada vuelta (arriba y abajo, al revés)
    if (this.paroFinal) {
      const v = x < (O.c1[0] + O.c2[0]) / 2 ? 0 : 1, [cx, cz] = v === 0 ? O.c1 : O.c2;
      const a = Math.atan2(z - cz, x - cx);
      const cerca = x < O.c2[0] + O.afuera + 1;   // ya está en el recuadro del ocho
      if (!cerca) { this.ang = null; }
      else if (this.ang && this.ang.v === v) {
        let d = a - this.ang.a; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.giros[v] += d;
      }
      if (cerca) this.ang = { v, a };
      const vueltas = this.giros.map(g => Math.abs(g) / (2 * Math.PI));
      if (Math.sign(this.giros[0]) === Math.sign(this.giros[1]) && vueltas[0] > 0.6 && vueltas[1] > 0.6)
        return this._falta('Los ochos se hacen girando al revés en cada vuelta');
      if (vueltas[0] >= O.vueltas - 0.05 && vueltas[1] >= O.vueltas - 0.05) {
        this.estado = 'aprobado';
        return { tipo: 'aprobado', texto: '¡Aprobado!' };
      }
    }

    // 3. Apoyar el pie (o pararse donde no va)
    if (moto.v > 1.0) this.gracia = false;
    if (!this.salio) return null;
    // En las frenadas a 0 hay que poner punto muerto antes de volver a salir
    if (this.neutroPend) {
      if (moto.enPuntoMuerto) this.neutroPend = false;
      else if (moto.v > 0.3) return this._falta('No pusiste punto muerto en la frenada');
    }
    if (moto.v < PARADA) {
      if (enD && px > R.FRENADA_X - ZONA_PARADA_D) {
        this.lineaD = Math.max(0, R.FRENADA_X - px);
        if (this.maxD < R.A_FONDO) return this._falta('No fuiste a fondo en el D', { maxD: this.maxD });
        if (px < R.FRENADA_X - R.FRENADA_TOLERANCIA) return this._falta('Frenaste antes de la línea');
        this.paroEnD = true; this.gracia = true; this.lento = 0; this.neutroPend = !moto.automatica;
        return { tipo: 'aviso', texto: moto.automatica ? 'Bien: frenada del D. Pie en el piso, después seguí'
          : 'Bien: frenada del D. Pie en el piso y punto muerto (▲▼)' };
      }
      if (this.paroEnD && !this.paroFinal && x > 80) {
        if (this.pelotitas < 2) return this._falta('No hiciste el pasillo de pelotitas');
        if (px < franja1) return this._falta('Frenaste antes de la franja');
        this.paroFinal = true; this.gracia = true; this.lento = 0; this.neutroPend = !moto.automatica;
        return { tipo: 'aviso', texto: moto.automatica ? 'Bien. Ahora, dos ochos sin apoyar el pie'
          : 'Bien. Punto muerto y después los dos ochos' };
      }
    }
    // Se apaga el motor: siempre es falta una vez que salió (en las frenadas, poné punto muerto o
    // mantené el embrague; director, 15 dic)
    if (moto.caida) return this._falta('Se te cayó la moto');
    if (!moto.motor) return this._falta('Se te apagó la moto');
    if (moto.v < LENTO && !this.gracia) {
      // llegando a una frenada se puede ir despacito un poco más (sin apoyar el pie)
      const llegando = (enD && px > R.FRENADA_X - ZONA_PARADA_D) || (this.paroEnD && !this.paroFinal && x > 80);
      this.lento += dt;
      if (this.lento > (llegando ? 1.5 : 0.4)) return this._falta('Apoyaste el pie (fuiste muy despacio)');
    } else this.lento = 0;
    return null;
  }

  _falta(texto, extra = {}) {
    this.estado = 'falta';
    this.faltas.push(texto);
    return { tipo: 'falta', texto, ...extra };
  }

  // Después de una falta: ¿queda otro intento?
  siguiente() {
    if (this.intento >= INTENTOS) { this.estado = 'desaprobado'; return false; }
    this.intento++; this.reiniciar(); return true;
  }
}
