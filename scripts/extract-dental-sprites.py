"""Extract the two supplied dental sprite sheets without resizing or redrawing.

Requires Pillow for this development-only tool. Pass the boy and girl originals
on the first run; later runs use the preserved, byte-identical source copies.
"""

import argparse
from collections import deque
import hashlib
import json
from pathlib import Path
import shutil

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'src/assets/companions/source'
OUTPUT = ROOT / 'public/companions/dental'
METADATA = ROOT / 'src/data/dentalSprites.json'

# Each row is bounded above the timer. Column cuts lie in measured empty gaps;
# the portrait in the last row includes its speech bubble and instrument tray.
LAYOUTS = {
    'boy': [
        ([0, 324, 644, 944, 1233], 0, 340, 341, 403),
        ([0, 329, 652, 934, 1233], 410, 706, 710, 774),
        ([0, 340, 677, 1016], 820, 1103, 1108, 1172),
    ],
    'girl': [
        ([0, 311, 632, 926, 1218], 0, 353, 355, 413),
        ([0, 315, 646, 929, 1218], 424, 739, 742, 802),
        ([0, 329, 673, 1000], 843, 1141, 1143, 1202),
    ],
}
STAGES = [
    ('surgery', '10:00:00'), ('intense', '08:00:00'),
    ('focused', '07:00:00'), ('long-study', '06:00:00'),
    ('clinic', '05:00:00'), ('details', '04:00:00'),
    ('active', '03:00:00'), ('study', '02:00:00'),
    ('light', '01:00:00'), ('start', '00:59:00'),
    ('portrait', '07:00:00'),
]


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def transparent_crop(sheet, bounds):
    crop = sheet.crop(bounds).convert('RGBA')
    pixels = crop.load()
    width, height = crop.size
    visited = bytearray(width * height)
    pending = deque()

    def enqueue(x, y):
        index = y * width + x
        if visited[index]:
            return
        visited[index] = 1
        rgb = pixels[x, y][:3]
        # The supplied sheets have near-black compression noise. Never apply a
        # global black color key: enclosed black eyes/hair pixels must survive.
        if max(rgb) <= 18 and max(rgb) - min(rgb) <= 8:
            pending.append((x, y))

    for x in range(width):
        enqueue(x, 0)
        enqueue(x, height - 1)
    for y in range(height):
        enqueue(0, y)
        enqueue(width - 1, y)
    while pending:
        x, y = pending.popleft()
        r, g, b, _ = pixels[x, y]
        pixels[x, y] = (r, g, b, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < width and 0 <= ny < height:
                enqueue(nx, ny)
    return crop


def extract_set(name, verify):
    source = SOURCES / f'{name}-sheet.png'
    sheet = Image.open(source).convert('RGB')
    sprites = []
    for columns, top, bottom, timer_top, timer_bottom in LAYOUTS[name]:
        for left, right in zip(columns, columns[1:]):
            stage_id, timer = STAGES[len(sprites)]
            cell = sheet.crop((left, top, right, bottom))
            # A brightness mask finds the artwork, not the near-black background.
            mask = cell.convert('RGB').point(lambda value: 255 if value > 20 else 0)
            bbox = mask.getbbox()
            if bbox is None:
                raise ValueError(f'Empty cell: {name}/{stage_id}')
            x0, y0, x1, y1 = bbox
            bounds = [max(left, left + x0 - 5), max(top, top + y0 - 5),
                      min(right, left + x1 + 5), min(bottom, top + y1 + 5)]
            sprite = transparent_crop(sheet, bounds)
            destination = OUTPUT / name / f'{stage_id}.png'
            if verify:
                actual = Image.open(destination).convert('RGBA')
                if actual.size != sprite.size or actual.tobytes() != sprite.tobytes():
                    raise ValueError(f'Pixel mismatch: {destination}')
                # RGB remains exactly the original at every retained pixel.
                original = sheet.crop(bounds)
                for before, after in zip(original.getdata(), actual.getdata()):
                    if after[3] and before != after[:3]:
                        raise ValueError(f'Artwork changed: {destination}')
            else:
                destination.parent.mkdir(parents=True, exist_ok=True)
                sprite.save(destination, optimize=True)
            sprites.append({
                'id': stage_id, 'referenceTimer': timer,
                'file': f'{name}/{stage_id}.png',
                'width': sprite.width, 'height': sprite.height,
                'crop': bounds, 'timerRegion': [left, timer_top, right, timer_bottom],
                'sha256': sha256(destination),
            })
    assert len(sprites) == 11
    return {'source': f'{name}-sheet.png', 'sourceSha256': sha256(source),
            'sourceSize': list(sheet.size), 'sprites': sprites}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('boy', nargs='?', type=Path)
    parser.add_argument('girl', nargs='?', type=Path)
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    SOURCES.mkdir(parents=True, exist_ok=True)
    for name in LAYOUTS:
        supplied = getattr(args, name)
        destination = SOURCES / f'{name}-sheet.png'
        if supplied and supplied.resolve() != destination.resolve():
            if destination.exists() and sha256(destination) != sha256(supplied):
                raise ValueError(f'Refusing to replace an existing source: {destination}')
            shutil.copyfile(supplied, destination)
    manifest = {name: extract_set(name, args.verify) for name in LAYOUTS}
    precache = [f'./companions/dental/{sprite["file"]}'
                for collection in manifest.values() for sprite in collection['sprites']]
    if args.verify:
        assert json.loads(METADATA.read_text(encoding='utf-8')) == manifest
        assert json.loads((OUTPUT / 'precache.json').read_text(encoding='utf-8')) == precache
        print('Verified 22 lossless sprites: original pixels, bounds, timers, hashes and offline manifest.')
    else:
        METADATA.parent.mkdir(parents=True, exist_ok=True)
        METADATA.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        (OUTPUT / 'precache.json').write_text(json.dumps(precache, indent=2) + '\n', encoding='utf-8')
        print(f'Extracted 22 transparent PNG sprites to {OUTPUT}')


if __name__ == '__main__':
    main()
