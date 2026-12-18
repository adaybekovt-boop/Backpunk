# Builds the props and base-structure parts that have no CC0 model, with headless Blender:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/blender/props.py [-- name ...]
# Each model is written to assets/models/<name>/<name>.glb: geometry with bevelled edges, UVs in
# metres, tinted materials and ambient occlusion baked into vertex colours. No textures are
# embedded: a material named "set:variant" is bound by src/visuals/items.js to the CC0 texture
# set assets/textures/<set>. Front faces -Y here, which is +Z in glTF.
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'models'))
rnd = random.Random(7)

# name: (sRGB hex tint, roughness, metalness, tile u (m), tile v (m), texture axis the grain runs along)
MATS = {
    'paintmetal:locker': ('#a9b8a2', 1, .05, 1.1, 1.1, None),
    'paintmetal:lockerdoor': ('#c0ccb4', 1, .05, 1.1, 1.1, None),
    'paintmetal:fridge': ('#fbf6ea', 1, .03, 1.6, 1.6, None),
    'paintmetal:teal': ('#6fa89f', 1, .05, .9, .9, None),
    'paintmetal:cream': ('#f0e6c8', 1, .05, .9, .9, None),
    'paintmetal:red': ('#c9553a', 1, .05, .9, .9, None),
    'paintmetal:sheet': ('#eceadf', 1, .35, 1.2, 1.2, None),
    'paintmetal:olive': ('#979b6e', 1, .05, .8, .8, None),
    'paintmetal:frame': ('#9aa093', 1, .2, .7, .7, None),
    'wood:cabinet': ('#d6cfc0', 1, 0, 1.6, .8, 'v'),
    'wood:door': ('#efe8d8', 1, 0, 1.6, .8, 'v'),
    'veneer:cabinet': ('#e3d6c0', 1, 0, 1.2, 1.2, 'u'),
    'veneer:door': ('#f6ead4', 1, 0, 1.2, 1.2, 'u'),
    'wood:frame': ('#cfe0d6', 1, 0, 1.2, .6, 'v'),
    'wood:dark': ('#8fa39a', 1, 0, 1.6, .8, 'v'),
    'planks:raw': ('#f2e6cc', 1, 0, 1.6, 1.6, 'u'),
    'planks:grey': ('#c9c4b8', 1, 0, 1.6, 1.6, 'u'),
    'planks:dark': ('#b09a7c', 1, 0, 1.6, 1.6, 'u'),
    'concrete:worktop': ('#c9c2b0', .55, 0, 1.2, 1.2, None),
    'plaster:plinth': ('#e8e2d2', 1, 0, 1.6, 1.6, None),
    'plaster:slate': ('#2a3b33', 1, 0, 2.2, 2.2, None),
    'plaster:tile': ('#d8d2bd', .6, 0, 1.4, 1.4, None),
    'fabric:mattress': ('#b3aa90', 1, 0, .35, .35, None),
    'fabric:pillow': ('#cfc8b2', 1, 0, .3, .3, None),
    'fabric:blanket': ('#6b6f4a', 1, 0, .3, .3, None),
    'fabric:wool': ('#7d5a43', 1, 0, .3, .3, None),
    'fabric:foam': ('#3f8f8a', 1, 0, .25, .25, None),
    'fabric:piping': ('#e2b442', 1, 0, .25, .25, None),
    'fabric:tolex': ('#262521', 1, 0, .12, .12, None),
    'fabric:canvas': ('#8f8a63', 1, 0, .3, .3, None),
    'fabric:tarp': ('#30495a', .8, 0, .4, .4, None),
    'fabric:bedroll': ('#a2452f', 1, 0, .25, .25, None),
    'plain:steel': ('#b9bcbb', .32, .9, 1, 1, None),
    'plain:darksteel': ('#4a4d4b', .5, .8, 1, 1, None),
    'plain:brass': ('#b8924a', .38, .9, 1, 1, None),
    'plain:rubber': ('#1b1b1a', .85, 0, 1, 1, None),
    'plain:black': ('#1a1b1a', .55, 0, 1, 1, None),
    'plain:cone': ('#4a4844', .9, 0, 1, 1, None),
    'plain:white': ('#eee9da', .6, 0, 1, 1, None),
    'plain:paper': ('#ded3b4', .9, 0, 1, 1, None),
    'plain:redcable': ('#a82a1f', .6, 0, 1, 1, None),
    'plain:rope': ('#b6a37a', .95, 0, 1, 1, None),
    'plain:battery': ('#2c2f33', .45, 0, 1, 1, None),
    'plain:batterytop': ('#d9d4c4', .5, 0, 1, 1, None),
    'plain:warning': ('#d8a628', .6, 0, 1, 1, None),
    'emissive:status': ('#ff4a22', .4, 0, 1, 1, None),
}


def lin(h):
    def c(v):
        v /= 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(c(int(h[i:i + 2], 16)) for i in (1, 3, 5))


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    hexc, rough, metal = MATS[name][:3]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if name.startswith('emissive'):
        b.inputs['Emission Color'].default_value = (*lin(hexc), 1)
        b.inputs['Emission Strength'].default_value = 1
    return m


class Node:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.bm.loops.layers.uv.verify()
        self.mats = []

    def slot(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)


nodes = []
cur = None


def node(name):
    global cur
    cur = Node(name)
    nodes.append(cur)
    return cur


def TR(loc=(0, 0, 0), rot=(0, 0, 0)):
    return Matrix.Translation(Vector(loc)) @ Euler([math.radians(a) for a in rot], 'XYZ').to_matrix().to_4x4()


G = [Matrix.Identity(4)]   # transform stack, so sub-assemblies can be placed as a whole


