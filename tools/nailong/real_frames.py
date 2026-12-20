"""
Sprite frames from cut-outs of the real Nailong (instead of the Blender model).

    python tools/nailong/real_frames.py _render
    python tools/nailong/pack_frames.py _render public/frames

Inputs (tools/nailong/real/, background removed with rembg's isnet-general-use model, trimmed):
    stand.png  standing, gentle smile          -> idle, turns, shy, grin
    arms.png   arms out, mouth open            -> giggle, dance, ta-da
    face.png   close-up of the face            -> the cuteness-card portrait

Three stills can't turn their heads or blink, so the motion is done in 2D: he leans toward the
cursor and mirrors to face the other way, blushes (pink painted on the cheeks), squashes and
stretches when he giggles, wiggles side to side, and spins like a flipped card.

Writes <out>/<id>.png in plate space (1280x720, 1 px = 1 plate px) plus <out>/frames.json, the
same layout render_nailong.py writes, so pack_frames.py packs either source.
"""

import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'real')
PLATE = (1280, 720)
HEAD_W = 345            # plate px across his head (the photos are framed closer than the Blender model)
HEAD_TOP = 70           # plate y of the top of his head (engine TOP)
PIVOT = (640, 700)      # lean / squash pivot: low in the boat
CROP_Y = 700

# cheek centres and radius, in the trimmed cut-out's pixels
CHEEKS = {'stand': [(104, 102), (194, 128)], 'arms': [(88, 126), (188, 116)]}   # ~35 px under each eye
CHEEK_R = {'stand': 23, 'arms': 20}
BLUSH = (255, 110, 120)


def load(name):
    im = Image.open(os.path.join(HERE, name + '.png')).convert('RGBA')
    a = np.array(im.getchannel('A')) > 128
    rows = [r.nonzero()[0] for r in a[: int(a.shape[0] * 0.25)]]
    rows = [(r[0], r[-1]) for r in rows if len(r)]
    widest = max(rows, key=lambda r: r[1] - r[0])
    return im, widest[1] - widest[0], (widest[0] + widest[1]) / 2


SRC = {n: load(n) for n in ('stand', 'arms')}


def blushed(name, amount):
    im = SRC[name][0].copy()
    if amount <= 0:
        return im
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = CHEEK_R[name]
    for cx, cy in CHEEKS[name]:
        d.ellipse((cx - r * 1.25, cy - r * 0.8, cx + r * 1.25, cy + r * 0.8), fill=(*BLUSH, int(150 * amount)))
    layer = layer.filter(ImageFilter.GaussianBlur(r * 0.45))
    # keep the blush on his skin
    layer.putalpha(Image.fromarray(np.minimum(np.array(layer.getchannel('A')), np.array(im.getchannel('A')))))
    return Image.alpha_composite(im, layer)


def frame(name, lean=0.0, mirror=False, sx=1.0, sy=1.0, shift=0.0, lift=0.0, blush=0.0, grow=1.0):
    """place a cut-out in plate space: scale to HEAD_W, head top at HEAD_TOP, then lean
    (degrees, + = toward screen-right), squash (sx, sy), shift/lift, all around PIVOT"""
    im, head_w, head_cx = SRC[name]
    src = blushed(name, blush)
    if mirror:
        src = src.transpose(Image.FLIP_LEFT_RIGHT)
        head_cx = src.width - head_cx
    s = HEAD_W / head_w * grow
    # source -> plate: x' = s*x + ox, y' = s*y + oy
    ox, oy = 640 - head_cx * s, HEAD_TOP - (grow - 1) * 120
    px, py = PIVOT
    a = math.radians(-lean)                     # screen y points down
    c, si = math.cos(a), math.sin(a)
    # plate = P + R * S * (base - P) + (shift, -lift), base = s*src + o
    m = np.array([[c * sx, -si * sy], [si * sx, c * sy]]) @ np.diag([s, s])
    t = np.array([px, py]) + np.array([[c * sx, -si * sy], [si * sx, c * sy]]) @ (np.array([ox, oy]) - np.array([px, py])) + np.array([shift, -lift])
    inv = np.linalg.inv(m)
    ti = -inv @ t
    out = src.transform(PLATE, Image.AFFINE, (inv[0, 0], inv[0, 1], ti[0], inv[1, 0], inv[1, 1], ti[1]), Image.BICUBIC)
    return out.filter(ImageFilter.UnsharpMask(radius=2, percent=55, threshold=2))


FRAMES, SEQ, EVENTS = [], {}, {'dance': {}}


