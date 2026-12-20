"""
Pack the Blender renders into the sprite atlases the site loads.

    python tools/nailong/pack_frames.py _render public/frames [full_scale]

full_scale (default 1.0) sizes the full sheet relative to the plate; the photo cut-outs are
upscaled already, so they pack at 0.75 without losing anything.

Reads    <render_dir>/<id>.png + frames.json  (written by render_nailong.py)
Writes   <out_dir>/nailong-base.webp  (+ .half.webp)   idle, turns, blink, shy, giggle
         <out_dir>/nailong-dance.webp (+ .half.webp)   dance, ta-da, grin (loaded lazily)
         <out_dir>/nailong.json                        atlas rects, plate placement, sequences

The renders are already transparent and already in plate space (render pixel = plate pixel x
scale), so this only crops away what the boat hides, trims, resizes and shelf-packs.
"""

import json
import os
import sys

from PIL import Image

# tile size relative to the plate; the full sheet is a bit sharper than 1:1 for hi-dpi screens
SCALES = {'': 1.0, '.half': 0.46}
MAX_W = {'': 6144, '.half': 3072}


def pack(tiles, max_w):
    """shelf pack, tallest first; picks the narrowest width that keeps the sheet near-square"""
    best = None
    for W in range(1024, max_w + 1, 256):
        x = y = shelf = 0
        rects = {}
        for fid, tile, _ in sorted(tiles, key=lambda t: -t[1].height):
            if tile.width > W:
                break
            if x + tile.width > W:
                x, y, shelf = 0, y + shelf + 2, 0
            rects[fid] = (x, y, tile.width, tile.height)
            x += tile.width + 2
            shelf = max(shelf, tile.height)
        else:
            H = y + shelf
            score = max(W, H)
            if best is None or score < best[0]:
                best = (score, W, H, rects)
    return best[1], best[2], best[3]


def main():
    src, out = sys.argv[1], sys.argv[2]
    if len(sys.argv) > 3:
        SCALES[''] = float(sys.argv[3])
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(src, 'frames.json')) as fh:
        info = json.load(fh)
    rs = info['scale']
    crop_px = round(info['cropY'] * rs)

    images = {}
    for fid in info['frames']:
        im = Image.open(os.path.join(src, fid + '.png')).convert('RGBA')
        im = im.crop((0, 0, im.width, min(im.height, crop_px)))
        bbox = im.getchannel('A').point(lambda a: 255 if a > 2 else 0).getbbox()
        images[fid] = (im.crop(bbox), bbox)

    meta = {'plate': info['plate'], 'sheets': {}, 'frames': {}, 'seq': info['seq'], 'events': info['events']}
    if 'portrait' in info:
        meta['portrait'] = info['portrait']
    for sheet in ('base', 'dance'):
        ids = [f for f, s in info['frames'].items() if s == sheet]
        for suffix, sc in SCALES.items():
            tiles = []
            for fid in ids:
                im, (x0, y0, x1, y1) = images[fid]
                k = sc / rs
                tile = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
                dest = [x0 / rs, y0 / rs, (x1 - x0) / rs, (y1 - y0) / rs]
                tiles.append((fid, tile, dest))
            W, H, rects = pack(tiles, MAX_W[suffix])
            atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            for fid, tile, dest in tiles:
                rx, ry, rw, rh = rects[fid]
                atlas.paste(tile, (rx, ry))
                fr = meta['frames'].setdefault(fid, {'sheet': sheet})
                fr['src' + suffix.replace('.', '_')] = [rx, ry, rw, rh]
                fr['dest'] = [round(v, 2) for v in dest]
            path = os.path.join(out, 'nailong-%s%s.webp' % (sheet, suffix))
            atlas.save(path, 'WEBP', quality=88, method=6, alpha_quality=92)
            meta['sheets'].setdefault(sheet, {})['file' + suffix.replace('.', '_')] = os.path.basename(path)
            print(path, atlas.size, '%.0f KB' % (os.path.getsize(path) / 1024))

    with open(os.path.join(out, 'nailong.json'), 'w') as fh:
        json.dump(meta, fh, separators=(',', ':'))
    print('frames', len(meta['frames']))


if __name__ == '__main__':
    main()