class at:
    def __init__(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
        self.m = TR(loc, rot) @ Matrix.Scale(scale, 4)

    def __enter__(self):
        G.append(G[-1] @ self.m)

    def __exit__(self, *a):
        G.pop()


def emit(bm, M, mat, grain=None):
    """Box-projects UVs in the part's own frame, then moves the part into the current node."""
    _, _, _, tu, tv, tex_axis = MATS[mat]
    bm.normal_update()
    uv = bm.loops.layers.uv.verify()
    if grain == 'long':
        lo = [min(v.co[i] for v in bm.verts) for i in range(3)]
        hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
        grain = max(range(3), key=lambda i: hi[i] - lo[i])
    ou, ov = rnd.random(), rnd.random()
    idx = cur.slot(mat)
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != ax]
        if tex_axis and grain is not None:
            if (tex_axis == 'u' and b == grain) or (tex_axis == 'v' and a == grain):
                a, b = b, a
        for l in f.loops:
            l[uv].uv = (l.vert.co[a] / tu + ou, l.vert.co[b] / tv + ov)
        f.material_index = idx
        f.smooth = True
    bmesh.ops.transform(bm, matrix=G[-1] @ M, verts=bm.verts)
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    cur.bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bm.free()


def box(x, y, z0, w, d, h, mat, bevel=.006, rot=(0, 0, 0), seg=2, grain='long', pivot=None):
    """Box with its centre at x, y and its underside at z0 (before rotation about its centre or pivot)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(w, d, h) * .45), offset_type='OFFSET',
                        segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    c = Vector((x, y, z0 + h / 2))
    if pivot is None:
        M = TR(c, rot)
    else:
        p = Vector(pivot)
        M = TR(p, rot) @ Matrix.Translation(c - p)
    emit(bm, M, mat, grain)


def cyl(x, y, z0, r, h, mat, seg=14, r2=None, rot=(0, 0, 0), bevel=0, grain=None):
    """Cylinder or cone standing on z0; rot turns it about its centre."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bevel > 0:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, offset_type='OFFSET', segments=2, profile=.5, affect='EDGES')
    emit(bm, TR((x, y, z0 + h / 2), rot), mat, grain)


def tube(p1, p2, r, mat, seg=10, r2=None, bevel=0):
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    if bevel > 0:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, offset_type='OFFSET', segments=2, profile=.5, affect='EDGES')
    M = Matrix.Translation((p1 + p2) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    emit(bm, M, mat, 2)


def lathe(profile, mat, seg=20, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Revolves (radius, z) points about Z, listed bottom to top."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    emit(bm, TR(loc, rot), mat, None)


def cable(points, r, mat, res=6):
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 1
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new('c', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    emit(bm, Matrix.Identity(4), mat, None)


def sheet(fn, nu, nv, mat, thickness=.006):
    """Two-sided surface from fn(u, v) -> point, u and v in 0..1."""
    bm = bmesh.new()
    P = [[bm.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]))
    bm.normal_update()
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thickness)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    emit(bm, Matrix.Identity(4), mat, None)


# ---------------------------------------------------------------- scene, baking, export

def finish(name):
    """Turns the nodes into objects, bakes AO to vertex colours and writes the GLB."""
    scene = bpy.context.scene
    objs = []
    for n in nodes:
        me = bpy.data.meshes.new(n.name)
        bmesh.ops.remove_doubles(n.bm, verts=n.bm.verts[:], dist=1e-5)
        n.bm.to_mesh(me)
        n.bm.free()
        for m in n.mats:
            me.materials.append(material(m))
        me.set_sharp_from_angle(angle=math.radians(46))
        ob = bpy.data.objects.new(n.name, me)
        scene.collection.objects.link(ob)
        mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        mod.weight = 80
        me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        objs.append(ob)
    nodes.clear()
    # A floor so undersides and feet darken where they meet the ground.
    fm = bpy.data.meshes.new('floor')
    fb = bmesh.new()
    bmesh.ops.create_grid(fb, x_segments=1, y_segments=1, size=30)
    fb.to_mesh(fm)
    fb.free()
    floor = bpy.data.objects.new('floor', fm)
    scene.collection.objects.link(floor)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.device = 'CPU'
    if scene.world is None:
        scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 1.2
    for ob in objs:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        ob.data.color_attributes.active_color = ob.data.color_attributes['Col']
        try:
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        except Exception as e:
            print('AO bake failed for', ob.name, e)
            for d in ob.data.color_attributes['Col'].data:
                d.color = (1, 1, 1, 1)
        # Soften: full black corners read as dirt, not shade.
        for d in ob.data.color_attributes['Col'].data:
            v = .45 + .55 * min(1, d.color[0] * 1.15)
            d.color = (v, v, v, 1)
    bpy.data.objects.remove(floor)
    bpy.ops.object.select_all(action='SELECT')
    out = os.path.join(ROOT, name)
    os.makedirs(out, exist_ok=True)
    tris = sum(len(p.vertices) - 2 for ob in objs for p in ob.data.polygons)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), export_format='GLB', export_apply=True,
                              export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True,
                              export_cameras=False, export_lights=False, export_animations=False)
    print('BUILT', name, tris, 'triangles', len(objs), 'nodes')
    for ob in objs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)


# ---------------------------------------------------------------- world items

