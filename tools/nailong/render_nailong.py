"""
Procedural Nailong, rendered frame by frame for the sprite atlas.

    blender -b --factory-startup -P tools/nailong/render_nailong.py -- \
        --out _render [--scale 1.25] [--engine cycles|eevee] [--samples 48] [--only f00,d10]

Everything is built from code, no .blend file:
  * the body is one metaball (head, jowls, body, arms, tail), so the parts melt into each
    other like the soft vinyl-toy look of the reference;
  * face features are placed by ray-casting onto that surface in the rest pose and are
    parented to a head pivot, so they ride along when the head turns;
  * the cream belly and the pink cheeks are masks in the skin shader, measured in the space
    of small empties, so they stay glued to the body in any pose (and the blush is a single
    value per frame).

The camera is orthographic and lines up with the site's 1280x720 "plate": plate x =
640 + X*100, plate y = 720 - Z*100. Every frame is written as a transparent PNG
<out>/<id>.png plus <out>/frames.json (the sequence table), ready for pack_frames.py.
"""

import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

# ───────────────────────────── args

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default):
    if name in argv:
        return argv[argv.index(name) + 1]
    return default


OUT = os.path.abspath(arg('--out', '_render'))
SCALE = float(arg('--scale', '1.25'))           # pixels per plate pixel
ENGINE = arg('--engine', 'cycles')
SAMPLES = int(arg('--samples', '48'))
ONLY = [s for s in arg('--only', '').split(',') if s]
CROP_Y = 700                                   # plate y below this is hidden by the boat

# ───────────────────────────── palette (sRGB hex)


def srgb(hexstr):
    n = int(hexstr.lstrip('#'), 16)
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


SKIN = srgb('#f6ae2d')
BELLY = srgb('#f7e6c6')
BLUSH = srgb('#ff7f7a')
CLAW = srgb('#4b2f20')
LINE = srgb('#4a230f')
MOUTH = srgb('#6b1b1f')
TONGUE = srgb('#ff7f8f')