def add(fid, sheet, **kw):
    FRAMES.append((fid, sheet, kw))
    return fid


def build():
    SEQ['front'] = add('f00', 'base', name='stand')
    # turning: lean toward the cursor; facing left is the mirrored still
    SEQ['right'] = ['f00'] + [add('r%d' % i, 'base', name='stand', lean=2.2 * i, shift=6 * i) for i in range(1, 5)]
    SEQ['left'] = ['f00'] + [add('l%d' % i, 'base', name='stand', mirror=True, lean=-2.2 * i, shift=-6 * i) for i in range(1, 5)]
    SEQ['blink'] = ['f00', 'f00', 'f00']        # a still can't blink
    SEQ['shy'] = [
        add('s1', 'base', name='stand', blush=0.45, lean=-2),
        add('s2', 'base', name='stand', blush=0.85, lean=-4, sx=1.02, sy=0.98),
        add('s3', 'base', name='stand', blush=1.0, lean=-5, sx=1.03, sy=0.97),
    ]
    gig = []
    for i in range(12):
        up = abs(math.sin(i / 4 * math.pi))
        side = 1 if (i // 2) % 2 else -1
        wind = min(1, i / 3)
        gig.append(add('g%02d' % i, 'base', name='arms', blush=0.3 * wind, lift=26 * up * wind,
                       sx=1 + (0.05 - 0.09 * up) * wind, sy=1 - (0.05 - 0.09 * up) * wind, lean=3 * side * wind))
    SEQ['giggle'] = gig
    SEQ['giggleLoop'] = gig[4:]

    d = []
    for i in range(4):                          # arms out, a little hop
        d.append(add('d%02d' % i, 'dance', name='arms', lift=8 * (i + 1), lean=2 * i))
    for i in range(4, 16):                      # the wiggle: sway, mirrored every half beat
        k = (i - 4) / 3 * math.pi
        sw = math.sin(k)
        d.append(add('d%02d' % i, 'dance', name='arms', mirror=(i // 3) % 2 == 1, lean=9 * sw, shift=22 * sw,
                     lift=14 * abs(math.sin(k * 2)), blush=0.25))
    for i in range(16, 24):                     # the spin: a card flip, mirrored for the back half
        th = (i - 15) / 8 * 2 * math.pi
        cw = math.cos(th)
        d.append(add('d%02d' % i, 'dance', name='arms', mirror=cw < 0, sx=max(0.08, abs(cw)),
                     lift=30 * math.sin(th / 2)))
    for i in range(24, 28):
        sw = math.sin((i - 24) / 2 * math.pi)
        d.append(add('d%02d' % i, 'dance', name='arms', lean=7 * sw, shift=16 * sw, blush=0.35, lift=6))
    EVENTS['dance'] = {d[0]: 'music', d[6]: 'wiggle', d[16]: 'spin'}
    SEQ['dance'] = d
    SEQ['tada'] = [add('t00', 'dance', name='arms', grow=1.07, lift=24, blush=0.7, sx=0.97, sy=1.04)]
    grin = []
    for i in range(6):
        t = (i + 1) / 6
        grin.append(add('n%02d' % i, 'dance', name='arms' if t < 0.5 else 'stand',
                        lift=20 * (1 - t), blush=0.6 * (1 - t)))
    SEQ['grin'] = grin


def portrait():
    """the face close-up, placed to fill the card's crop box (x 390, y 40, 500 square)"""
    im = Image.open(os.path.join(HERE, 'face.png')).convert('RGBA')
    s = 470 / max(im.size)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', PLATE, (0, 0, 0, 0))
    out.alpha_composite(im, (640 - im.width // 2, 290 - im.height // 2))
    return out


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else '_render'
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith('.png'):
            os.remove(os.path.join(out, f))
    build()
    for fid, _, kw in FRAMES:
        kw = dict(kw)
        frame(kw.pop('name'), **kw).save(os.path.join(out, fid + '.png'))
    portrait().save(os.path.join(out, 'p00.png'))
    frames = {fid: sheet for fid, sheet, _ in FRAMES}
    frames['p00'] = 'base'
    meta = {'plate': list(PLATE), 'scale': 1, 'cropY': CROP_Y, 'frames': frames,
            'seq': SEQ, 'events': EVENTS, 'portrait': {'frame': 'p00', 'box': [390, 40, 500]}}
    with open(os.path.join(out, 'frames.json'), 'w') as fh:
        json.dump(meta, fh, indent=1)
    print('frames', len(frames))


if __name__ == '__main__':
    main()