def locker():
    node('locker')
    box(0, .01, 0, .96, .45, .08, 'plain:darksteel', .004)
    box(0, .01, .08, 1.0, .49, 1.80, 'paintmetal:locker', .008)
    box(0, .01, 1.875, 1.0, .5, .035, 'paintmetal:locker', .006)
    for i in (-1, 1):
        cx = i * .25
        box(cx, -.243, .105, .478, .02, 1.75, 'paintmetal:lockerdoor', .006)
        for z0 in (.22, 1.5):                       # louvres
            box(cx, -.256, z0 - .03, .34, .006, .2, 'paintmetal:locker', .003)
            for k in range(5):
                box(cx, -.262, z0 + k * .034, .3, .014, .02, 'paintmetal:lockerdoor', .003, rot=(-32, 0, 0))
        hx = cx + .17
        box(hx, -.256, .92, .055, .008, .17, 'plain:steel', .003)
        box(hx, -.275, .96, .018, .02, .09, 'plain:steel', .006)
        for z in (.965, 1.035):
            box(hx, -.266, z, .014, .016, .012, 'plain:steel', .002)
        cyl(hx, -.262, .925, .011, .012, 'plain:brass', 10, rot=(90, 0, 0))
        box(cx, -.2545, 1.36, .1, .004, .045, 'plain:steel', .0015)
        box(cx, -.2575, 1.367, .086, .003, .031, 'plain:paper', 0)
        for z in (.25, .95, 1.65):                  # hinges
            cyl(cx - .236, -.257, z, .008, .07, 'plain:darksteel', 8)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * .45, .01 + sy * .2, -.0, .05, .05, .012, 'plain:rubber', .002)
    # Things left on top: a folded cloth and a small box.
    box(-.2, 0, 1.91, .32, .26, .05, 'fabric:blanket', .015, rot=(0, 0, 8))
    finish('locker')


def fridge():
    node('fridge')
    box(0, .045, .04, .81, .67, 1.81, 'paintmetal:fridge', .03, seg=3)
    box(0, -.292, .05, .79, .02, 1.79, 'plain:rubber', .004)
    box(0, -.335, .055, .81, .07, 1.2, 'paintmetal:fridge', .026, seg=3)
    box(0, -.335, 1.275, .81, .07, .57, 'paintmetal:fridge', .026, seg=3)
    for z0, z1 in ((.78, 1.18), (1.34, 1.62)):
        tube((-.33, -.4, z0), (-.33, -.4, z1), .012, 'plain:steel', 10, bevel=.004)
        for z in (z0 + .03, z1 - .03):
            tube((-.33, -.4, z), (-.33, -.365, z), .008, 'plain:steel', 8)
    box(.24, -.372, 1.73, .13, .004, .028, 'plain:steel', .0015)
    box(.12, -.3715, 1.02, .1, .002, .13, 'plain:paper', 0, rot=(0, 4, 0))
    box(.23, -.3715, .9, .075, .002, .075, 'plain:warning', 0, rot=(0, -7, 0))
    cyl(.12, -.373, 1.135, .012, .006, 'emissive:status', 10, rot=(90, 0, 0))
    for sx in (-1, 1):
        for sy in (-.22, .3):
            cyl(sx * .34, sy, 0, .025, .045, 'plain:black', 10)
    box(0, .385, .35, .7, .012, 1.3, 'plain:black', .003)          # condenser grid on the back
    for k in range(9):
        tube((-.33, .395, .42 + k * .14), (.33, .395, .42 + k * .14), .006, 'plain:darksteel', 6)
    box(0, .33, .06, .5, .1, .24, 'plain:black', .01)
    box(.1, 0, 1.85, .34, .25, .12, 'planks:raw', .004)              # a crate left on top
    finish('fridge')


def kitchen():
    node('kitchen')
    L, R = -1.68, 1.12          # base run; the cooker (a separate CC0 model) stands at x 1.12..1.68
    cx, w = (L + R) / 2, R - L
    box(cx, .06, 0, w - .02, .5, .1, 'plain:black', .003)
    box(cx, .035, .1, w, .59, .78, 'veneer:cabinet', .004)
    n = 4
    cw = w / n
    for k in range(n):
        x = L + cw * (k + .5)
        box(x, -.27, .12, cw - .012, .02, .58, 'veneer:door', .007, grain=2)
        box(x, -.27, .715, cw - .012, .02, .15, 'veneer:door', .007, grain=0)
        tube((x - .09, -.3, .79), (x + .09, -.3, .79), .007, 'plain:steel', 8)
        tube((x - .09, -.3, .64), (x + .09, -.3, .64), .007, 'plain:steel', 8)
        for dx in (-.08, .08):
            tube((x + dx, -.28, .79), (x + dx, -.3, .79), .005, 'plain:steel', 6)
            tube((x + dx, -.28, .64), (x + dx, -.3, .64), .005, 'plain:steel', 6)
    # Worktop in four pieces around the sink opening.
    sx, sw, sd, sy = L + cw * 1.5, .52, .4, -.02
    top = dict(mat='concrete:worktop', bevel=.008)
    y0, y1 = -.36, .34
    box((L - .01 + sx - sw / 2) / 2, (y0 + y1) / 2, .88, sx - sw / 2 - L + .01, y1 - y0, .04, **top)
    box((sx + sw / 2 + R) / 2, (y0 + y1) / 2, .88, R - sx - sw / 2, y1 - y0, .04, **top)
    box(sx, (y0 + sy - sd / 2) / 2, .88, sw, sy - sd / 2 - y0, .04, **top)
    box(sx, (y1 + sy + sd / 2) / 2, .88, sw, y1 - sy - sd / 2, .04, **top)
    box(sx, sy, .74, sw, sd, .012, 'plain:steel', .002)
    for dx, dy, bw, bd in ((-sw / 2, 0, .012, sd), (sw / 2, 0, .012, sd), (0, -sd / 2, sw, .012), (0, sd / 2, sw, .012)):
        box(sx + dx, sy + dy, .745, bw, bd, .18, 'plain:steel', .002)
    box(sx, sy, .917, sw + .05, sd + .05, .006, 'plain:steel', .002)
    box(sx, sy, .9, sw - .02, sd - .02, .03, 'plain:black', 0)         # dark water line inside the rim
    cyl(sx, sy, .752, .03, .004, 'plain:darksteel', 12)
    tube((sx, sy + .25, .92), (sx, sy + .25, 1.16), .013, 'plain:steel', 10)
    cable([(sx, sy + .25, 1.16), (sx, sy + .2, 1.22), (sx, sy + .1, 1.2), (sx, sy + .06, 1.13)], .011, 'plain:steel')
    for dx in (-.09, .09):
        cyl(sx + dx, sy + .25, .92, .02, .035, 'plain:steel', 10, bevel=.004)
        box(sx + dx, sy + .25, .955, .05, .014, .01, 'plain:steel', .003)
    box(0, .35, .92, 3.36, .02, .5, 'plaster:tile', .003)                 # splashback
    box(0, .19, 1.42, 3.36, .34, .68, 'veneer:cabinet', .004)             # wall cabinets
    for k in range(5):
        x = -1.68 + 3.36 / 5 * (k + .5)
        box(x, .01, 1.435, 3.36 / 5 - .012, .02, .65, 'veneer:door', .007, grain=2)
        tube((x + (.24 if k % 2 == 0 else -.24), -.02, 1.47), (x + (.24 if k % 2 == 0 else -.24), -.02, 1.6), .006, 'plain:steel', 8)
    box(1.4, .08, 1.3, .56, .52, .1, 'plain:steel', .01)                # extractor hood over the cooker
    box(1.4, -.175, 1.31, .5, .012, .05, 'plain:darksteel', .003)
    box(1.67, .035, .0, .02, .6, .9, 'veneer:cabinet', .003)               # end panel beside the cooker
    # A few things left on the worktop.
    box(-1.3, -.05, .92, .34, .24, .02, 'wood:frame', .005, rot=(0, 0, 12))
    cyl(-.1, .12, .92, .1, .13, 'plain:darksteel', 16, bevel=.008)
    cyl(-.1, .12, 1.05, .104, .012, 'plain:steel', 16)
    cyl(-.1, .12, 1.062, .015, .02, 'plain:black', 8)
    for a in (0, 180):
        with at((-.1, .12, 1.0), (0, 0, a)):
            box(.125, 0, 0, .04, .02, .012, 'plain:black', .003)
    cyl(.38, -.1, .92, .04, .09, 'plain:white', 12, bevel=.004)
    cyl(.52, .05, .92, .04, .09, 'paintmetal:teal', 12, bevel=.004)
    box(.8, .1, .92, .22, .3, .16, 'paintmetal:cream', .02)              # bread bin
    finish('kitchen')


