"""Arma assets/piloto.json (un .glb en base64) desde el glTF de "Biker" de Idris.Abass (Sketchfab, CC BY;
es un avatar de Ready Player Me: CC BY-NC-SA, ver creditos.html).
Achica las texturas de color a 512 px y saca las de relieve, brillo y metal (el juego no las usa), para que pese poco.
Uso: python3 herramientas/armar_piloto.py carpeta_del_gltf assets/piloto.json
"""
import base64, io, json, os, struct, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
g = json.load(open(os.path.join(src, 'scene.gltf')))
binsrc = open(os.path.join(src, g['buffers'][0]['uri']), 'rb').read()
LADO = 512

# Solo la textura de color de cada material
usadas = []
for m in g['materials']:
    for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture'):
        m.pop(k, None)
    m.pop('extensions', None)
    pbr = m.setdefault('pbrMetallicRoughness', {})
    pbr.pop('metallicRoughnessTexture', None)
    pbr['metallicFactor'] = 0.0
    pbr['roughnessFactor'] = 0.8
    t = pbr.get('baseColorTexture')
    if t:
        if t['index'] not in usadas: usadas.append(t['index'])
        t['index'] = usadas.index(t['index'])
viejas_tex = g['textures']
g['textures'] = [viejas_tex[i] for i in usadas]
img_usadas = []
for t in g['textures']:
    if t['source'] not in img_usadas: img_usadas.append(t['source'])
    t['source'] = img_usadas.index(t['source'])
    t.pop('sampler', None)
g.pop('samplers', None)
g.pop('extensionsUsed', None)
g.pop('extensionsRequired', None)

# Buffer nuevo: lo que ya había más las imágenes
out_bin = bytearray(binsrc)
nuevas = []
for i in img_usadas:
    im_src = g['images'][i]
    im = Image.open(os.path.join(src, im_src['uri']))
    alfa = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 255
    im = im.convert('RGBA' if alfa else 'RGB')
    if max(im.size) > LADO:
        im = im.resize((LADO, LADO) if im.size[0] == im.size[1] else (LADO, LADO * im.size[1] // im.size[0]), Image.LANCZOS)
    b = io.BytesIO()
    if alfa: im.save(b, 'PNG', optimize=True); mime = 'image/png'
    else: im.save(b, 'JPEG', quality=85); mime = 'image/jpeg'
    while len(out_bin) % 4: out_bin.append(0)
    off = len(out_bin); out_bin.extend(b.getvalue())
    g['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b.getvalue())})
    nuevas.append({'bufferView': len(g['bufferViews']) - 1, 'mimeType': mime})
g['images'] = nuevas
while len(out_bin) % 4: out_bin.append(0)
g['buffers'] = [{'byteLength': len(out_bin)}]
g['asset']['generator'] = 'armar_piloto.py'
g['asset']['copyright'] = '"Biker" de Idris.Abass (Sketchfab), avatar de Ready Player Me; ver creditos.html'

js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out_bin))
glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out_bin), 0x004E4942) + bytes(out_bin)
json.dump({'glb': base64.b64encode(glb).decode()}, open(out, 'w'))
print(out, round(len(glb) / 1024), 'KB de glb')