# ───────────────────────────── scene


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.resolution_x = round(1280 * SCALE)
    sc.render.resolution_y = round(720 * SCALE)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.view_settings.view_transform = 'Standard'   # AgX greys out his yellow
    sc.view_settings.exposure = -0.15
    if ENGINE == 'cycles':
        sc.render.engine = 'CYCLES'
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA'):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
                for d in prefs.devices:
                    d.use = d.type == kind
                sc.cycles.device = 'GPU'
                break
            except Exception:
                continue
        sc.cycles.samples = SAMPLES
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 6
        sc.cycles.transparent_max_bounces = 4
    else:
        sc.render.engine = 'BLENDER_EEVEE'
        try:
            sc.eevee.taa_render_samples = max(16, SAMPLES)
        except AttributeError:
            pass

    world = bpy.data.worlds.new('World')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.62, 0.66, 0.75, 1)
    bg.inputs['Strength'].default_value = 0.55

    cam_data = bpy.data.cameras.new('Cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 12.8
    cam = bpy.data.objects.new('Cam', cam_data)
    sc.collection.objects.link(cam)
    cam.location = (0, -30, 3.6)
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam

    def sun(name, rot, energy, color, angle):
        d = bpy.data.lights.new(name, 'SUN')
        d.energy = energy
        d.color = color
        d.angle = math.radians(angle)
        o = bpy.data.objects.new(name, d)
        sc.collection.objects.link(o)
        o.rotation_euler = [math.radians(a) for a in rot]
        return o

    sun('Key', (52, 0, -32), 3.2, (1.0, 0.95, 0.86), 28)       # warm, front-left, high
    sun('Fill', (70, 0, 48), 0.9, (0.82, 0.88, 1.0), 40)       # cool, front-right
    sun('Rim', (-58, 0, 160), 4.0, (1.0, 0.97, 0.92), 10)     # from behind: the glowing edge
    sun('Bounce', (-120, 0, 10), 0.5, (1.0, 0.85, 0.55), 60)   # warm light from below
    return sc


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def empty(name, parent=None, loc=(0, 0, 0), size=0.2):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = size
    link(o)
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = Matrix.Identity(4)
    o.location = loc
    return o

# ───────────────────────────── materials


def principled(name, color, rough=0.5, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = color
    p.inputs['Roughness'].default_value = rough
    for k, v in kw.items():
        p.inputs[k].default_value = v
    return m


def sphere_mask(nt, target, inner, outer):
    """1 inside the unit sphere of `target`'s local space, fading out between inner..outer"""
    tc = nt.nodes.new('ShaderNodeTexCoord')
    tc.object = target
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(tc.outputs['Object'], ln.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = inner
    mr.inputs['From Max'].default_value = outer
    mr.inputs['To Min'].default_value = 1
    mr.inputs['To Max'].default_value = 0
    nt.links.new(ln.outputs['Value'], mr.inputs['Value'])
    return mr.outputs['Result']


def skin_material(belly_empty, cheek_empties):
    m = principled('Skin', SKIN, rough=0.6)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Subsurface Weight'].default_value = 0.35
    p.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.2)
    p.inputs['Subsurface Scale'].default_value = 0.25
    p.inputs['Sheen Weight'].default_value = 0.35
    p.inputs['Sheen Roughness'].default_value = 0.45
    p.inputs['Sheen Tint'].default_value = (1.0, 0.93, 0.75, 1)

    belly = sphere_mask(nt, belly_empty, 0.93, 1.0)
    mix_b = nt.nodes.new('ShaderNodeMix')
    mix_b.data_type = 'RGBA'
    mix_b.inputs['A'].default_value = SKIN
    mix_b.inputs['B'].default_value = BELLY
    nt.links.new(belly, mix_b.inputs['Factor'])

    cheeks = None
    for e in cheek_empties:
        mk = sphere_mask(nt, e, 0.15, 1.0)
        if cheeks is None:
            cheeks = mk
        else:
            mx = nt.nodes.new('ShaderNodeMath')
            mx.operation = 'MAXIMUM'
            nt.links.new(cheeks, mx.inputs[0])
            nt.links.new(mk, mx.inputs[1])
            cheeks = mx.outputs['Value']
    amount = nt.nodes.new('ShaderNodeValue')
    amount.name = 'Blush'
    amount.outputs[0].default_value = 0
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    nt.links.new(cheeks, mul.inputs[0])
    nt.links.new(amount.outputs[0], mul.inputs[1])
    mix_c = nt.nodes.new('ShaderNodeMix')
    mix_c.data_type = 'RGBA'
    nt.links.new(mix_b.outputs['Result'], mix_c.inputs['A'])
    mix_c.inputs['B'].default_value = BLUSH
    nt.links.new(mul.outputs['Value'], mix_c.inputs['Factor'])
    nt.links.new(mix_c.outputs['Result'], p.inputs['Base Color'])
    return m


def eye_material():
    """iris/pupil painted in the eye's own space; the eye looks down its local -Y"""
    m = principled('Eye', (1, 1, 1, 1), rough=0.08, **{'Coat Weight': 1.0, 'Coat Roughness': 0.02})
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    # r = distance from the look axis, for the front half only
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(sep.outputs['X'], comb.inputs['X'])
    nt.links.new(sep.outputs['Z'], comb.inputs['Y'])
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(comb.outputs[0], ln.inputs[0])
    back = nt.nodes.new('ShaderNodeMath')
    back.operation = 'GREATER_THAN'
    nt.links.new(sep.outputs['Y'], back.inputs[0])
    back.inputs[1].default_value = 0
    r = nt.nodes.new('ShaderNodeMath')
    r.operation = 'MAXIMUM'
    nt.links.new(ln.outputs['Value'], r.inputs[0])
    nt.links.new(back.outputs['Value'], r.inputs[1])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(r.outputs['Value'], ramp.inputs['Fac'])
    els = ramp.color_ramp.elements
    stops = [
        (0.00, '#030303'), (0.30, '#050605'), (0.33, '#1f6a16'), (0.42, '#3fae2c'),
        (0.56, '#7fdc4e'), (0.64, '#2f8a22'), (0.69, '#0f3a0c'), (0.72, '#f6f4ef'), (1.0, '#ffffff'),
    ]
    els[0].position, els[0].color = stops[0][0], srgb(stops[0][1])
    els[1].position, els[1].color = stops[-1][0], srgb(stops[-1][1])
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = srgb(col)
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    return m


def emit_material(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = color
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    return m

# ───────────────────────────── geometry helpers


def uv_sphere(name, radius, mat, parent=None, loc=(0, 0, 0), segs=48, rings=24, half=False):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    if half:                                   # keep the top dome (an eyelid)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context='VERTS')
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=radius * 0.04)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = link(bpy.data.objects.new(name, me))
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = Matrix.Identity(4)
    o.location = loc
    return o


def cone(name, r, length, mat, parent):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r * 0.15, depth=length)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, length / 2))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = link(bpy.data.objects.new(name, me))
    o.parent = parent
    o.matrix_parent_inverse = Matrix.Identity(4)
    return o


