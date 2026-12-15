"""Arma assets/moto.json (un .glb en base64) desde los datos del modelo original convertido (moto.json) y la textura de color.
Separa las dos ruedas en nodos propios con el pivote en el eje, para que giren.
Uso: python3 herramientas/armar_moto.py moto.json color.png
"""
import json, struct, sys, io, os
import numpy as np
from PIL import Image

src, tex = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'moto.glb')
surfs = json.load(open(src))

# Ejes de las ruedas (medidos sobre el modelo: frente +Z, Y arriba, metros)
WHEELS = {'rueda_tras': (np.array([0.0, 0.245, -0.606]), 0.27),
          'rueda_del': (np.array([0.0, 0.222, 0.668]), 0.245)}
HALF_W = 0.13

parts = {}  # nombre -> lista de (surf, v, n, uv, idx)
def add(name, s, v, n, uv, idx):
    parts.setdefault(name, []).append((s, v, n, uv, idx))

for s, S in enumerate(surfs):
    v = np.array(S['v'], np.float32).reshape(-1, 3)
    n = np.array(S['n'], np.float32).reshape(-1, 3)
    uv = np.array(S['uv'], np.float32).reshape(-1, 2)
    tri = np.array(S['i'], np.int64).reshape(-1, 3)[:, ::-1]  # el original va en sentido horario; glTF, antihorario
    owner = np.full(len(tri), 'cuerpo', object)
    if s == 0:
        for name, (c, r) in WHEELS.items():
            pv = v[tri]  # (t,3,3)
            dist = np.hypot(pv[..., 1] - c[1], pv[..., 2] - c[2])
            inside = (dist < r).all(1) & (np.abs(pv[..., 0]) < HALF_W).all(1)
            owner[inside] = name
    for name in set(owner):
        t = tri[owner == name]
        used, inv = np.unique(t, return_inverse=True)
        vv = v[used].copy()
        if name in WHEELS:
            vv -= WHEELS[name][0]
        add(name, s, vv, n[used], uv[used], inv.reshape(-1).astype(np.uint32))

bin_ = bytearray(); views = []; accs = []
def push(arr, target, comp, typ, minmax=False):
    while len(bin_) % 4: bin_.append(0)
    off = len(bin_); b = arr.tobytes(); bin_.extend(b)
    views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': target})
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
    if minmax:
        a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1

# Textura de color a 1024 en JPG (liviana para el celular)
im = Image.open(tex).convert('RGB').resize((1024, 1024), Image.LANCZOS)
jb = io.BytesIO(); im.save(jb, 'JPEG', quality=85)
while len(bin_) % 4: bin_.append(0)
img_off = len(bin_); bin_.extend(jb.getvalue())
views.append({'buffer': 0, 'byteOffset': img_off, 'byteLength': len(jb.getvalue())})
img_view = len(views) - 1

materials = [
    {'name': 'moto', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.2, 'roughnessFactor': 0.6}},
    {'name': 'vidrio', 'alphaMode': 'BLEND', 'doubleSided': True,
     'pbrMetallicRoughness': {'baseColorFactor': [0.15, 0.18, 0.2, 0.55], 'metallicFactor': 0.0, 'roughnessFactor': 0.1}},
    {'name': 'luces', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.4},
     'emissiveTexture': {'index': 0}, 'emissiveFactor': [0.6, 0.6, 0.6]},
]
meshes = []; nodes = []
for name in ['cuerpo', 'rueda_tras', 'rueda_del']:
    prims = []
    for s, v, n, uv, idx in parts[name]:
        prims.append({'attributes': {'POSITION': push(v, 34962, 5126, 'VEC3', True),
                                     'NORMAL': push(n, 34962, 5126, 'VEC3'),
                                     'TEXCOORD_0': push(uv, 34962, 5126, 'VEC2')},
                      'indices': push(idx, 34963, 5125, 'SCALAR'), 'material': s})
    meshes.append({'name': name, 'primitives': prims})
    node = {'name': name, 'mesh': len(meshes) - 1}
    if name in WHEELS:
        node['translation'] = WHEELS[name][0].tolist()
    nodes.append(node)
nodes.append({'name': 'moto', 'children': [0, 1, 2]})

gltf = {'asset': {'version': '2.0', 'generator': 'armar_moto.py',
                  'copyright': 'Motorcycle SZH2I2 Low Poly de ChamberSu, CC BY 4.0'},
        'scene': 0, 'scenes': [{'nodes': [3]}], 'nodes': nodes, 'meshes': meshes,
        'materials': materials, 'textures': [{'source': 0, 'sampler': 0}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
        'images': [{'bufferView': img_view, 'mimeType': 'image/jpeg'}],
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
while len(bin_) % 4: bin_.append(0)
gltf['buffers'][0]['byteLength'] = len(bin_)
j = json.dumps(gltf, separators=(',', ':')).encode()
j += b' ' * (-len(j) % 4)
with open(out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)))
    f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
    f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
for k, v in parts.items():
    print(k, sum(len(p[4]) // 3 for p in v), 'triángulos')
print(out, os.path.getsize(out) // 1024, 'KB')

# Copia en JSON (base64): algunos lugares donde se publica no sirven archivos .glb.
import base64
with open(out, 'rb') as f:
    datos = base64.b64encode(f.read()).decode()
with open(os.path.join(here, '..', 'assets', 'moto.json'), 'w') as f:
    json.dump({'glb': datos, 'credito': 'Motorcycle SZH2I2 Low Poly de ChamberSu, CC BY 4.0'}, f)