def board():
    node('board')
    z0, h, w = .82, 1.2, 3.65
    box(0, .03, z0, w, .03, h, 'wood:dark', .003)
    box(0, .005, z0 + .06, w - .12, .02, h - .12, 'plaster:slate', 0)
    for z in (z0, z0 + h - .06):
        box(0, -.005, z, w, .05, .06, 'wood:frame', .008, grain=0)
    for x in (-w / 2 + .03, w / 2 - .03):
        box(x, -.005, z0 + .06, .06, .05, h - .12, 'wood:frame', .008, grain=2)
    box(0, -.055, z0 - .005, w - .3, .09, .022, 'wood:frame', .005, grain=0)
    box(0, -.097, z0 - .005, w - .3, .012, .045, 'wood:frame', .004, grain=0)
    for x, c in ((-.9, 'plain:white'), (-.78, 'plain:white'), (.35, 'plain:warning')):
        cyl(x, -.06, z0 + .023 - .035, .006, .07, c, 8, rot=(0, 90, 20))
    box(1.05, -.055, z0 + .017, .13, .05, .03, 'fabric:tolex', .006)
    box(1.05, -.055, z0 + .047, .13, .05, .012, 'wood:frame', .003)
    # Faint chalk lines and pinned sheets so the slate does not read as a blank panel.
    for j in range(4):
        for i in range(5):
            if (i + j) % 4 == 3:
                continue
            box(-1.35 + i * .31 + (j % 2) * .06, -.006, z0 + h - .25 - j * .13, .16 + ((i * 3 + j) % 3) * .05, .002, .012, 'plain:white', 0)
    box(.95, -.008, z0 + .45, .3, .002, .4, 'plain:paper', 0, rot=(0, 3, 0))
    box(1.33, -.008, z0 + .5, .21, .002, .3, 'plain:paper', 0, rot=(0, -4, 0))
    # Roll-up map case above the board.
    cyl(-.3, -.03, z0 + h + .005 - 1.0 + .032, .032, 2.0, 'paintmetal:olive', 12, rot=(0, 90, 0), bevel=.004)
    for x in (-1.2, .6):
        box(x, .0, z0 + h - .02, .03, .07, .06, 'plain:darksteel', .003)
    tube((-.3, -.03, z0 + h - .02), (-.3, -.03, z0 + h - .16), .002, 'plain:rope', 5)
    cyl(-.3, -.03, z0 + h - .18, .012, .012, 'plain:brass', 10, rot=(90, 0, 0))
    finish('board')


def bunk():
    node('bunk')
    F = 'paintmetal:frame'
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube((sx * 1.02, sy * .44, .02), (sx * 1.02, sy * .44, 1.97), .022, F, 10, bevel=.006)
            cyl(sx * 1.02, sy * .44, 0, .026, .03, 'plain:rubber', 10)
        for z in (.3, .72, 1.38, 1.8):
            tube((sx * 1.02, -.44, z), (sx * 1.02, .44, z), .016, F, 8)
        for z0, z1 in ((.3, .72), (1.38, 1.8)):
            for y in (-.22, 0, .22):
                tube((sx * 1.02, y, z0), (sx * 1.02, y, z1), .008, F, 6)
    for z in (.36, 1.44):
        for sy in (-1, 1):
            box(0, sy * .44, z - .03, 2.02, .025, .06, F, .006)
        box(0, 0, z - .005, 2.0, .86, .012, 'plain:darksteel', .002)
        box(0, 0, z + .008, 1.96, .84, .15, 'fabric:mattress', .045, seg=3)
        box(-.74, 0, z + .15, .44, .62, .11, 'fabric:pillow', .05, seg=3, rot=(0, 0, 4 if z < 1 else -6))
    box(.3, 0, .512, 1.2, .87, .03, 'fabric:blanket', .012)
    box(.3, -.432, .4, 1.2, .012, .13, 'fabric:blanket', .005)        # blanket edge hanging over the rail
    box(.62, .05, 1.598, .5, .62, .09, 'fabric:wool', .03, seg=3, rot=(0, 0, 7))
    tube((-.5, .44, 1.72), (1.02, .44, 1.72), .014, F, 8)             # guard rails of the top bunk
    tube((-.2, -.44, 1.72), (-1.02, -.44, 1.72), .014, F, 8)
    tube((-.2, -.44, 1.72), (-.2, -.44, 1.44), .014, F, 8)
    for x in (.45, .78):                                              # ladder
        tube((x, -.475, .02), (x, -.475, 1.74), .014, F, 8)
        tube((x, -.475, 1.74), (x, -.44, 1.74), .014, F, 8)
    for z in (.28, .58, .88, 1.18, 1.48):
        tube((.45, -.475, z), (.78, -.475, z), .011, F, 8)
    finish('bunk')