def tube_curve(name, pts, radius, mat, parent):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (*co, 1)
    cu.materials.append(mat)
    o = link(bpy.data.objects.new(name, cu))
    o.parent = parent
    o.matrix_parent_inverse = Matrix.Identity(4)
    return o

# ───────────────────────────── the character

MB_K = 0.575            # surface radius / field radius, for stiffness 2 and threshold 0.6
HEAD_PIVOT = Vector((0, 0, 3.35))


class Nailong:
    def __init__(self):
        self.body = empty('BodyPivot')                       # whole-character transform
        self.head = empty('HeadPivot', self.body)            # head turn/tilt, around HEAD_PIVOT

        self.mb = bpy.data.metaballs.new('NailongMB')
        self.mb.resolution = 0.09
        self.mb.render_resolution = 0.028
        self.mb.threshold = 0.6
        self.mbo = link(bpy.data.objects.new('Nailong', self.mb))
        self.mbo.parent = self.body

        def el(kind, co, surf, size=(1, 1, 1), rot=Quaternion()):
            e = self.mb.elements.new(type=kind)
            e.co = co
            e.radius = surf / MB_K
            e.stiffness = 2.0
            if kind == 'ELLIPSOID':
                e.size_x, e.size_y, e.size_z = size
            e.rotation = rot
            return e

        # head: a wide bean, a little fuller low at the cheeks
        self.head_els = [
            (el('ELLIPSOID', (0, 0, 4.9), 1.0, (2.2, 1.8, 1.6)), Vector((0, 0, 4.9))),
            (el('ELLIPSOID', (0, -0.1, 4.15), 1.0, (2.3, 1.75, 1.25)), Vector((0, -0.1, 4.15))),
        ]
        # body: a pear, belly pushed forward
        el('ELLIPSOID', (0, 0, 2.0), 1.0, (2.15, 1.8, 1.95))
        el('ELLIPSOID', (0, -0.3, 1.6), 1.0, (1.75, 1.5, 1.35))
        # arms: capsules along their local X; posed every frame
        self.arms = {}
        for side in (-1, 1):
            e = self.mb.elements.new(type='CAPSULE')
            e.radius = 0.38 / MB_K
            e.stiffness = 2.0
            e.size_x = 0.55
            self.arms[side] = e

        self.mats = {}
        self.belly = empty('Belly', self.body)
        self.cheeks = [empty('CheekL', self.head), empty('CheekR', self.head)]
        self.skin = skin_material(self.belly, self.cheeks)
        self.mb.materials.append(self.skin)
        self.claw = principled('Claw', CLAW, rough=0.35, **{'Coat Weight': 0.4})
        self.line = principled('Line', LINE, rough=0.6)
        self.mouth_mat = principled('Mouth', MOUTH, rough=0.7)
        self.tongue_mat = principled('Tongue', TONGUE, rough=0.4, **{'Subsurface Weight': 0.3})
        self.eye_mat = eye_material()
        self.spark = emit_material('Spark', (1, 1, 1, 1), 6)

        self._place_features()

        # claws: 3 per hand, on hand empties posed with the arm
        self.hands = {}
        for side in (-1, 1):
            h = empty('Hand%+d' % side, self.body)
            for i, ang in enumerate((-32, 0, 32)):
                c = cone('Claw%+d_%d' % (side, i), 0.12, 0.3, self.claw, h)
                c.location = (0.0, 0.0, 0.0)
                c.rotation_euler = (math.radians(ang), 0, 0)
                c.location = Matrix.Rotation(math.radians(ang), 4, 'X') @ Vector((0, 0, 0.24))
            self.hands[side] = h

    # ---------- rest-pose ray casts put every face feature on the real surface
    def _surface(self):
        dg = bpy.context.evaluated_depsgraph_get()
        ev = self.mbo.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev)
        bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [p.vertices[:] for p in me.polygons])
        bpy.data.meshes.remove(me)
        return bvh

    def _place_features(self):
        self._pose_mb(Matrix.Identity(4), {-1: (30, 20), 1: (30, 20)})
        bvh = self._surface()

        def hit(x, z, origin_y=-10):
            loc, nrm, _, _ = bvh.ray_cast(Vector((x, origin_y, z)), Vector((0, 1, 0)))
            return loc, nrm

        # eyes
        self.eyes, self.lids, self.sockets, self.lashes = [], [], [], {}
        R = 0.5
        for side in (-1, 1):
            loc, nrm = hit(side * 1.0, 4.55)
            centre = loc + Vector((0, 0.2, 0))         # sunk into the head, bulging 0.3
            s = empty('Socket%+d' % side, self.head, centre)
            eye = uv_sphere('Eye%+d' % side, R, self.eye_mat, s)
            lid = uv_sphere('Lid%+d' % side, R * 1.075, self.skin, s, half=True)
            # closed-eye lash lines: "u" (resting) and "^" (happy)
            for mode, sign in (('rest', 1), ('happy', -1)):
                pts = []
                for i in range(15):
                    t = i / 14 * 2 - 1
                    x = t * R * 0.86
                    z = -0.05 + sign * -0.15 * (1 - t * t) + (0.08 if mode == 'happy' else 0)
                    y = -math.sqrt(max(0.0, (R * 1.1) ** 2 - x * x - z * z))
                    pts.append((x, y, z))
                self.lashes[(side, mode)] = tube_curve('Lash%+d%s' % (side, mode), pts, 0.035, self.line, s)
            # the white catch-light, fixed to the head so it doesn't roll with the gaze
            spark = uv_sphere('Spark%+d' % side, 0.1, self.spark, s, loc=(-0.2, -R * 0.94, 0.2), segs=16, rings=8)
            spark.scale = (1, 0.5, 1)
            spark2 = uv_sphere('Spark2%+d' % side, 0.035, self.spark, s, loc=(0.15, -R * 0.96, -0.14), segs=12, rings=6)
            self.sockets.append(s)
            self.eyes.append(eye)
            self.lids.append((lid, spark, spark2))

        # cheeks, a little below and outside the eyes
        for e, side in zip(self.cheeks, (-1, 1)):
            loc, _ = hit(side * 1.45, 3.95)
            e.location = loc
            e.scale = (0.42, 0.42, 0.34)

        # belly patch: the unit sphere of this empty, scaled to an oval
        loc, _ = hit(0, 1.75)
        self.belly.location = loc + Vector((0, 0.9, 0))
        self.belly.scale = (1.5, 1.2, 1.6)

        # mouths, built on the face surface
        def face_curve(name, fn, n=17, lift=0.02):
            pts = []
            for i in range(n):
                t = i / (n - 1) * 2 - 1
                x, z = fn(t)
                loc, nrm = hit(x, z)
                pts.append(tuple(loc + Vector((0, -lift, 0))))
            return pts

        self.mouths = {}
        self.mouths['smile'] = [tube_curve('MouthSmile', face_curve('s', lambda t: (t * 0.3, 3.72 - 0.1 * (1 - t * t))), 0.03, self.line, self.head)]
        self.mouths['pout'] = [tube_curve('MouthPout', face_curve('p', lambda t: (t * 0.13, 3.7 + 0.025 * (1 - t * t))), 0.028, self.line, self.head)]
        # open mouth: a dark "D" (flat top, round bottom) with a tongue, slightly proud of the face
        for key, w, d in (('open', 0.3, 0.3), ('grin', 0.42, 0.4)):
            loc, nrm = hit(0, 3.66)
            centre = loc + Vector((0, 0.06, 0))
            hole = uv_sphere('Mouth_' + key, 1.0, self.mouth_mat, self.head, centre, segs=32, rings=16)
            hole.scale = (w, 0.1, d)
            me = hole.data
            for v in me.vertices:                       # flatten the top into a "D"
                if v.co.z > 0.15:
                    v.co.z = 0.15 + (v.co.z - 0.15) * 0.15
            tongue = uv_sphere('Tongue_' + key, 1.0, self.tongue_mat, self.head, centre + Vector((0, -0.075, -d * 0.48)), segs=24, rings=12)
            tongue.scale = (w * 0.62, 0.06, d * 0.36)
            lip = tube_curve('Lip_' + key, face_curve('l' + key, lambda t, w=w: (t * (w + 0.05), 3.66 + 0.15 * d + 0.03 * t * t), lift=0.03), 0.026, self.line, self.head)
            self.mouths[key] = [hole, tongue, lip]

    # ---------- posing
    def _pose_mb(self, head_m, arms):
        hq = head_m.to_quaternion()
        for e, rest in self.head_els:
            e.co = head_m @ rest
            e.rotation = hq
        for side, (raise_deg, fwd_deg) in arms.items():
            a, b = math.radians(raise_deg), math.radians(fwd_deg)
            sh = Vector((side * 1.78, -0.3, 2.9))
            d = Vector((side * math.sin(a) * math.cos(b), -math.sin(b), -math.cos(a) * math.cos(b))).normalized()
            length = 1.18
            e = self.arms[side]
            e.co = sh + d * (length / 2)
            e.size_x = length / 2
            e.rotation = Vector((1, 0, 0)).rotation_difference(d)
            if hasattr(self, 'hands'):
                h = self.hands[side]
                h.location = sh + d * (length + 0.06)
                h.rotation_mode = 'QUATERNION'
                h.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)

    def pose(self, p):
        """p: a dict of pose values, see FRAMES"""
        g = lambda k, dflt=0.0: p.get(k, dflt)
        # whole body: yaw (turns + spin), sway around the feet, squash, bounce
        body_yaw = g('yaw') * 0.45 + g('spin')
        sq = g('squash')
        self.body.rotation_mode = 'XYZ'
        self.body.location = (g('shift'), 0, g('bounce'))
        self.body.rotation_euler = (math.radians(g('lean')), math.radians(g('sway')), math.radians(body_yaw))
        self.body.scale = (1 + sq * 0.5, 1 + sq * 0.5, 1 - sq)

        head_yaw = g('yaw') * 0.55
        head_m = (Matrix.Translation(HEAD_PIVOT)
                  @ Matrix.Rotation(math.radians(head_yaw), 4, 'Z')
                  @ Matrix.Rotation(math.radians(g('tilt')), 4, 'Y')
                  @ Matrix.Rotation(math.radians(g('nod')), 4, 'X')
                  @ Matrix.Translation(-HEAD_PIVOT))
        self.head.matrix_parent_inverse = Matrix.Identity(4)
        self.head.matrix_basis = head_m
        self._pose_mb(head_m, {-1: p.get('armL', (30, 20)), 1: p.get('armR', (30, 20))})

        # eyes: gaze leads the head a little; lids; lash lines when closed
        eyes = g('eyes', 'open')
        lid_deg = {'open': -75, 'soft': -18, 'half': 4, 'closed': 92, 'happy': 92}[eyes] if isinstance(eyes, str) else eyes
        for i, side in enumerate((-1, 1)):
            eye = self.eyes[i]
            eye.rotation_euler = (math.radians(-g('look_up', 0)), 0, math.radians(g('yaw') * 0.35))
            lid, s1, s2 = self.lids[i]
            lid.rotation_euler = (math.radians(lid_deg), 0, 0)
            shut = eyes in ('closed', 'happy')
            for o in (eye, s1, s2):
                o.hide_render = shut
            self.lashes[(side, 'rest')].hide_render = eyes != 'closed'
            self.lashes[(side, 'happy')].hide_render = eyes != 'happy'

        mouth = g('mouth', 'smile')
        for key, objs in self.mouths.items():
            for o in objs:
                o.hide_render = key != mouth
        if mouth in ('open', 'grin'):
            k = g('open', 1.0)
            hole, tongue, lip = self.mouths[mouth]
            base = {'open': (0.3, 0.3), 'grin': (0.42, 0.4)}[mouth]
            hole.scale = (base[0], 0.1, base[1] * k)
        self.skin.node_tree.nodes['Blush'].outputs[0].default_value = g('blush')

