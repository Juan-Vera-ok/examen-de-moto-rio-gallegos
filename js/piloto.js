// El piloto: "Biker" de Idris.Abass (Sketchfab, avatar de Ready Player Me; créditos en creditos.html).
// Viene parado con los brazos en cruz; cada cuadro se lo sienta en la moto moviendo los huesos:
// los brazos van al manubrio y las piernas a los pedalines o al piso con "dos huesos" (como una articulación
// de verdad: con el largo del muslo y la pierna queda definido dónde va la rodilla).
// Coordenadas del modelo de la moto (inclNodo): frente +Z, arriba +Y, +X es la izquierda del piloto.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ASIENTO = new THREE.Vector3(0, 0.85, -0.2);     // dónde queda la cadera: sobre la parte más baja del asiento (y 0,755 entre z -0,25 y -0,15), no sobre el tanque
const PUÑO = [0.225, 0.74, 0.34];                     // muñeca, detrás y arriba del puño izquierdo (x se espeja a la derecha)
const AGARRE = [0.225, 0.725, 0.43];                  // nudillos: arriba y adelante del puño (medido sobre la moto: eje en y 0,70, z 0,40)
const PEDALIN = [0.17, 0.36, -0.1];                    // tobillo en el pedalín
const PISO = [0.36, 0.09, -0.02];                       // tobillo con el pie apoyado al costado
const PULGAR = 0.4;                                     // rad: el pulgar cierra sobre el puño
const INCLINA = 1.12;                                   // rad: el torso va para adelante (moto deportiva, manubrio bajo)
// Medidas por vehículo (en el espacio de cada modelo). 'cambios' son las de arriba; 'auto' se miden sobre la motoneta.
const GEOM = {
  grande: { asiento: ASIENTO, puño: PUÑO, agarre: AGARRE, pedalin: PEDALIN, piso: PISO, inclina: INCLINA, rodilla: [0.25, 0.6, 0.6] },
  cambios: { asiento: ASIENTO, puño: PUÑO, agarre: AGARRE, pedalin: PEDALIN, piso: PISO, inclina: INCLINA, rodilla: [0.25, 0.6, 0.6] },
  // tipo Wave (medida sobre la Super Cub ya agrandada): asiento a 0,78 entre z -0,55 y -0,05, puños en x 0,26-0,40,
  // y 0,89-0,98, z 0,22-0,31, posapiés a 0,26 en x 0,2, z -0,1. Sentado casi derecho, como en una Wave.
  semi: { asiento: new THREE.Vector3(0, 0.88, -0.3), puño: [0.31, 0.97, 0.19], agarre: [0.31, 0.95, 0.28],
    pedalin: [0.19, 0.34, -0.08], piso: [0.36, 0.09, -0.02], inclina: 0.45, rodilla: [0.25, 0.8, 0.6] },
  // motoneta (medida sobre la Vino ya agrandada): asiento a 0,79 entre z -0,35 y -0,05, piso para los pies a 0,33
  // entre z 0 y 0,27, puños en x 0,21-0,345, y 1,03, z 0,24. Se va sentado derecho, con los pies en el piso de la motoneta.
  auto: { asiento: new THREE.Vector3(0, 0.89, -0.25), puño: [0.27, 1.07, 0.17], agarre: [0.27, 1.05, 0.26],
    pedalin: [0.13, 0.42, 0.1], piso: [0.36, 0.09, -0.02], inclina: 0.35, rodilla: [0.2, 0.95, 0.8] },
};

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const _a = v(), _b = v(), _c = v(), _t = v(), _k = v(), _p = v(), _q1 = q(), _q2 = q(), _q3 = q();

export class Piloto {
  constructor(padre) {
    this.padre = padre;          // inclNodo: se inclina con la moto
    this.raiz = new THREE.Group();
    padre.add(this.raiz);
    this.listo = false;
  }

  cargar(json) {
    const bin = Uint8Array.from(atob(json.glb), c => c.charCodeAt(0));
    return new Promise((ok, mal) => new GLTFLoader().parse(bin.buffer, '', g => { this._armar(g.scene); ok(); }, mal));
  }