def tripod():
    node('tripod')
    S, D = 'plain:darksteel', 'plain:black'
    hub = 1.02
    cyl(0, 0, hub - .04, .05, .09, D, 14, bevel=.008)
    for k in range(3):
        a = math.radians(90 + k * 120)
        c, s = math.cos(a), math.sin(a)
        top, foot = Vector((c * .045, s * .045, hub)), Vector((c * .47, s * .47, .015))
        mid = top.lerp(foot, .55)
        tube(top, mid, .017, S, 10)
        tube(mid, foot, .011, 'plain:steel', 8)
        tube(mid - (foot - top).normalized() * .04, mid + (foot - top).normalized() * .03, .022, D, 10, bevel=.004)
        cyl(foot.x, foot.y, 0, .022, .03, 'plain:rubber', 10, bevel=.005)
        tube(top.lerp(foot, .42), (0, 0, .62), .006, 'plain:steel', 6)
    cyl(0, 0, .6, .028, .04, D, 12)
    tube((0, 0, .6), (0, 0, 1.26), .016, 'plain:steel', 10)
    cyl(0, 0, 1.26, .042, .05, D, 14, bevel=.006)
    box(0, 0, 1.31, .075, .1, .045, D, .008)
    box(0, 0, 1.355, .1, .15, .014, S, .004)
    tube((.035, .03, 1.33), (.2, .3, 1.2), .007, 'plain:steel', 8)
    tube((.2, .3, 1.2), (.26, .4, 1.155), .014, 'plain:rubber', 10, bevel=.004)
    cyl(-.048, 0, 1.333, .016, .02, D, 10, rot=(0, 90, 0))
    finish('tripod')


def plinth():
    node('plinth')
    P = 'plaster:plinth'
    box(0, 0, 0, 1.18, 1.18, .12, P, .012)
    box(0, 0, .12, 1.02, 1.02, .85, P, .01)
    box(0, 0, .97, 1.08, 1.08, .035, P, .008)
    box(0, 0, 1.005, 1.18, 1.18, .115, P, .014)
    box(0, -.513, .68, .24, .006, .09, 'plain:brass', .002)
    box(0, -.517, .7, .2, .002, .05, 'plain:paper', 0)
    for sx in (-1, 1):
        cyl(sx * .105, -.517, .72, .004, .004, 'plain:darksteel', 6, rot=(90, 0, 0))
    finish('plinth')


def block():
    node('block')
    box(0, 0, 0, .7, .7, .7, 'fabric:foam', .07, seg=3)
    box(0, 0, .338, .706, .706, .024, 'fabric:piping', .008)
    box(0, 0, .0, .024, .706, .703, 'fabric:piping', .008)
    box(.2, -.353, .12, .16, .004, .1, 'plain:white', .001)          # care label
    finish('block')


def speaker_cabinet(w=.56, d=.52, h=1.22):
    """PA cabinet standing on z 0 with its front on -Y; reused by the noise jammer."""
    box(0, 0, .03, w, d, h, 'fabric:tolex', .022, seg=3)
    fy = -d / 2
    box(0, fy - .001, .07, w - .07, .012, h - .08, 'plain:black', .004)
    for sx in (-1, 1):
        box(sx * (w / 2 - .03), fy - .008, .06, .022, .016, h - .06, 'plain:darksteel', .004)
    for z in (.05, h + .0):
        box(0, fy - .008, z, w - .04, .016, .022, 'plain:darksteel', .004)
    for z, r in ((.03 + h * .26, w * .34), (.03 + h * .6, w * .34)):
        with at((0, fy - .008, z), (90, 0, 0)):
            lathe([(r, 0), (r, .012), (r * .93, .016), (r * .86, .008), (r * .8, .012), (r * .3, -.045), (r * .28, -.04), (r * .14, -.022), (0, -.018)], 'plain:cone', 22)
            lathe([(r * 1.07, 0), (r * 1.07, .014), (r, .014), (r, 0)], 'plain:darksteel', 22)
            for k in range(6):
                a = math.radians(k * 60 + 30)
                cyl(r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), .012, .007, .005, 'plain:steel', 6)
    with at((0, fy - .008, .03 + h * .87), (90, 0, 0)):       # horn
        box(0, 0, 0, w * .62, h * .11, .012, 'plain:darksteel', .004)
        lathe([(w * .05, -.06), (w * .09, -.03), (w * .2, -.004), (w * .22, .008)], 'plain:black', 16)
    for sx in (-1, 1):
        cyl(sx * w * .26, fy - .006, .1, .035, .012, 'plain:darksteel', 12, rot=(90, 0, 0))
        cyl(sx * w * .26, fy - .008, .1, .028, .012, 'plain:black', 12, rot=(90, 0, 0))
        box(sx * (w / 2 + .002), 0, .03 + h * .62, .008, .2, .12, 'plain:darksteel', .003)
        tube((sx * (w / 2 + .012), -.07, .03 + h * .67), (sx * (w / 2 + .012), .07, .03 + h * .67), .009, 'plain:steel', 8)
        for sy in (-1, 1):
            for z in (.03, .03 + h):
                box(sx * (w / 2 - .022), sy * (d / 2 - .022), z - .028 if z > 1e-3 + .03 else z - .002, .05, .05, .03, 'plain:steel', .012)
            cyl(sx * (w / 2 - .07), sy * (d / 2 - .07), 0, .028, .032, 'plain:rubber', 10)
    box(0, d / 2 + .002, .2, w * .5, .008, .2, 'plain:darksteel', .003)
    for dx in (-.06, .06):
        cyl(dx, d / 2 + .008, .3, .014, .01, 'plain:steel', 10, rot=(90, 0, 0))
    cyl(0, 0, .03 + h, .03, .006, 'plain:darksteel', 12)
    box(w * .26, fy - .009, .03 + h * .955, .1, .004, .022, 'plain:steel', .0015)


