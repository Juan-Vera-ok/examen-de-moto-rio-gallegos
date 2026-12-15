"""Empaqueta un .gltf (con su .bin y texturas) en un .glb dentro de un .json en base64, como usa el juego.
Las texturas de color se achican a 512 px (las de relieve, brillo y metal no se usan y se sacan).
Uso: python3 -I herramientas/armar_glb.py carpeta/scene.gltf assets/salida.json
"""
import json, struct, sys, os, io, base64
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
d = os.path.dirname(src)
g = json.load(open(src))
binario = bytearray(open(os.path.join(d, g['buffers'][0]['uri']), 'rb').read())
# solo el color: fuera relieve, brillo/metal, oclusión, emisión y extensiones
usadas = set()
for m in g.get('materials', []):
    for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture'):
        m.pop(k, None)
    pbr = m.get('pbrMetallicRoughness', {})
    pbr.pop('metallicRoughnessTexture', None)
    m.pop('extensions', None)
    if 'baseColorTexture' in pbr:
        usadas.add(pbr['baseColorTexture']['index'])
for k in ('extensionsUsed', 'extensionsRequired'):
    g.pop(k, None)
# las imágenes usadas pasan al buffer (las demás se descartan)
nuevas_img, mapa_img, mapa_tex, texturas = [], {}, {}, []
for ti, t in enumerate(g.get('textures', [])):
    if ti not in usadas:
        continue
    si = t['source']
    if si not in mapa_img:
        im = Image.open(os.path.join(d, g['images'][si]['uri']))
        im.thumbnail((512, 512))
        b = io.BytesIO()
        alfa = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 255
        (im if alfa else im.convert('RGB')).save(b, 'PNG' if alfa else 'JPEG', quality=88)
        while len(binario) % 4:
            binario.append(0)
        off = len(binario)
        binario += b.getvalue()
        g['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b.getvalue())})
        mapa_img[si] = len(nuevas_img)
        nuevas_img.append({'bufferView': len(g['bufferViews']) - 1, 'mimeType': 'image/png' if alfa else 'image/jpeg'})
    mapa_tex[ti] = len(texturas)
    nt = {'source': mapa_img[si]}
    if 'sampler' in t:
        nt['sampler'] = t['sampler']
    texturas.append(nt)
for m in g.get('materials', []):
    pbr = m.get('pbrMetallicRoughness', {})
    if 'baseColorTexture' in pbr:
        pbr['baseColorTexture'] = {'index': mapa_tex[pbr['baseColorTexture']['index']]}
g['images'], g['textures'] = nuevas_img, texturas
if not nuevas_img:
    g.pop('images'); g.pop('textures'); g.pop('samplers', None)
while len(binario) % 4:
    binario.append(0)
g['buffers'] = [{'byteLength': len(binario)}]
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binario))
glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binario), 0x004E4942) + bytes(binario)
json.dump({'glb': base64.b64encode(glb).decode()}, open(out, 'w'))
print('glb', len(glb) // 1024, 'KB ->', out, os.path.getsize(out) // 1024, 'KB')