# ───────────────────────────── the frames

IDLE_ARMS = (30, 20)


def lerp(a, b, t):
    return a + (b - a) * t


FRAMES = []        # (id, sheet, pose)
SEQ = {}
EVENTS = {'dance': {}}


def add(fid, sheet, **pose):
    FRAMES.append((fid, sheet, pose))
    return fid


def build_frames():
    # front + head turns (screen-right is +X; yaw > 0 turns him that way)
    SEQ['front'] = add('f00', 'base')
    SEQ['right'] = ['f00'] + [add('r%d' % i, 'base', yaw=9 * i, tilt=-2 * i) for i in range(1, 5)]
    SEQ['left'] = ['f00'] + [add('l%d' % i, 'base', yaw=-9 * i, tilt=2 * i) for i in range(1, 5)]
    # blink
    add('b1', 'base', eyes='half')
    add('b2', 'base', eyes='closed')
    SEQ['blink'] = ['b1', 'b2', 'b1']
    # shy: blush ramps up, eyes squeeze happy, hands fidget at the belly, head tips
    SEQ['shy'] = [
        add('s1', 'base', blush=0.45, eyes='soft', tilt=5, armL=(18, 45), armR=(18, 45), mouth='pout'),
        add('s2', 'base', blush=0.85, eyes='happy', tilt=9, sway=-2, armL=(12, 62), armR=(12, 62), mouth='smile', nod=4),
        add('s3', 'base', blush=1.0, eyes='happy', tilt=11, sway=-3, armL=(10, 66), armR=(10, 66), mouth='smile', nod=6),
    ]
    # giggle: a squashy bounce, eyes ^^, mouth open, head rocking side to side
    gig = []
    for i in range(12):
        ph = i / 4 * math.pi              # 2 frames per half bounce after the wind-up
        up = abs(math.sin(ph))
        side = 1 if (i // 2) % 2 else -1
        wind = min(1, i / 3)
        gig.append(add('g%02d' % i, 'base',
                       eyes='happy' if i > 0 else 'soft',
                       mouth='grin' if i > 0 else 'open', open=0.7 + 0.3 * up,
                       blush=0.35 * wind, bounce=0.16 * up * wind, squash=(0.05 - 0.1 * up) * wind,
                       tilt=7 * side * wind, sway=1.5 * side * wind, nod=-4 * wind,
                       armL=(38 + 18 * up * wind, 32), armR=(38 + 18 * up * wind, 32)))
    SEQ['giggle'] = gig
    SEQ['giggleLoop'] = gig[4:]

    # dance: arms up and out, the wiggle, a full spin, wiggle again
    d = []

    def dance(i, **kw):
        fid = add('d%02d' % i, 'dance', **kw)
        d.append(fid)
        return fid

    for i in range(4):                    # arms rise out
        t = (i + 1) / 4
        EVENTS['dance'][dance(i, armL=(lerp(30, 92, t), lerp(20, 10, t)), armR=(lerp(30, 92, t), lerp(20, 10, t)),
                              eyes='open', mouth='open', open=0.6 * t, look_up=4 * t, bounce=0.05 * t)] = 'music' if i == 0 else None
    for i in range(4, 16):                # the wiggle: hips and arms flap, head counters
        k = (i - 4) / 3 * math.pi
        s = math.sin(k)
        flap = math.sin(k * 2)
        dance(i, sway=9 * s, tilt=-8 * s, shift=0.12 * s, bounce=0.1 * abs(flap),
              armL=(90 + 16 * flap, 10), armR=(90 - 16 * flap, 10),
              eyes='happy' if (i // 3) % 2 else 'open', mouth='grin', open=0.75, blush=0.25)
    for i in range(16, 24):               # the spin
        t = (i - 15) / 8
        dance(i, spin=360 * t, armL=(100, 0), armR=(100, 0), bounce=0.22 * math.sin(t * math.pi),
              eyes='open', mouth='open', open=0.9, look_up=6)
    for i in range(24, 28):               # a last wiggle into the pose
        s = math.sin((i - 24) / 2 * math.pi)
        dance(i, sway=7 * s, tilt=-6 * s, armL=(lerp(95, 130, (i - 24) / 3), 5), armR=(lerp(95, 130, (i - 24) / 3), 5),
              eyes='happy', mouth='grin', open=0.8, blush=0.35, bounce=0.06)
    EVENTS['dance'][d[6]] = 'wiggle'
    EVENTS['dance'][d[16]] = 'spin'
    EVENTS['dance'] = {k: v for k, v in EVENTS['dance'].items() if v}
    SEQ['dance'] = d
    # ta-da: "I'm Nailong!"
    SEQ['tada'] = [add('t00', 'dance', armL=(148, 8), armR=(148, 8), eyes='open', mouth='grin', open=1.15,
                       blush=0.6, bounce=0.18, squash=-0.06, look_up=6, nod=-6)]
    # grin, settling back to idle
    grin = []
    for i in range(6):
        t = (i + 1) / 6
        grin.append(add('n%02d' % i, 'dance', armL=(lerp(148, 30, t), lerp(8, 20, t)), armR=(lerp(148, 30, t), lerp(8, 20, t)),
                        eyes='happy' if t < 0.7 else 'soft', mouth='grin' if t < 0.5 else 'smile', open=lerp(1, 0.6, t),
                        blush=lerp(0.6, 0.1, t), bounce=0.12 * (1 - t), nod=lerp(-6, 0, t)))
    SEQ['grin'] = grin

# ───────────────────────────── go


def main():
    build_frames()
    reset()
    nl = Nailong()
    os.makedirs(OUT, exist_ok=True)
    sc = bpy.context.scene
    done = []
    for fid, sheet, pose in FRAMES:
        if ONLY and fid not in ONLY:
            continue
        p = {'armL': IDLE_ARMS, 'armR': IDLE_ARMS, 'eyes': 'open', 'mouth': 'smile'}
        p.update(pose)
        nl.pose(p)
        sc.render.filepath = os.path.join(OUT, fid + '.png')
        bpy.ops.render.render(write_still=True)
        done.append(fid)
        print('[nailong] rendered', fid, flush=True)
    meta = {
        'plate': [1280, 720], 'scale': SCALE, 'cropY': CROP_Y,
        'frames': {fid: sheet for fid, sheet, _ in FRAMES},
        'seq': SEQ, 'events': EVENTS,
    }
    with open(os.path.join(OUT, 'frames.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('[nailong] done:', len(done), 'frames', flush=True)


main()