def speaker():
    node('speaker')
    speaker_cabinet()
    finish('speaker')


def cylinder():
    node('cylinder')
    r = .125
    lathe([(r * .92, 0), (r * .96, .0), (r * .96, .05), (r * .9, .05)], 'plain:darksteel', 20)
    body = [(0, .03), (r * .7, .032), (r * .93, .05), (r, .09), (r, .82)]
    lathe(body, 'paintmetal:teal', 20)
    lathe([(r, .82), (r, .9), (r * .97, .94), (r * .86, .99), (r * .66, 1.03), (r * .42, 1.055), (.04, 1.065)], 'paintmetal:cream', 20)
    lathe([(.04, 1.065), (.04, 1.09), (.03, 1.095), (.026, 1.11)], 'plain:darksteel', 14)
    cyl(0, 0, 1.11, .021, .07, 'plain:brass', 10, bevel=.003)
    tube((0, 0, 1.145), (.06, 0, 1.145), .013, 'plain:brass', 8, bevel=.003)
    tube((0, 0, 1.18), (0, 0, 1.2), .008, 'plain:brass', 8)
    cyl(0, 0, 1.2, .042, .012, 'paintmetal:red', 8, bevel=.003)
    # Guard collar around the valve, open at the front.
    for k in range(3):
        a = math.radians(90 + k * 120)
        tube((r * .62 * math.cos(a), r * .62 * math.sin(a), 1.03), (r * .62 * math.cos(a), r * .62 * math.sin(a), 1.2), .007, 'plain:darksteel', 6)
    lathe([(r * .66, 1.19), (r * .72, 1.2), (r * .72, 1.235), (r * .66, 1.245), (r * .6, 1.235), (r * .6, 1.2), (r * .66, 1.19)], 'plain:darksteel', 20)
    lathe([(r * 1.012, .55), (r * 1.012, .68)], 'plain:white', 20)                    # label band
    box(0, -r * 1.02, .58, .07, .003, .07, 'plain:warning', 0, rot=(0, 45, 0))
    # A second, smaller bottle leaning against the first, so the pair fills the catalogue footprint.
    finish('cylinder')


# ---------------------------------------------------------------- structure parts

def pallet(w=1.2, d=.8, tint=('planks:raw', 'planks:grey')):
    """EUR pallet lying flat with its underside on z 0, centred."""
    T = .022
    for k, y in enumerate((-d / 2 + .0725, 0, d / 2 - .0725)):            # bottom boards
        box(0, y, 0, w, .1 if k == 1 else .145, T, tint[k % 2], .003, rot=(0, 0, rnd.uniform(-.6, .6)))
    for x in (-w / 2 + .0725, 0, w / 2 - .0725):
        for y in (-d / 2 + .05, 0, d / 2 - .05):
            box(x, y, T, .145, .1, .078, 'planks:dark', .004, grain=2)
        box(x, 0, T + .078, .145, d, T, tint[1], .003)                    # stringers
    ys = [-d / 2 + .0725, -d / 4 + .02, 0, d / 4 - .02, d / 2 - .0725]
    for k, y in enumerate(ys):                                              # deck
        box(rnd.uniform(-.006, .006), y, T * 2 + .078, w, .145 if k % 2 == 0 else .1, T, tint[(k + 1) % 2], .003,
            rot=(0, 0, rnd.uniform(-.5, .5)))
        for x in (-w / 2 + .0725, 0, w / 2 - .0725):
            cyl(x + .03, y, T * 3 + .078, .004, .002, 'plain:darksteel', 6)
            cyl(x - .03, y, T * 3 + .078, .004, .002, 'plain:darksteel', 6)


