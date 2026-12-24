// Recorrido del examen práctico de moto (plano del director, 15 dic 2026).
// Coordenadas en metros: x de 0 (izquierda del plano) a 90 (derecha), z de 0 (arriba) a 11 (abajo).
// Para mover un cono, cambiar acá: el resto del juego lo lee de este archivo.

export const LARGO = 90;
export const ANCHO = 11;
export const MITAD = ANCHO / 2;          // línea que separa los dos carriles
export const Z_ARRIBA = 3.5;             // por dónde se va en el carril de arriba (C)
export const Z_ABAJO = 8.5;              // por dónde se va en el carril de abajo (D)

// Salida: carril de arriba, con los 7 m libres a la derecha (la moto mira hacia la izquierda).
// a 12 m del primer cono del zigzag (director, 15 dic: "mucho más cerca, pero a una distancia prudente")
export const SALIDA = { x: 39.5 + 12, z: Z_ARRIBA, rumbo: Math.PI };  // rumbo: ángulo en el piso, 0 = hacia +x

// Zigzag del tramo C: tres conos en línea, separados 7 m; se pasan alternando 1,5 m de cada lado (3 m).
export const ZIGZAG = [39.5, 32.5, 25.5];
export const ZIGZAG_DESVIO = 1.5;

// Vuelta en U: se gira alrededor de este punto.
export const U_CENTRO = { x: 5, z: 6 };
export const U_RADIO = 2.5;

// Tramo D: a fondo y frenada de emergencia. La rueda de adelante queda al ras de la línea, sin pasarse.
export const FRENADA_X = 56;
export const A_FONDO = 30 / 3.6;          // m/s: en el D hay que llegar por lo menos a 30 km/h antes de frenar (Juan, 24 dic: no ir a fondo es falta)
export const FRENADA_TOLERANCIA = 0.10;  // metros antes de la línea que todavía valen (Juan, 24 dic: "justo en la línea"; antes 1 m)

// Tramo F: pasillo de pelotitas alrededor de una columna de conos.
export const F_COLUMNA_X = 69;
export const F_SUBE_Z = 6.9;             // por dónde se pasa por arriba de la columna

// Llegada: frenar entre dos conos a 1,30 m, con la rueda de adelante sobre la franja de 0,50 m.
export const LLEGADA = { x: 88.5, z1: 7.6, z2: 8.9, franja: 0.5 };

// El final: dos ochos sin apoyar el pie (director, 15 dic). Van arriba del plano (donde en su imagen
// está el texto, a la derecha del piloto cuando sale) y al fondo, arriba de la vuelta en U, a lo largo:
// dos vueltas que se tocan en el medio, cada una alrededor de un cono. c1 es la de la izquierda.
// r es el radio del camino; los conos de cada vuelta van en ronda (radio `cono`) y se pasa por afuera.
// afuera: hasta dónde llega el ocho desde cada centro (para el recuadro y los límites).
export const OCHO = { c1: [3.5, -5.5], c2: [15, -5.5], r: 3.6, cono: 2.3, conosPorVuelta: 6, afuera: 4.6, vueltas: 2 };

export const CONOS = [
  // vuelta en U: borde de arriba, borde izquierdo y borde de abajo
  ...[8, 11, 14, 17, 20].map(x => [x, 0.6]),
  [0.6, 1.5], [0.6, 3.5], [0.6, 7.5], [0.6, 9.5],
  ...[1.5, 4.5, 7.5, 10.5].map(x => [x, 10.4]),
  [U_CENTRO.x, U_CENTRO.z],
  // zigzag
  ...ZIGZAG.map(x => [x, Z_ARRIBA]),
  // frenada del tramo D: fila sobre el borde que termina en la línea
  ...[50, 52, 54, FRENADA_X].map(x => [x, 10.4]),
  // columna del tramo F
  ...[7.55, 8.35, 9.15, 9.95].map(z => [F_COLUMNA_X, z]),
  // llegada
  [LLEGADA.x, LLEGADA.z1], [LLEGADA.x, LLEGADA.z2],
  // los dos ochos: una ronda de conos en cada vuelta, que se rodea por afuera
  ...[OCHO.c1, OCHO.c2].flatMap(([cx, cz]) => Array.from({ length: OCHO.conosPorVuelta }, (_, i) => {
    const a = 2 * Math.PI * i / OCHO.conosPorVuelta; return [cx + OCHO.cono * Math.cos(a), cz + OCHO.cono * Math.sin(a)];
  })),
];

