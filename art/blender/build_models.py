"""Builds every Tinkeryard model and exports it for the game.

    python3 art/blender/build_models.py            (needs: pip install bpy)

Writes one .glb per model into site/look/models/ and one .blend per model into art/blend/
(open those in Blender to look at or reshape a model by hand).

House style: chunky, simple shapes with softened edges. Flat colours only, no textures.
Every piece names a material role; the game decides the colour of each role (its "look").
Sizes are real: the vehicles are 1:10 RC cars, the props are sized to play with them.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402  (first: Blender's other modules only exist once it is loaded)
import bmesh  # noqa: E402
from lib import G, Part, ball, blob, box, cyl, export, lathe, profile, reset, turned, _shade  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'site', 'look', 'models')
BLEND = os.path.join(ROOT, 'art', 'blend')

# The crawler's physics (site/look/js/sim/crawlerSpec.js). The model has to fit these.
R, WHEEL_W, WHEELBASE, TRACK = 0.058, 0.046, 0.313, 0.224
AXLE_Z = WHEELBASE / 2


def tyre(part, axis='x', centre=(0, 0, 0), lugs=True, radius=R, width=WHEEL_W):
    """A chunky off-road tyre. Lugs alternate left and right so you can see it turning."""
    hw, k = width / 2, radius / R
    pts = [(0.034 * k, -hw + 0.002), (0.047 * k, -hw), (radius - 0.004, -hw + 0.006), (radius - 0.004, hw - 0.006),
           (0.047 * k, hw), (0.034 * k, hw - 0.002), (0.034 * k, -hw + 0.002)]
    part.add(lathe(pts, axis=axis, segments=14, centre=centre, sharp_deg=50), 'tyre')
    if not lugs:
        return
    for i in range(14):
        side = 1 if i % 2 else -1
        lug = box((side * 0.0105, radius - 0.0025, 0), (0.023, 0.005, 0.013), bevel=0.001, segments=1)
        turned(lug, 'x', i * 360 / 14)
        if axis == 'y':
            turned(lug, 'z', 90)
        bmesh.ops.translate(lug, vec=G(*centre), verts=lug.verts[:])
        part.add(lug, 'tyre')


def rim(part, axis='x', centre=(0, 0, 0)):
    pts = [(0.0, -0.015), (0.0345, -0.019), (0.0345, 0.019), (0.031, 0.021), (0.029, 0.012), (0.012, 0.012), (0.010, 0.017), (0.0, 0.017)]
    part.add(lathe(pts, axis=axis, segments=14, centre=centre, sharp_deg=30), 'rim')
    for i in range(5):  # five dark windows in the dish, so a turning wheel reads from the side
        a = math.radians(i * 72)
        hole = cyl((0.0125, 0.0205 * math.cos(a), 0.0205 * math.sin(a)), 0.0055, 0.002, axis='x', segments=8)
        if axis == 'y':
            turned(hole, 'z', 90)
        bmesh.ops.translate(hole, vec=G(*centre), verts=hole.verts[:])
        part.add(hole, 'trim')
    nut = cyl((0.018, 0, 0), 0.0045, 0.004, axis='x', segments=6)
    if axis == 'y':
        turned(nut, 'z', 90)
    bmesh.ops.translate(nut, vec=G(*centre), verts=nut.verts[:])
    part.add(nut, 'trim')


def crawler():
    """Rock crawler: a high-riding trail ute on solid axles. Three nodes that follow the physics:
    chassis (origin midway between the axle centres, at axle height), axle and wheel (origin at their centres)."""
    c = Part('chassis')
    # ladder frame, skid plate and the block of running gear under the cab
    for sx in (1, -1):
        c.add(box((sx * 0.032, 0.046, 0), (0.014, 0.028, 0.40), bevel=0.003), 'trim')
        c.add(box((sx * 0.032, 0.078, 0.224), (0.014, 0.07, 0.05), bevel=0.003), 'trim')  # bumper mounts
    for z in (0.17, -0.17):
        c.add(box((0, 0.046, z), (0.07, 0.02, 0.02), bevel=0.003), 'trim')
    c.add(box((0, 0.018, 0), (0.07, 0.014, 0.10), bevel=0.004), 'metal')
    c.add(box((0, 0.062, 0), (0.08, 0.05, 0.15), bevel=0.006), 'trim')

    # body: one tub with the wheel arches cut in, bonnet falling away to the front
    tub = [(-0.228, 0.150), (-0.114, 0.150), (-0.098, 0.124), (-0.080, 0.086), (0.080, 0.086), (0.098, 0.124),
           (0.114, 0.150), (0.232, 0.150), (0.238, 0.174), (0.076, 0.184), (0.076, 0.170), (-0.228, 0.170)]
    c.add(profile(tub, -0.097, 0.097, bevel=0.005), 'body')
    # cab with a raked windscreen
    c.add(profile([(-0.088, 0.168), (0.078, 0.168), (0.040, 0.246), (-0.088, 0.246)], -0.089, 0.089, bevel=0.008), 'body')
    c.add(turned(box((0, 0.209, 0.0600), (0.150, 0.054, 0.002), bevel=0), 'x', -26, about=(0, 0.209, 0.0600)), 'glass')
    for sx in (1, -1):
        side = [(-0.070, 0.186), (0.050, 0.186), (0.033, 0.232), (-0.070, 0.232)]
        c.add(profile(side, sx * 0.0885, sx * 0.0902, bevel=0), 'glass')
    c.add(box((0, 0.211, -0.0885), (0.124, 0.040, 0.002), bevel=0), 'glass')
    # tray: side walls, tailgate, a dark liner and the spare lying in it
    for sx in (1, -1):
        c.add(box((sx * 0.092, 0.184, -0.158), (0.010, 0.030, 0.138), bevel=0.003), 'body')
    c.add(box((0, 0.184, -0.2235), (0.194, 0.030, 0.009), bevel=0.003), 'body')
    c.add(box((0, 0.1712, -0.156), (0.172, 0.003, 0.126), bevel=0), 'trim')
    tyre(c, axis='y', centre=(0, 0.1725 + 0.021, -0.150), radius=0.052, width=0.042)
    rim(c, axis='y', centre=(0, 0.1725 + 0.021, -0.150))
    # face: grille, round headlights in dark surrounds, tail lights
    c.add(box((0, 0.161, 0.2362), (0.086, 0.017, 0.004), bevel=0.001, segments=1), 'trim')
    for sx in (1, -1):
        c.add(cyl((sx * 0.073, 0.162, 0.2358), 0.0150, 0.005, axis='z', segments=10), 'trim')
        c.add(cyl((sx * 0.073, 0.162, 0.2378), 0.0118, 0.005, axis='z', segments=10), 'light')
        c.add(box((sx * 0.084, 0.160, -0.2285), (0.018, 0.014, 0.003), bevel=0.001, segments=1), 'tail')
        c.add(box((sx * 0.101, 0.196, 0.062), (0.012, 0.013, 0.007), bevel=0.002, segments=1), 'trim')  # mirrors
    # matt panel on the bonnet (stops glare on a real trail truck; here it breaks up the orange)
    c.add(turned(box((0, 0.1796, 0.157), (0.116, 0.0016, 0.104), bevel=0), 'x', 3.5, about=(0, 0.1796, 0.157)), 'trim')
    # snorkel up the right-hand pillar
    c.add(box((-0.0995, 0.166, 0.118), (0.009, 0.014, 0.070), bevel=0.003), 'trim')
    c.add(turned(box((-0.0975, 0.208, 0.066), (0.012, 0.088, 0.012), bevel=0.003), 'x', -26, about=(-0.0975, 0.208, 0.066)), 'trim')
    c.add(box((-0.0975, 0.254, 0.050), (0.017, 0.016, 0.024), bevel=0.004), 'trim')
    for sx in (1, -1):  # flares over the wheels and a sill between them
        for z in (AXLE_Z, -AXLE_Z):
            c.add(box((sx * 0.100, 0.152, z), (0.016, 0.010, 0.136), bevel=0.003), 'trim')
        c.add(box((sx * 0.096, 0.091, 0), (0.012, 0.012, 0.150), bevel=0.003), 'trim')
    # bumpers
    c.add(box((0, 0.100, 0.250), (0.214, 0.024, 0.026), bevel=0.007), 'trim')
    c.add(box((0, 0.108, 0.262), (0.050, 0.030, 0.012), bevel=0.003), 'metal')  # winch
    c.add(box((0, 0.106, -0.238), (0.190, 0.020, 0.018), bevel=0.005), 'trim')
    # roof rack and its load: a swag, a jerry can and a box
    for sx in (1, -1):
        c.add(box((sx * 0.072, 0.253, -0.030), (0.006, 0.006, 0.124), bevel=0.0015, segments=1), 'trim')
        for z in (0.022, -0.082):
            c.add(box((sx * 0.072, 0.248, z), (0.006, 0.008, 0.006), bevel=0), 'trim')
    for z in (0.028, -0.030, -0.088):
        c.add(box((0, 0.253, z), (0.150, 0.005, 0.006), bevel=0.0015, segments=1), 'trim')
    c.add(cyl((0, 0.272, -0.062), 0.0175, 0.126, axis='x', segments=10, bevel=0.003), 'canvas')
    for sx in (1, -1):
        c.add(cyl((sx * 0.036, 0.272, -0.062), 0.0183, 0.007, axis='x', segments=10), 'trim')
    c.add(box((-0.038, 0.2735, 0.002), (0.030, 0.036, 0.046), bevel=0.005), 'can')
    c.add(box((0.030, 0.267, 0.002), (0.058, 0.023, 0.046), bevel=0.003), 'metal')

    a = Part('axle')
    a.add(cyl((0, 0, 0), 0.0105, 0.19, axis='x', segments=8), 'trim')
    a.add(cyl((0.022, 0, 0), 0.024, 0.032, axis='z', segments=10, bevel=0.004), 'trim')
    a.add(cyl((0.022, 0, 0.017), 0.015, 0.006, axis='z', segments=8), 'metal')
    for sx in (1, -1):
        a.add(cyl((sx * 0.093, 0, 0), 0.017, 0.014, axis='x', segments=10), 'metal')

    w = Part('wheel')  # outer face towards +X (a left wheel); the game turns it round for the right side
    tyre(w)
    rim(w)

    # A coil-over shock, one metre long from its origin (the axle end) up +Y. The game stretches it
    # between its two mounts every frame, so the spring really does squash and stretch.
    k = Part('shock')
    k.add(cyl((0, 0.5, 0), 0.0042, 1.0, segments=6), 'metal')
    k.add(cyl((0, 0.66, 0), 0.0095, 0.62, segments=8), 'spring')
    k.add(cyl((0, 0.985, 0), 0.0105, 0.03, segments=8), 'trim')
    return [c.build(), a.build(), w.build(), k.build()]


def cone():
    p = Part('cone')
    p.add(box((0, 0.005, 0), (0.105, 0.010, 0.105), bevel=0.003), 'cone')
    p.add(lathe([(0.038, 0.010), (0.0285, 0.055)], segments=10), 'cone')
    p.add(lathe([(0.0285, 0.055), (0.0205, 0.092)], segments=10), 'white')
    p.add(lathe([(0.0205, 0.092), (0.011, 0.136), (0.007, 0.140), (0.0, 0.140)], segments=10), 'cone')
    return [p.build()]


def tyre_prop():
    p = Part('tyre')
    tyre(p, axis='y', centre=(0, WHEEL_W / 2, 0))
    return [p.build()]


def carton():
    p = Part('carton')
    p.add(box((0, 0.07, 0), (0.14, 0.14, 0.14), bevel=0.005), 'card')
    p.add(box((0, 0.1404, 0), (0.030, 0.002, 0.141), bevel=0), 'tape')
    for sz in (1, -1):
        p.add(box((0, 0.118, sz * 0.0704), (0.030, 0.046, 0.002), bevel=0), 'tape')
    return [p.build()]


def ramp():
    p = Part('ramp')
    side = [(-0.45, 0.0)] + RAMP_SIDE + [(0.45, 0.0)]
    p.add(profile(side, -0.30, 0.30, bevel=0.005), 'wood')
    p.add(box((0, 0.2006, 0.425), (0.60, 0.002, 0.050), bevel=0), 'accent')
    for sx in (1, -1):  # dark cheeks, so the shape reads from above
        cheek = [(-0.44, 0.0), (-0.44, 0.010), (-0.20, 0.030), (0.10, 0.090), (0.40, 0.198), (0.449, 0.198), (0.449, 0.0)]
        p.add(profile(cheek, sx * 0.300, sx * 0.306, bevel=0), 'trim')
    return [p.build()]


def rock(name, size, seed, detail=2, rough=0.2):
    p = Part(name)
    p.add(blob((0, 0, 0), size, seed=seed, detail=detail, rough=rough), 'rock')
    return [p.build()]


def tree():
    p = Part('tree')
    p.add(cyl((0, 0.30, 0), 0.062, 0.60, segments=6, radius2=0.040, smooth=False), 'bark')
    p.add(blob((0, 0.80, 0), (0.92, 0.72, 0.92), seed=2, detail=2, rough=0.12, flat_base=False), 'leaf')
    p.add(blob((0.24, 1.08, 0.10), (0.56, 0.46, 0.56), seed=5, detail=1, rough=0.12, flat_base=False), 'leaf2')
    p.add(blob((-0.22, 1.02, -0.16), (0.50, 0.40, 0.50), seed=9, detail=1, rough=0.12, flat_base=False), 'leaf')
    return [p.build()]


def pin():
    p = Part('pin')
    p.add(lathe([(0.0, 0.0), (0.016, 0.0), (0.021, 0.020), (0.0235, 0.045), (0.021, 0.070), (0.012, 0.095), (0.0105, 0.105)], segments=10), 'white')
    p.add(lathe([(0.0105, 0.105), (0.011, 0.116)], segments=10), 'red')
    p.add(lathe([(0.011, 0.116), (0.0145, 0.130), (0.013, 0.143), (0.007, 0.150), (0.0, 0.150)], segments=10), 'white')
    return [p.build()]


def soccer_ball():
    """Two colours: the patches round the twelve corners of the ball are dark."""
    radius, centre = 0.11, (0, 0.11, 0)
    corners = bmesh.new()
    bmesh.ops.create_icosphere(corners, subdivisions=1, radius=1)
    dirs = [v.co.normalized() for v in corners.verts][:12]
    corners.free()
    p = Part('ball')
    for role, want_dark in (('ball', False), ('ball2', True)):
        bm = ball((0, 0, 0), radius, detail=3)
        drop = [f for f in bm.faces if any(f.calc_center_median().normalized().angle(d) < 0.33 for d in dirs) != want_dark]
        bmesh.ops.delete(bm, geom=drop, context='FACES')
        bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
        p.add(bm, role)
    return [p.build()]


def flag():
    p = Part('flag')
    p.add(cyl((0, 0.006, 0), 0.05, 0.012, segments=10, bevel=0.003), 'trim')
    p.add(cyl((0, 0.26, 0), 0.006, 0.50, segments=6), 'trim')
    p.add(profile([(0.004, 0.50), (0.004, 0.39), (0.17, 0.445)], -0.002, 0.002, bevel=0, smooth=False), 'accent')
    return [p.build()]


BOARD = {'width': 2.0, 'height': 1.3, 'lean': 38, 'foot': 0.22}  # the game reads these too (site/look/js/config/sample.js)


def board():
    """Leaderboard: a big panel leaning back so it faces the camera above. The game writes on it.
    Origin on the ground under the middle of its bottom edge; the face looks towards -Z at yaw 0... see sample.js."""
    p = Part('board')
    w, h, lean, foot = BOARD['width'], BOARD['height'], BOARD['lean'], BOARD['foot']
    mid_y = foot + math.cos(math.radians(lean)) * h / 2
    mid_z = math.sin(math.radians(lean)) * h / 2
    p.add(turned(box((0, mid_y, mid_z), (w, h, 0.05), bevel=0.012), 'x', lean, about=(0, mid_y, mid_z)), 'trim')
    p.add(turned(box((0, mid_y, mid_z), (w + 0.07, h + 0.07, 0.03), bevel=0.012), 'x', lean, about=(0, mid_y, mid_z)), 'accent')
    for sx in (1, -1):
        p.add(box((sx * (w / 2 - 0.25), foot / 2 + 0.05, 0.03), (0.07, foot + 0.1, 0.07), bevel=0.01), 'trim')
        p.add(turned(box((sx * (w / 2 - 0.25), 0.36, 0.50), (0.06, 0.06, 0.78), bevel=0.01), 'x', -42, about=(sx * (w / 2 - 0.25), 0.36, 0.50)), 'trim')
        p.add(box((sx * (w / 2 - 0.25), 0.02, 0.45), (0.16, 0.04, 1.0), bevel=0.01), 'trim')
    return [p.build()]


def barrier():
    p = Part('barrier')
    cross = [(-0.08, 0.0), (0.08, 0.0), (0.08, 0.03), (0.036, 0.075), (0.028, 0.20), (-0.028, 0.20), (-0.036, 0.075), (-0.08, 0.03)]
    p.add(profile(cross, -0.25, 0.25, bevel=0.005), 'red')
    return [p.build()]


# ---- solid shapes for the physics --------------------------------------------------------------
# The physics never looks at a model. For the things with awkward shapes, this script works out
# simple solid pieces (convex lumps) and writes them next to the models as shapes.json.
RAMP_SIDE = [(-0.45, 0.012), (-0.20, 0.032), (0.10, 0.092), (0.40, 0.200), (0.45, 0.200)]


def hull_of(objects):
    """The corner points of the smallest convex lump that wraps these objects, in game axes."""
    bm = bmesh.new()
    for ob in objects:
        bm.from_mesh(ob.data)
    out = bmesh.ops.convex_hull(bm, input=bm.verts[:])
    keep = {v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)} - set(out.get('geom_interior', []))
    pts = sorted({(round(v.co.x, 4), round(v.co.z, 4), round(-v.co.y, 4)) for v in keep})
    bm.free()
    return [c for pt in pts for c in pt]


def ramp_pieces(half_width=0.30):
    pieces = []
    for (z0, y0), (z1, y1) in zip(RAMP_SIDE, RAMP_SIDE[1:]):
        pieces.append([c for x in (-half_width, half_width) for z, y in ((z0, 0.0), (z0, y0), (z1, y1), (z1, 0.0)) for c in (x, y, z)])
    return pieces


SHAPES = {
    'ramp': lambda objs: ramp_pieces(),
    'rock_a': lambda objs: [hull_of(objs)], 'rock_b': lambda objs: [hull_of(objs)],
    'rock_c': lambda objs: [hull_of(objs)], 'rock_slab': lambda objs: [hull_of(objs)],
}

MODELS = {
    'crawler': crawler, 'cone': cone, 'tyre': tyre_prop, 'carton': carton, 'ramp': ramp, 'tree': tree, 'pin': pin,
    'ball': soccer_ball, 'flag': flag, 'barrier': barrier, 'board': board,
    'rock_a': lambda: rock('rock_a', (0.34, 0.22, 0.28), 3),
    'rock_b': lambda: rock('rock_b', (0.56, 0.34, 0.46), 7),
    'rock_c': lambda: rock('rock_c', (0.17, 0.10, 0.15), 11, detail=1),
    'rock_slab': lambda: rock('rock_slab', (0.52, 0.085, 0.38), 5, rough=0.1),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(BLEND, exist_ok=True)
    import json
    shapes_path = os.path.join(OUT, 'shapes.json')
    shapes = json.load(open(shapes_path)) if os.path.exists(shapes_path) else {}
    only = sys.argv[1:]
    for name, build in MODELS.items():
        if only and name not in only:
            continue
        reset()
        objects = build()
        tris = export(objects, os.path.join(OUT, name + '.glb'))
        if name in SHAPES:
            shapes[name] = {'hulls': SHAPES[name](objects)}
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND, name + '.blend'), compress=True)
        size = os.path.getsize(os.path.join(OUT, name + '.glb'))
        print(f'MODEL {name}: {tris} triangles, {size / 1024:.1f} KB')
    with open(shapes_path, 'w') as f:
        json.dump(dict(sorted(shapes.items())), f, separators=(',', ':'))
        f.write('\n')
