"""Achica un .gltf sin texturas antes de empaquetarlo con armar_glb.py: saca las coordenadas de textura (no hay
texturas que las usen), pasa los índices a 16 bits donde entran y las normales a 8 bits (KHR_mesh_quantization,
que three.js entiende). Escribe un .gltf + .bin nuevos en otra carpeta.
Uso: python3 -I herramientas/achicar_glb.py carpeta/scene.gltf carpeta_nueva
"""
import json, sys, os
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
d = os.path.dirname(src)
g = json.load(open(src))
assert not g.get('images'), 'tiene texturas: no se pueden sacar las coordenadas de textura'
binario = open(os.path.join(d, g['buffers'][0]['uri']), 'rb').read()
TIPOS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
CANT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def leer(i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
    n, k = a['count'], CANT[a['type']]
    t = TIPOS[a['componentType']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    paso = bv.get('byteStride', 0)
    if paso and paso != k * np.dtype(t).itemsize:
        crudo = np.frombuffer(binario, np.uint8, count=paso * (n - 1) + k * np.dtype(t).itemsize, offset=off)
        return np.stack([np.frombuffer(crudo[j * paso:j * paso + k * np.dtype(t).itemsize].tobytes(), t) for j in range(n)])
    return np.frombuffer(binario, t, count=n * k, offset=off).reshape(n, k) if k > 1 else np.frombuffer(binario, t, count=n, offset=off)

nuevo = bytearray(); vistas = []; accesos = []
def agregar(arr, tipo_gl, tipo, objetivo, extra=None):
    while len(nuevo) % 4: nuevo.append(0)
    b = np.ascontiguousarray(arr).tobytes()
    vistas.append({'buffer': 0, 'byteOffset': len(nuevo), 'byteLength': len(b), 'target': objetivo})
    nuevo.extend(b)
    a = {'bufferView': len(vistas) - 1, 'componentType': tipo_gl, 'count': len(arr), 'type': tipo}
    if extra: a.update(extra)
    accesos.append(a)
    return len(accesos) - 1

for m in g['meshes']:
    for p in m['primitives']:
        at = p['attributes']
        pos = leer(at['POSITION']).astype(np.float32)
        nuevos = {'POSITION': agregar(pos, 5126, 'VEC3', 34962, {'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()})}
        if 'NORMAL' in at:
            nor = leer(at['NORMAL']).astype(np.float32)
            nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
            q = np.round(nor * 127).astype(np.int8)
            q = np.concatenate([q, np.zeros((len(q), 1), np.int8)], 1)   # VEC3 de 8 bits va alineado a 4
            nuevos['NORMAL'] = agregar(q, 5120, 'VEC3', 34962, {'normalized': True})
            vistas[-1]['byteStride'] = 4
        p['attributes'] = nuevos
        if 'indices' in p:
            idx = leer(p['indices'])
            if idx.max() < 65535:
                p['indices'] = agregar(idx.astype(np.uint16), 5123, 'SCALAR', 34963)
            else:
                p['indices'] = agregar(idx.astype(np.uint32), 5125, 'SCALAR', 34963)

g['bufferViews'], g['accessors'] = vistas, accesos
g['extensionsUsed'] = sorted(set(g.get('extensionsUsed', [])) | {'KHR_mesh_quantization'})
g['extensionsRequired'] = sorted(set(g.get('extensionsRequired', [])) | {'KHR_mesh_quantization'})
os.makedirs(dst, exist_ok=True)
g['buffers'] = [{'uri': 'scene.bin', 'byteLength': len(nuevo)}]
open(os.path.join(dst, 'scene.bin'), 'wb').write(nuevo)
json.dump(g, open(os.path.join(dst, 'scene.gltf'), 'w'))
print('bin', len(binario) // 1024, '->', len(nuevo) // 1024, 'KB')