export const PELOTITAS = [
  [63, 7.8], [63, 9.2],          // entrada al pasillo
  [F_COLUMNA_X, 6.45],           // por arriba de la columna
  [75, 7.8], [75, 9.2],          // salida del pasillo
];

// La línea del recorrido (la flecha del plano), como lista de puntos [x, z].
export function linea() {
  const p = [];
  for (let x = SALIDA.x; x > 43; x -= 1) p.push([x, Z_ARRIBA]);
  for (let x = 43; x >= 22; x -= 0.25) {
    const k = Math.cos(Math.PI * (x - ZIGZAG[0]) / 7);
    p.push([x, Z_ARRIBA + ZIGZAG_DESVIO * k]);
  }
  for (let x = 21; x > U_CENTRO.x; x -= 1) p.push([x, Z_ARRIBA]);
  for (let a = 0; a <= 180; a += 6) {
    const r = a * Math.PI / 180;
    p.push([U_CENTRO.x - U_RADIO * Math.sin(r), U_CENTRO.z - U_RADIO * Math.cos(r)]);
  }
  for (let x = U_CENTRO.x + 1; x <= 62; x += 1) p.push([x, Z_ABAJO]);
  for (let x = 62; x <= 76; x += 0.25) {
    const t = (x - 62) / 14;  // sube por arriba de la columna y vuelve
    p.push([x, Z_ABAJO - (Z_ABAJO - F_SUBE_Z) * Math.sin(Math.PI * t) ** 2]);
  }
  const zl = (LLEGADA.z1 + LLEGADA.z2) / 2;
  for (let x = 77; x <= LLEGADA.x; x += 1) p.push([x, Z_ABAJO + (zl - Z_ABAJO) * (x - 77) / (LLEGADA.x - 77)]);
  // de la franja dobla a la izquierda, sube por al lado de la salida y vuelve por arriba del plano
  // hasta el fondo, donde entra al ocho por abajo de la vuelta de la derecha
  const sube = 91, rg = sube - (LLEGADA.x + 0.3), [c2x, c2z] = OCHO.c2, va = c2z + OCHO.r;
  for (let f = 0; f <= Math.PI / 2; f += 0.1) p.push([LLEGADA.x + 0.3 + rg * Math.sin(f), zl - rg + rg * Math.cos(f)]);
  for (let z = zl - rg - 0.5; z > va + 2; z -= 0.5) p.push([sube, z]);
  for (let f = 0; f <= Math.PI / 2; f += 0.1) p.push([sube - 2 + 2 * Math.cos(f), va + 2 - 2 * Math.sin(f)]);
  for (let x = sube - 3; x > c2x; x -= 1) p.push([x, va]);
  // dos vueltas por afuera de los conos, unidas por dos rectas que se cruzan en el medio (M);
  // b es el ángulo donde la recta toca cada vuelta
  const vuelta = ([cx, cz], a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) / 0.08); for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + OCHO.r * Math.cos(a), cz + OCHO.r * Math.sin(a)]); } };
  const recta = (q) => { const [x0, z0] = p[p.length - 1], n = Math.ceil(Math.hypot(q[0] - x0, q[1] - z0) / 0.3); for (let i = 1; i <= n; i++) p.push([x0 + (q[0] - x0) * i / n, z0 + (q[1] - z0) * i / n]); };
  const en = ([cx, cz], a) => [cx + OCHO.r * Math.cos(a), cz + OCHO.r * Math.sin(a)];
  const b = Math.acos(OCHO.r / ((OCHO.c2[0] - OCHO.c1[0]) / 2));
  vuelta(OCHO.c2, Math.PI / 2, Math.PI - b);
  for (let k = 0; k < OCHO.vueltas; k++) {
    recta(en(OCHO.c1, -b));
    vuelta(OCHO.c1, -b, b - 2 * Math.PI);
    recta(en(OCHO.c2, Math.PI + b));
    vuelta(OCHO.c2, Math.PI + b, 3 * Math.PI - b);
  }
  recta(en(OCHO.c1, -b));
  return p;
}

