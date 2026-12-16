"""Repack the supplied Cessna GLB for the Option 3 hero without changing its rig."""
from io import BytesIO
from pathlib import Path
import json
import struct
import sys

from PIL import Image


def texture_bytes(blob, name):
    with Image.open(BytesIO(blob)) as source:
        image = source.convert('RGBA' if 'A' in source.getbands() else 'RGB')
        if all(low == high for low, high in image.getextrema()):
            image.thumbnail((4, 4))
        else:
            cap = 1024 if 'fuselage' in name else 640 if 'wheel' in name or 'Material' in name else 512
            image.thumbnail((cap, cap), Image.Resampling.LANCZOS)
        output = BytesIO()
        # Preserve the data channels in refined normal and material maps.
        linear = 'Normal' in name or 'bump' in name or 'OcclusionRoughnessMetallic' in name
        image.save(output, 'WEBP', quality=92 if linear else 87, method=6, alpha_quality=96)
        return output.getvalue()


def optimize(source, destination):
    raw = source.read_bytes()
    magic, version, size, json_size, kind = struct.unpack_from('<4sIII4s', raw)
    if (magic, version, size, kind) != (b'glTF', 2, len(raw), b'JSON'):
        raise ValueError('Expected an intact glTF 2 binary.')
    data = json.loads(raw[20:20 + json_size])
    source_buffer = memoryview(raw)[28 + json_size:]
    document_buffer = bytearray()
    images = {image['bufferView']: image for image in data['images']}
    identical_textures = {}

    for index, view in enumerate(data['bufferViews']):
        offset = view.get('byteOffset', 0)
        content = source_buffer[offset:offset + view['byteLength']]
        if index in images:
            image = images[index]
            image['mimeType'] = 'image/webp'
            content = texture_bytes(bytes(content), image.get('name', ''))
            if content in identical_textures:
                view['byteOffset'] = identical_textures[content]
                view['byteLength'] = len(content)
                continue
            identical_textures[content] = len(document_buffer)
        view['byteOffset'] = len(document_buffer)
        view['byteLength'] = len(content)
        document_buffer.extend(content)
        document_buffer.extend(b'\x00' * (-len(document_buffer) % 4))

    extension = 'EXT_texture_webp'
    for texture in data['textures']:
        texture.setdefault('extensions', {})[extension] = {'source': texture.pop('source')}
    data.setdefault('extensionsUsed', []).append(extension)
    data.setdefault('extensionsRequired', []).append(extension)
    data['buffers'][0]['byteLength'] = len(document_buffer)

    text = json.dumps(data, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    output = struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(document_buffer))
    output += struct.pack('<I4s', len(text), b'JSON') + text
    output += struct.pack('<I4s', len(document_buffer), b'BIN\x00') + document_buffer
    destination.write_bytes(output)
    print(f'{source.name}: {len(raw):,} to {len(output):,} bytes')


if __name__ == '__main__':
    target = Path(__file__).resolve().parents[1] / 'public/assets/departure/cessna.glb'
    optimize(Path(sys.argv[1]), target)
