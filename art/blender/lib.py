"""Helpers for building Tinkeryard's low-poly models in Blender, by script.

Everything is written in the game's own axes and units: +X is the left side, +Y is up,
+Z is forwards, metres. Blender is Z up, so G(x, y, z) maps a game point into Blender,
and the glTF exporter (Y up) maps it straight back.

A model is one or more Parts. A Part becomes one mesh (one node in the .glb) built from
pieces, and every piece names a material *role* ("body", "tyre", "wood"...). The game
colours roles from its look settings, so no colour chosen here is final.
"""
import math
import random

import bpy  # has to come first: Blender's other modules only exist once it is loaded
import bmesh
from mathutils import Matrix, Vector


def G(x, y, z):
    """Game point (x left, y up, z forwards) -> Blender point."""
    return Vector((x, -z, y))


# Default colours, only so the models look right when opened in Blender.
# The game's own palettes live in site/look/js/config/looks.js.
ROLE_COLOURS = {
    'body': '#FF6A13', 'trim': '#2A2622', 'glass': '#2F3A44', 'tyre': '#1F1D1B', 'rim': '#EFE7D6',
    'metal': '#8E959C', 'light': '#FFF3C4', 'tail': '#D9372A', 'wood': '#B8844F', 'card': '#C9A46E',
    'tape': '#8A6A3B', 'cone': '#FF6A13', 'white': '#F4EFE4', 'rock': '#9A948A', 'leaf': '#6E8B4A',
    'leaf2': '#7E9A55', 'bark': '#6B4A2F', 'red': '#D9372A', 'ball': '#F4EFE4', 'ball2': '#2A2622',
    'canvas': '#B7A27A', 'can': '#C6402F', 'accent': '#FF6A13', 'spring': '#E0A829',
}


def _linear(hex_colour):
    h = hex_colour.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out + [1.0]


def material(role):
    mat = bpy.data.materials.get(role)
    if mat is None:
        mat = bpy.data.materials.new(role)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = _linear(ROLE_COLOURS.get(role, '#FF00FF'))
        bsdf.inputs['Roughness'].default_value = 0.8
        bsdf.inputs['Metallic'].default_value = 0.0
        mat.diffuse_color = _linear(ROLE_COLOURS.get(role, '#FF00FF'))
    return mat


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---- pieces: each returns a bmesh in Blender space ------------------------------------------

def _shade(bm, smooth=True, sharp_deg=38):
    """Smooth faces with hard edges wherever the surface turns sharply, or plain flat facets."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    limit = math.radians(sharp_deg)
    for f in bm.faces:
        f.smooth = smooth
    for e in bm.edges:
        e.smooth = smooth and len(e.link_faces) == 2 and e.calc_face_angle(0.0) < limit
    return bm


def _bevel(bm, width, segments=2):
    if width > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=width, offset_type='OFFSET', segments=segments,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm


def box(centre, size, bevel=0.004, segments=2, smooth=True, rot=None):
    """centre and size in game axes (x across, y up, z along). rot: (axis 'x'|'y'|'z' in game axes, degrees)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts[:])
    _bevel(bm, bevel, segments)
    if rot:
        axis = {'x': (1, 0, 0), 'y': (0, 0, 1), 'z': (0, -1, 0)}[rot[0]]
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(rot[1]), 3, axis), verts=bm.verts[:])
    bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
    return _shade(bm, smooth)


def profile(points_zy, x0, x1, bevel=0.004, segments=2, smooth=True):
    """A side profile, points as (z along, y up), pushed across from x0 to x1."""
    bm = bmesh.new()
    verts = [bm.verts.new(G(x0, y, z)) for z, y in points_zy]
    face = bm.faces.new(verts)
    out = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(x1 - x0, 0, 0), verts=[v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    _bevel(bm, bevel, segments)
    return _shade(bm, smooth)


def cyl(centre, radius, length, axis='y', segments=12, radius2=None, bevel=0.0, smooth=True, cap=True):
    """A cylinder or cone frustum along a game axis. radius is the end at the low side of the axis."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segments, radius1=radius,
                          radius2=radius if radius2 is None else radius2, depth=length)
    _bevel(bm, bevel, 1)
    if axis == 'x':
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'), verts=bm.verts[:])
    elif axis == 'z':
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts[:])
    bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
    return _shade(bm, smooth)


def lathe(points, axis='y', segments=12, centre=(0, 0, 0), smooth=True, sharp_deg=38):
    """Spin a profile round a game axis. points are (radius, distance along the axis)."""
    bm = bmesh.new()
    if axis == 'y':
        verts = [bm.verts.new((r, 0, h)) for r, h in points]
        spin_axis = (0, 0, 1)
    else:  # 'x': the wheel axis
        verts = [bm.verts.new((h, 0, r)) for r, h in points]
        spin_axis = (1, 0, 0)
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=spin_axis, angle=math.tau, steps=segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
    return _shade(bm, smooth, sharp_deg)


def blob(centre, size, seed=1, detail=1, rough=0.18, flat_base=True, smooth=False):
    """A lumpy rock or leafy canopy: a low-poly ball, pulled about, with a flat underside."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=0.5)
    for v in bm.verts:
        v.co *= 1 + rnd.uniform(-rough, rough)
    bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts[:])
    if flat_base:
        for v in bm.verts:
            if v.co.z < -size[1] * 0.28:
                v.co.z = -size[1] * 0.28
        bmesh.ops.translate(bm, vec=(0, 0, size[1] * 0.28), verts=bm.verts[:])
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
    return _shade(bm, smooth)


def ball(centre, radius, detail=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    bmesh.ops.translate(bm, vec=G(*centre), verts=bm.verts[:])
    return _shade(bm, True, 60)


def turned(bm, axis, degrees, about=(0, 0, 0)):
    """Rotate a piece about a game axis through a game point."""
    ax = {'x': (1, 0, 0), 'y': (0, 0, 1), 'z': (0, -1, 0)}[axis]
    bmesh.ops.rotate(bm, cent=G(*about), matrix=Matrix.Rotation(math.radians(degrees), 3, ax), verts=bm.verts[:])
    return bm


# ---- parts and export -----------------------------------------------------------------------

class Part:
    """One mesh (one node in the exported file), built from pieces with material roles."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.roles = []

    def add(self, piece, role):
        if role not in self.roles:
            self.roles.append(role)
        idx = self.roles.index(role)
        for f in piece.faces:
            f.material_index = idx
        tmp = bpy.data.meshes.new('tmp')
        piece.to_mesh(tmp)
        piece.free()
        self.bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
        return self

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for role in self.roles:
            mesh.materials.append(material(role))
        ob = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(ob)
        if any(p.use_smooth for p in mesh.polygons):
            wn = ob.modifiers.new('weighted normals', 'WEIGHTED_NORMAL')
            wn.keep_sharp = True
            wn.weight = 50
        return ob


def export(objects, path):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_texcoords=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
        export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
    tris = sum(len(p.vertices) - 2 for ob in objects for p in ob.data.polygons)
    return tris