def barricade():
    # Stage 0: the timber frame everything leans on.
    node('00_frame')
    for x in (-.78, .05, .85):
        box(x, .12, 0, .07, .045, 1.22 + rnd.uniform(-.05, .06), 'planks:dark', .004, rot=(4, 0, rnd.uniform(-2, 2)), pivot=(x, .12, 0))
        box(x, .33, -.02, .07, .045, 1.05, 'planks:raw', .004, rot=(-38, 0, 0), pivot=(x, .6, 0))
        box(x, .36, 0, .09, .62, .045, 'planks:grey', .004)
    box(.03, .17, .55, 1.9, .04, .09, 'planks:raw', .004, rot=(0, 2, 0))
    # Stage 1: two pallets on edge.
    node('01_pallets')
    with at((-.56, -.005, .4), (86, 0, 3)):
        pallet()
    with at((.6, -.03, .4), (82, 0, -4)):
        pallet(tint=('planks:grey', 'planks:dark'))
    # Stage 2: corrugated sheet leaning over the top half.
    node('02_sheet')
    with at((-.2, -.125, .62), (-7, 0, -4)):
        def wave(u, v):
            x = (u - .5) * 1.55
            return Vector((x, .012 * math.sin(u * 1.55 / .076 * 2 * math.pi) + .01 * math.sin(v * 3 + u * 2), v * .72))
        sheet(wave, 84, 3, 'paintmetal:sheet', .0025)
        for x in (-.6, -.1, .45):
            for z in (.1, .6):
                cyl(x, -.016, z, .012, .006, 'plain:darksteel', 8, rot=(90, 0, 0))
    # Stage 3: boards nailed across and a prop at the front.
    node('03_boards')
    for z, x, w, a, m in ((.2, .1, 2.2, 3, 'planks:raw'), (.58, -.15, 1.7, -6, 'planks:grey'), (1.08, .25, 1.85, 2.5, 'planks:dark'), (.86, .78, .9, -17, 'planks:raw')):
        y = -.19 if z > .55 else -.17
        box(x, y, z, w, .028, .12, m, .004, rot=(0, a, 0))
        for k in (-.42, 0, .42):
            cyl(x + k * w * math.cos(math.radians(a)), y - .016, z + .06 - k * w * math.sin(math.radians(a)), .006, .004, 'plain:darksteel', 6, rot=(90, 0, 0))
    box(-1.0, -.1, 0, .06, .06, 1.32, 'planks:dark', .005, rot=(0, -5, 0), pivot=(-1.0, -.1, 0))
    box(1.08, -.08, 0, .06, .06, 1.18, 'planks:raw', .005, rot=(0, 6, 0), pivot=(1.08, -.08, 0))
    cable([(-1.0, -.14, 1.0), (-.6, -.22, .92), (.2, -.24, 1.0), (1.05, -.14, .95)], .007, 'plain:rope')
    finish('barricade')


def shelter():
    # Lean-to: high open front (-Y, the camera side), low back, tarp over a pole frame.
    X, YF, YB, HF, HB = .98, -.72, .78, 1.62, .95
    pole = 'planks:dark'
    node('00_frame')
    for sx in (-1, 1):
        tube((sx * X, YF, 0), (sx * X * .985, YF, HF + .06), .032, pole, 10, r2=.027)
        tube((sx * X, YB, 0), (sx * X, YB, HB + .05), .03, pole, 10, r2=.026)
        tube((sx * X * .99, YF - .1, HF), (sx * X, YB + .1, HB), .026, 'planks:raw', 10)
        for p in ((sx * X * .99, YF, HF), (sx * X, YB, HB)):
            cyl(p[0], p[1], p[2] - .035, .04, .07, 'plain:rope', 10)
        tube((sx * X, YB, .12), (sx * X, YB - .7, HB * .93), .02, 'planks:raw', 8)
    tube((-X - .12, YF, HF + .012), (X + .12, YF, HF + .012), .028, 'planks:raw', 10)
    tube((-X - .1, YB, HB + .012), (X + .1, YB, HB + .012), .026, pole, 10)
    tube((0, YF - .06, HF + .03), (0, YB + .06, HB + .03), .022, 'planks:raw', 10)
    node('01_tarp')
    T = 'fabric:tarp'

    def roof(u, v):
        x = (u - .5) * (2 * X + .34)
        y = YF - .16 + v * (YB - YF + .3)
        z = HF + .05 + (HB - HF) * v
        sag = .085 * math.sin(math.pi * min(1, abs(u - .5) * 2)) ** 2 * math.sin(math.pi * v) ** .8
        edge = .1 * max(0, abs(u - .5) * 2 - .9) / .1
        wrinkle = .012 * math.sin(u * 23 + v * 5) * math.sin(v * 17)
        return Vector((x, y, z - sag - edge + wrinkle))
    sheet(roof, 28, 18, T, .005)

    def back(u, v):
        x = (u - .5) * (2 * X + .3)
        top = roof(u, 1)
        y = top.y + .02 + .1 * math.sin(math.pi * v) * (.6 + .4 * math.sin(u * 9)) + .08 * v
        return Vector((x, y, top.z * (1 - v) + .015 * v))
    sheet(back, 28, 8, T, .005)

    def side(u, v):                                  # half-width flap on the left end
        y = YB + .12 - u * .95
        zt = HB + (HF - HB) * (u * .95 / (YB - YF)) + .04
        return Vector((-X - .16 - .05 * math.sin(math.pi * v) * (1 + .4 * math.sin(u * 7)), y, zt * (1 - v) + .02 * v))
    sheet(side, 10, 8, T, .005)
    for sx in (-1, 1):                               # guy ropes and pegs at the front corners
        top, peg = Vector((sx * (X + .14), YF - .14, HF - .04)), Vector((sx * (X + .5), YF - .55, .0))
        tube(top, peg, .005, 'plain:rope', 5)
        tube(peg + Vector((0, 0, .14)), peg - Vector((sx * .03, .03, .02)), .012, pole, 6)
        for k in range(5):
            cyl(-X - .1 + (k + .5) * (2 * X + .2) / 5, YF - .15, HF + .052, .014, .004, 'plain:brass', 8)
    node('02_cot')
    cy, cz, L, W = .3, .36, 1.86, .62
    C = 'paintmetal:frame'
    for sy in (-1, 1):
        tube((-L / 2, cy + sy * W / 2, cz), (L / 2, cy + sy * W / 2, cz), .016, C, 8)
    for x in (-.62, 0, .62):
        tube((x, cy - W / 2, cz), (x, cy + W / 2 - .06, .01), .011, C, 6)
        tube((x, cy + W / 2, cz), (x, cy - W / 2 + .06, .01), .011, C, 6)

    def sling(u, v):
        return Vector(((u - .5) * L, cy + (v - .5) * W, cz + .012 - .03 * math.sin(math.pi * v) * (.6 + .4 * math.sin(math.pi * u))))
    sheet(sling, 10, 5, 'fabric:canvas', .006)
    box(-.62, cy, cz + .0, .4, .5, .09, 'fabric:pillow', .04, seg=3, rot=(0, 0, 5))
    box(.2, cy, cz - .005, 1.1, W + .05, .035, 'fabric:blanket', .014)
    box(.2, cy - W / 2 - .02, cz - .13, 1.1, .012, .15, 'fabric:blanket', .005)
    with at((.75, cy, cz + .14), (90, 0, 4)):                               # rolled sleeping bag at the foot end
        cyl(0, 0, -.26, .105, .52, 'fabric:bedroll', 16, bevel=.03)
        for z in (-.13, .13):
            cyl(0, 0, z - .012, .109, .024, 'plain:black', 16)
    finish('shelter')