  _armar(escena) {
    this.modelo = escena;
    this.raiz.add(escena);
    escena.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
      if (o.isSkinnedMesh) this.esqueleto = o.skeleton;
    });
    const h = n => this.esqueleto.bones.find(b => b.name.replace(/_\d+$/, '') === n);
    this.h = {
      cadera: h('Hips'), hombro: [h('LeftShoulder'), h('RightShoulder')], espalda: h('Spine'), medio: h('Spine1'), pecho: h('Spine2'), cuello: h('Neck'), cabeza: h('Head'),
      brazo: [h('LeftArm'), h('RightArm')], antebrazo: [h('LeftForeArm'), h('RightForeArm')], mano: [h('LeftHand'), h('RightHand')],
      muslo: [h('LeftUpLeg'), h('RightUpLeg')], pierna: [h('LeftLeg'), h('RightLeg')], pie: [h('LeftFoot'), h('RightFoot')],
      dedos: ['Left', 'Right'].map(l => ['Index', 'Middle', 'Ring', 'Pinky'].flatMap(d => [1, 2, 3].map(i => h(l + 'Hand' + d + i)))),
      pulgar: ['Left', 'Right'].map(l => [1, 2, 3].map(i => h(l + 'HandThumb' + i))),
    };
    // postura de partida (parado) y cómo está cada pie y mano respecto de la raíz en esa postura
    this.reposo = this.esqueleto.bones.map(b => b.quaternion.clone());
    this.raiz.updateMatrixWorld(true);
    const raizQ = this.raiz.getWorldQuaternion(q()).invert();
    this.pieRel = this.h.pie.map(b => raizQ.clone().multiply(b.getWorldQuaternion(q())));
    this.manoRel = this.h.mano.map(b => raizQ.clone().multiply(b.getWorldQuaternion(q())));
    // la cadera de pie, para correr el modelo hasta el asiento
    this.caderaReposo = this.h.cadera.getWorldPosition(v());
    this.raiz.worldToLocal(this.caderaReposo);
    this.listo = true;
  }

  // Gira un hueso (en el mundo) para que el punto `de` quede apuntando hacia `a`.
  _apuntar(hueso, de, a) {
    hueso.getWorldPosition(_p);
    _q1.setFromUnitVectors(_a.subVectors(de, _p).normalize(), _b.subVectors(a, _p).normalize());
    this._girarMundo(hueso, _q1);
  }
  _girarMundo(hueso, delta) {
    hueso.getWorldQuaternion(_q2);
    _q2.premultiply(delta);
    hueso.parent.getWorldQuaternion(_q3).invert();
    hueso.quaternion.copy(_q3.multiply(_q2));
    hueso.updateMatrixWorld(true);
  }
  _ponerMundo(hueso, mundoQ) {
    hueso.parent.getWorldQuaternion(_q3).invert();
    hueso.quaternion.copy(_q3.multiply(mundoQ));
    hueso.updateMatrixWorld(true);
  }
  // Dos huesos (muslo-pierna o brazo-antebrazo): el extremo va a `objetivo`, el codo/rodilla hacia `polo`.
  _dosHuesos(h1, h2, h3, objetivo, polo) {
    const pa = h1.getWorldPosition(v()), pb = h2.getWorldPosition(v()), pc = h3.getWorldPosition(v());
    const la = pa.distanceTo(pb), lb = pb.distanceTo(pc);
    const dir = _t.subVectors(objetivo, pa); const d = Math.min(Math.max(dir.length(), 1e-3), la + lb - 1e-4); dir.normalize();
    const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d)));
    const lado = _c.subVectors(polo, pa); lado.addScaledVector(dir, -lado.dot(dir)).normalize();
    _k.copy(pa).addScaledVector(dir, la * cosA).addScaledVector(lado, la * Math.sqrt(1 - cosA * cosA));
    this._apuntar(h1, pb, _k);
    this._apuntar(h2, h3.getWorldPosition(v()), objetivo);
  }

  // pies: [izquierdo, derecho] de 0 (en el pedalín) a 1 (en el piso). sinCabeza: en primera persona.
  // contra: cuánto (rad) endereza el torso respecto de la moto inclinada (contrapeso en las maniobras lentas).
  vehiculo(tipo) { this.g = GEOM[tipo] || GEOM.cambios; }

  posar(pies, sinCabeza, contra = 0) {
    if (!this.listo) return;
    const g = this.g || GEOM.cambios;
    this.esqueleto.bones.forEach((b, i) => { b.quaternion.copy(this.reposo[i]); b.scale.set(1, 1, 1); });
    this.raiz.position.copy(g.asiento).sub(this.caderaReposo);
    this.raiz.updateMatrixWorld(true);
    const L = o => this.padre.localToWorld(new THREE.Vector3(...o));
    const raizQ = this.raiz.getWorldQuaternion(q());
    const ejeX = v().set(1, 0, 0).applyQuaternion(raizQ);

    // torso adelante, cabeza mirando al frente
    const inc = g.inclina;   // (enderezarse parado lo dejaba sin llegar al puño)
    // la pelvis también se inclina (así se va en una deportiva); el resto lo reparte la columna
    this._girarMundo(this.h.cadera, q().setFromAxisAngle(ejeX, inc * 0.3));
    this._girarMundo(this.h.espalda, q().setFromAxisAngle(ejeX, inc * 0.3));
    this._girarMundo(this.h.medio, q().setFromAxisAngle(ejeX, inc * 0.2));
    this._girarMundo(this.h.pecho, q().setFromAxisAngle(ejeX, inc * 0.2));
    if (contra) {   // gira la columna sobre el eje de la moto, al revés de la inclinación; los brazos se acomodan después
      const ejeZ = v().set(0, 0, 1).applyQuaternion(raizQ);
      this._girarMundo(this.h.espalda, q().setFromAxisAngle(ejeZ, -contra * 0.6));
      this._girarMundo(this.h.pecho, q().setFromAxisAngle(ejeZ, -contra * 0.4));
    }
    this._girarMundo(this.h.cuello, q().setFromAxisAngle(ejeX, -inc * 0.5));
    this._girarMundo(this.h.cabeza, q().setFromAxisAngle(ejeX, -inc * 0.35));

    for (const i of [0, 1]) {
      const s = i === 0 ? 1 : -1, esp = ([x, y, z]) => [x * s, y, z];
      // hombros un poco adelante (como cuando se estira para agarrar el manubrio) y brazos al manubrio, codo abajo y afuera
      this._girarMundo(this.h.hombro[i], q().setFromAxisAngle(v().set(0, 1, 0).applyQuaternion(raizQ), -s * 0.5));
      this._girarMundo(this.h.hombro[i], q().setFromAxisAngle(v().set(0, 0, 1).applyQuaternion(raizQ), -s * 0.3));
      this._dosHuesos(this.h.brazo[i], this.h.antebrazo[i], this.h.mano[i], L(esp(g.puño)), L(esp([0.5, 0.6, -0.1])));
      // mano: los dedos para adelante y la palma abajo, agarrando el puño
      const giro = q().setFromAxisAngle(v().set(0, 1, 0), -s * Math.PI / 2);
      this._ponerMundo(this.h.mano[i], raizQ.clone().multiply(giro).multiply(this.manoRel[i]));
      // la mano apunta al puño (los nudillos sobre el puño) y los dedos lo envuelven
      const nudillo = this.h.dedos[i][3];   // Middle1
      if (nudillo) this._apuntar(this.h.mano[i], nudillo.getWorldPosition(v()), L(esp(g.agarre)));
      for (const d of this.h.dedos[i]) if (d) { d.rotateX(1.25); }
      for (const d of this.h.pulgar[i]) if (d) { d.rotateZ(PULGAR * s); }
      // piernas: del pedalín al piso según cuánto se apoya el pie; rodilla adelante y afuera
      const k = pies[i];
      const tob = g.pedalin.map((p, j) => p + (g.piso[j] - p) * k);
      this._dosHuesos(this.h.muslo[i], this.h.pierna[i], this.h.pie[i], L(esp(tob)), L(esp([g.rodilla[0] + 0.2 * k, g.rodilla[1], g.rodilla[2]])));
      this._ponerMundo(this.h.pie[i], raizQ.clone().multiply(this.pieRel[i]));
    }
    this._ojo = this.h.cabeza.localToWorld(v().set(0, 0.08, 0.12));
    if (sinCabeza) this.h.cabeza.scale.setScalar(0.001);   // en primera persona no se ve la propia cabeza
  }

  // Dónde están los ojos (para la cámara en primera persona).
  ojos() { return this.listo ? this._ojo : null; }
}