// Carteles por tramo: desde qué punto de la línea (índice aproximado por posición) se muestra cada uno.
// sug: marcha y velocidad recomendadas (fijas arriba); consejo: lo que no dice sug, en chico debajo del nombre del
// tramo, solo la primera vez que se pasa por ahí (director, 15 dic: "mucha contaminación visual"). Medidas medidas con js/moto.js (el zigzag sale hasta ~17 km/h; en el
// "a fondo", saliendo de la U a ~12 km/h y cambiando como maneja la mayoría (2ª a ~25, 3ª a ~40, unas 6.000 rpm)
// se llega a ~48; estirando la 2ª hasta ~8.000 rpm se llega a ~54, pero así no maneja una persona promedio).
// Despacio (U, pasillo, ochos) la 1ª con el embrague suelto tironea: a 6 km/h el motor ya está en el ralentí. Por eso
// la técnica de siempre: embrague en la zona de fricción, gas parejo y freno trasero (el delantero, en curva lenta, tira).
// cambios: a qué km/h se ilumina el botón ▲ para pasar a 2ª, 3ª...
// sugA, consejoA: lo mismo para la motoneta automática (sin marchas ni embrague; si falta consejoA, va consejo).
export const TRAMOS = [
  { nombre: 'Dos ochos sin apoyar el pie', sug: '1ª · 6 a 10 km/h', consejo: 'Embrague a medias y freno trasero suave', sugA: '6 a 10 km/h', consejoA: 'Gas parejo y freno trasero suave', dentro: (x, z) => z < -0.3 },
  { nombre: 'Recta', sug: '1ª · 10 a 15 km/h', consejo: '', sugA: '10 a 15 km/h', dentro: (x, z) => z < MITAD && x > 43 },
  { nombre: 'Zigzag', sug: '1ª · 10 a 15 km/h', consejo: '', sugA: '10 a 15 km/h', dentro: (x, z) => z < MITAD && x <= 43 && x > 22 },
  { nombre: 'Vuelta en U', sug: '1ª · 6 a 10 km/h', consejo: 'Embrague a medias y freno trasero suave', sugA: '6 a 10 km/h', consejoA: 'Gas parejo y freno trasero suave', dentro: (x, z) => x <= 12 },
  { nombre: 'A fondo y frená en la línea', sug: '2ª a 25 · 3ª a 40 km/h', cambios: [25, 40], consejo: 'Rueda de adelante justo en la línea', sugA: 'a fondo', consejoA: 'Rueda de adelante justo en la línea', dentro: (x, z) => z >= MITAD && x > 12 && x <= 58 },
  { nombre: 'Pasillo de pelotitas', sug: '1ª · 6 a 10 km/h', consejo: 'Embrague a medias y freno trasero suave', sugA: '6 a 10 km/h', consejoA: 'Gas parejo y freno trasero suave', dentro: (x, z) => z >= MITAD - 1 && x > 58 && x <= 78 },
  { nombre: 'Frená en la franja', sug: '1ª · despacio', consejo: 'Frená hasta 0 en la franja', sugA: 'despacio', dentro: (x, z) => x > 78 && z >= MITAD - 1 },
];