def battery(x, y, z, rot=0):
    with at((x, y, z), (0, 0, rot)):
        box(0, 0, 0, .26, .17, .17, 'plain:battery', .012)
        box(0, 0, .17, .265, .175, .028, 'plain:batterytop', .008)
        for k in range(6):
            cyl(-.1 + k * .04, .04, .198, .012, .006, 'plain:warning', 8)
        for sx, m in ((-1, 'plain:redcable'), (1, 'plain:black')):
            cyl(sx * .095, -.045, .198, .011, .022, 'plain:steel', 8)
            box(sx * .095, -.045, .204, .034, .034, .012, m, .004)
        box(0, -.086, .05, .18, .003, .08, 'plain:warning', 0)
        cable([(-.12, 0, .19), (-.06, 0, .25), (.06, 0, .25), (.12, 0, .19)], .006, 'plain:black', 4)


def jammer():
    node('00_pallet')
    pallet()
    node('01_power')
    top = .166
    battery(-.36, -.2, top, 8)
    battery(-.38, .04, top, -5)
    box(-.36, .28, top, .34, .2, .15, 'paintmetal:olive', .012)                # amplifier
    box(-.36, .177, top + .015, .31, .006, .12, 'plain:black', .003)
    for k in range(4):
        cyl(-.47 + k * .07, .17, top + .05, .013, .014, 'plain:steel', 10, rot=(90, 0, 0))
    box(-.3, .172, top + .09, .12, .004, .04, 'plain:paper', .001)
    for k in range(6):
        box(-.46 + k * .04, .28, top + .15, .02, .14, .004, 'plain:black', 0)
    node('02_speakers')
    with at((.3, .06, top), (0, 0, -8), .78):
        speaker_cabinet()
    with at((.27, .05, top + .975), (0, 0, 6)):
        with at(scale=.6):
            speaker_cabinet(.56, .5, .5)
    node('03_mast')
    mx, my = -.08, .3
    box(mx, my, top, .16, .16, .012, 'plain:darksteel', .003)
    tube((mx, my, top), (mx, my, 1.5), .021, 'plain:steel', 10)
    tube((mx, my, 1.45), (mx, my, 2.32), .014, 'plain:steel', 8)
    cyl(mx, my, 1.44, .026, .07, 'plain:darksteel', 10, bevel=.004)
    for z, l in ((2.25, .5), (2.08, .7), (1.9, .9)):                            # antenna elements
        tube((mx - l / 2, my, z), (mx + l / 2, my, z), .006, 'plain:steel', 6)
        cyl(mx, my, z - .015, .02, .03, 'plain:black', 8)
    lathe([(.03, 1.6), (.045, 1.62), (.045, 1.74), (.03, 1.76)], 'plain:black', 12, loc=(mx, my, 0))   # loading coil
    for ex, ey in ((-.58, -.38), (.58, -.38), (.58, .38)):                       # guy wires
        tube((mx, my, 1.42), (ex, ey, top), .0035, 'plain:darksteel', 5)
        cyl(ex, ey, top, .012, .02, 'plain:darksteel', 6)
    box(mx, my - .03, 1.2, .1, .06, .14, 'paintmetal:olive', .008)              # status box on the mast
    node('04_cables')
    cable([(-.455, -.245, top + .2), (-.5, -.1, top + .3), (-.47, .1, top + .26), (-.46, .2, top + .13)], .008, 'plain:redcable')
    cable([(-.265, -.245, top + .2), (-.2, -.1, top + .05), (-.22, .12, top + .04), (-.26, .2, top + .08)], .008, 'plain:black')
    cable([(-.2, .34, top + .06), (-.02, .42, top + .02), (.2, .36, top + .03), (.3, .28, top + .2)], .008, 'plain:black')
    cable([(-.3, .38, top + .1), (-.14, .4, top + .03), (mx - .02, my + .03, top + .3), (mx + .025, my + .02, .8), (mx - .02, my - .025, 1.15)], .006, 'plain:black')
    cable([(.3, .2, top + .9), (.2, .3, 1.3), (mx + .03, my, 1.42)], .006, 'plain:black')
    cable([(-.6, -.2, .03), (-.75, -.35, .012), (-.9, -.2, .012), (-1.0, -.4, .012)], .008, 'plain:black')
    node('05_light')
    cyl(mx, my - .064, 1.285, .016, .012, 'plain:darksteel', 10, rot=(90, 0, 0))
    lathe([(.013, 0), (.013, .008), (.009, .016), (0, .019)], 'emissive:status', 10, loc=(mx, my - .07, 1.291), rot=(90, 0, 0))
    lathe([(.011, 0), (.011, .006), (0, .012)], 'emissive:status', 8, loc=(.215, -.118, top + .975 + .27), rot=(90, 0, 0))
    finish('jammer')


BUILD = dict(locker=locker, fridge=fridge, kitchen=kitchen, board=board, bunk=bunk, tripod=tripod, plinth=plinth,
             block=block, speaker=speaker, cylinder=cylinder, barricade=barricade, shelter=shelter, jammer=jammer)

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in (argv or BUILD):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        rnd.seed(hash(name) % 1000 if False else sum(map(ord, name)))
        BUILD[name]()
