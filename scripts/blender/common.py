# Shared helpers for the Backpunk character scripts (hazmat.py, creature.py).
# Run inside Blender 5.x:  Blender -b --factory-startup --python scripts/blender/hazmat.py
#
# Everything is authored in the game's axes (x = character's left, y = up, z = forward, metres)
# and converted at the mesh boundary, so numbers here match src/visuals/people.js.
#
# Pipeline: closed primitive shells -> voxel union (high poly) -> procedural folds, seams and
# vertex colour -> decimated low poly -> one UV atlas -> Cycles bake (normal, AO, colour,
# roughness/metal) -> armature with axis-aligned bones -> sampled actions -> GLB.
import bpy, math, os, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

T0 = time.time()
def log(*a):
    print('[%6.1fs]' % (time.time() - T0), *a, flush=True)

def to_bl(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def to_game(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def gauss(x):
    return np.exp(-np.asarray(x, float) ** 2)

def folds(phase):
    """Cloth-like ridges: rounded tops, sharp valleys."""
    return np.abs(np.sin(np.asarray(phase) / 2)) ** .8 - .62

# ---------------------------------------------------------------- noise
def _hash(i, j, k, seed):
    h = (i * 374761393 + j * 668265263 + k * 1274126177 + seed * 974711) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1103515245) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0
def vnoise(p, seed=0):
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out
def fbm(p, octaves=4, seed=0):
    p = np.asarray(p, float)
    out, amp, tot = 0, 1.0, 0
    for o in range(octaves):
        out = out + amp * vnoise(p * 2 ** o, seed + o * 17)
        tot += amp
        amp *= .5
    return out / tot

# ---------------------------------------------------------------- primitives (closed shells)
def catmull(rows, k):
    """Resample rows (N x C) with a Catmull-Rom spline, k samples per span."""
    rows = np.asarray(rows, float)
    if k <= 1 or len(rows) < 3:
        return rows
    p = np.vstack([2 * rows[0] - rows[1], rows, 2 * rows[-1] - rows[-2]])
    out = []
    for i in range(len(rows) - 1):
        p0, p1, p2, p3 = p[i], p[i + 1], p[i + 2], p[i + 3]
        for j in range(k):
            t = j / k
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(rows[-1])
    return np.array(out)

class Shape:
    """A bag of closed shells; the voxel remesh unions them."""
    def __init__(self):
        self.v, self.f, self.n = [], [], 0
    def add(self, verts, faces):
        verts = np.asarray(verts, float).reshape(-1, 3)
        self.v.append(verts)
        self.f += [tuple(int(i) + self.n for i in f) for f in faces]
        self.n += len(verts)
        return self
    def verts(self):
        return np.vstack(self.v)
    def mirrored(self):
        s = Shape()
        v = self.verts().copy()
        v[:, 0] *= -1
        s.add(v, [f[::-1] for f in self.f])
        return s
    def merge(self, other):
        return self.add(other.verts(), other.f)

    def tube(self, pts, radii, ref=(0, 0, 1), seg=28, sub=1, closed=False):
        """Loft ellipses along a polyline. radii: per point (side, along-ref) or a scalar."""
        pts = np.asarray(pts, float)
        radii = np.asarray(radii, float)
        if radii.ndim == 0:
            radii = np.full((len(pts), 2), float(radii))
        elif radii.ndim == 1:
            radii = np.stack([radii, radii], 1)
        rows = catmull(np.hstack([pts, radii]), sub) if not closed else np.hstack([pts, radii])
        pts, radii = rows[:, :3], rows[:, 3:]
        K = len(pts)
        if closed:
            t = unit(np.roll(pts, -1, 0) - np.roll(pts, 1, 0))
        else:
            t = unit(np.gradient(pts, axis=0))
        ref = np.asarray(ref, float)
        if ref.ndim == 2:                                   # one reference direction per point
            n = ref - (t * ref).sum(1, keepdims=True) * t
        else:
            n = ref[None] - (t @ ref)[:, None] * t
            bad = np.linalg.norm(n, axis=1) < 1e-4
            if bad.any():
                alt = np.array([1., 0, 0]) if abs(ref[0]) < .9 else np.array([0, 1., 0])
                n[bad] = alt[None] - (t[bad] @ alt)[:, None] * t[bad]
        n = unit(n)
        b = np.cross(t, n)
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        ring = pts[:, None, :] + radii[:, 0, None, None] * np.cos(a)[None, :, None] * b[:, None, :] \
            + radii[:, 1, None, None] * np.sin(a)[None, :, None] * n[:, None, :]
        verts = ring.reshape(-1, 3)
        faces = []
        rings = K if closed else K - 1
        for i in range(rings):
            i2 = (i + 1) % K
            for j in range(seg):
                j2 = (j + 1) % seg
                faces.append((i * seg + j, i * seg + j2, i2 * seg + j2, i2 * seg + j))
        if not closed:
            verts = np.vstack([verts, pts[0], pts[-1]])
            c0, c1 = K * seg, K * seg + 1
            for j in range(seg):
                j2 = (j + 1) % seg
                faces.append((c0, j2, j))
                faces.append((c1, (K - 1) * seg + j, (K - 1) * seg + j2))
        return self.add(verts, faces)

    def ellipsoid(self, c, r, rot=None, seg=24, rings=14):
        r = np.broadcast_to(np.asarray(r, float), (3,))
        verts, faces = [[0, 1, 0]], []
        for i in range(1, rings):
            ph = np.pi * i / rings
            for j in range(seg):
                th = 2 * np.pi * j / seg
                verts.append([np.sin(ph) * np.cos(th), np.cos(ph), np.sin(ph) * np.sin(th)])
        verts.append([0, -1, 0])
        last = len(verts) - 1
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((0, 1 + j2, 1 + j))
            faces.append((last, 1 + (rings - 2) * seg + j, 1 + (rings - 2) * seg + j2))
        for i in range(rings - 2):
            for j in range(seg):
                j2 = (j + 1) % seg
                faces.append((1 + i * seg + j, 1 + i * seg + j2, 1 + (i + 1) * seg + j2, 1 + (i + 1) * seg + j))
        v = np.array(verts) * r
        if rot is not None:
            v = v @ np.asarray(rot3(rot)).T
        return self.add(v + np.asarray(c, float), faces)

    def box(self, c, size, rot=None):
        s = np.asarray(size, float) / 2
        v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * s
        if rot is not None:
            v = v @ np.asarray(rot3(rot)).T
        f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        return self.add(v + np.asarray(c, float), f)

    def cyl(self, p0, p1, r0, r1=None, seg=24, ref=(0, 0, 1)):
        r1 = r0 if r1 is None else r1
        return self.tube([p0, p1], [r0, r1], ref=ref, seg=seg)

def rot3(e):
    """Game-convention Euler (XYZ intrinsic, as three.js) or a 3x3 matrix -> 3x3 numpy."""
    e = np.asarray(e, float)
    if e.shape == (3, 3):
        return e
    return np.array(equat(e).to_matrix())

# ---------------------------------------------------------------- Blender mesh plumbing
def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob
def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_bl(verts).tolist(), [], [tuple(f) for f in faces])
    me.update()
    return link(bpy.data.objects.new(name, me))
def evaluated_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    return bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
def swap_mesh(ob, me):
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
def voxel(shape, name, size, smooth=6, factor=.5):
    """Union the shells of a Shape into one watertight high-poly surface."""
    ob = mesh_object(name, shape.verts(), shape.f)
    m = ob.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = size
    m.adaptivity = 0
    m.use_smooth_shade = True
    if smooth:
        s = ob.modifiers.new('smooth', 'SMOOTH')
        s.factor = factor
        s.iterations = smooth
    swap_mesh(ob, evaluated_mesh(ob))
    ob.data.shade_smooth()
    return ob
def get_v(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', a)
    return to_game(a.reshape(-1, 3))
def set_v(me, v):
    me.vertices.foreach_set('co', to_bl(v).ravel())
    me.update()
def get_n(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertex_normals.foreach_get('vector', a)
    return to_game(a.reshape(-1, 3))
def get_tris(me):
    me.calc_loop_triangles()
    a = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', a)
    return a.reshape(-1, 3)
def set_attr(me, name, rgb):
    """Per-vertex colour attribute (linear), read by the bake shader."""
    rgb = np.asarray(rgb, float)
    if rgb.ndim == 1:
        rgb = np.broadcast_to(rgb, (len(me.vertices), 3))
    at = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.hstack([rgb, np.ones((len(rgb), 1))]).ravel())
def decimated(ob, tris):
    """Low-poly copy of a high-poly object: (verts, triangles)."""
    cur = len(get_tris(ob.data))
    m = ob.modifiers.new('dec', 'DECIMATE')
    m.ratio = min(1, tris / cur)
    m.use_collapse_triangulate = True
    me = evaluated_mesh(ob)
    ob.modifiers.clear()
    v, t = get_v(me), get_tris(me)
    bpy.data.meshes.remove(me)
    return v, t
def select_only(obs, active=None):
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or obs[0]

# ---------------------------------------------------------------- skinning
class Chain:
    """A run of bones. Vertices get a soft share of the chain by distance, then blend along it."""
    def __init__(self, bones, pts, radius, blend=.07, scale=(1, 1, 1), side=0, beta=3.0):
        self.bones, self.pts = bones, np.asarray(pts, float)
        self.radius, self.blend, self.scale, self.side, self.beta = radius, blend, np.asarray(scale, float), side, beta
        seg = np.linalg.norm(np.diff(self.pts, axis=0), axis=1)
        self.cum = np.concatenate([[0], np.cumsum(seg)])
    def coords(self, P):
        """Closest point on the polyline: normalised distance and arc length."""
        P = np.asarray(P, float)
        best_d = np.full(len(P), 1e9)
        best_s = np.zeros(len(P))
        for i in range(len(self.pts) - 1):
            a, b = self.pts[i] * self.scale, self.pts[i + 1] * self.scale
            ab = b - a
            u = np.clip(((P * self.scale - a) @ ab) / (ab @ ab), 0, 1)
            d = np.linalg.norm(P * self.scale - (a + u[:, None] * ab), axis=1)
            better = d < best_d
            best_d = np.where(better, d, best_d)
            best_s = np.where(better, self.cum[i] + u * (self.cum[i + 1] - self.cum[i]), best_s)
        return best_d / self.radius, best_s
    def share(self, P):
        dn, s = self.coords(P)
        c = np.exp(-self.beta * dn * dn)
        if self.side:
            c = c * smoothstep(-.02, .02, P[:, 0] * self.side)
        return c, s
    def along(self, s):
        """Blend between consecutive bones around each joint."""
        n = len(self.bones)
        w = np.zeros((len(s), n))
        blend = self.blend if isinstance(self.blend, (list, tuple)) else [self.blend] * (n - 1)
        for j in range(n):
            up = np.ones(len(s)) if j == 0 else smoothstep(self.cum[j] - blend[j - 1], self.cum[j] + blend[j - 1], s)
            down = np.ones(len(s)) if j == n - 1 else 1 - smoothstep(self.cum[j + 1] - blend[j], self.cum[j + 1] + blend[j], s)
            w[:, j] = up * down
        return w / (w.sum(1, keepdims=True) + 1e-12)

def chain_weights(P, chains, names):
    """Skin weights (N x len(names)) from a list of chains."""
    W = np.zeros((len(P), len(names)))
    for ch in chains:
        c, s = ch.share(P)
        a = ch.along(s)
        for j, b in enumerate(ch.bones):
            W[:, names.index(b)] += c * a[:, j]
    tot = W.sum(1, keepdims=True)
    far = tot[:, 0] < 1e-30
    if far.any():                                       # beyond every falloff: nearest chain's first bone
        dn = np.stack([ch.coords(P[far])[0] for ch in chains], 1)
        near = np.argmin(dn, 1)
        for i, k in zip(np.where(far)[0], near):
            W[i, names.index(chains[k].bones[min(2, len(chains[k].bones) - 1)])] = 1
        tot = W.sum(1, keepdims=True)
    return W / tot

def limit_weights(W, k=4):
    idx = np.argsort(-W, axis=1)[:, :k]
    out = np.zeros_like(W)
    np.put_along_axis(out, idx, np.take_along_axis(W, idx, 1), 1)
    out[out < .01] = 0
    lost = out.sum(1) <= 0                              # far from every chain: follow the nearest one
    out[lost, np.argmax(W[lost], 1)] = 1
    return out / out.sum(1, keepdims=True)

def make_armature(name, bones):
    """bones: [(name, parent, head)]. Every bone is axis-aligned (its frame equals the game axes),
    so local rotations in the exported file are identity at rest and Euler angles read naturally."""
    arm = bpy.data.armatures.new(name)
    ob = link(bpy.data.objects.new(name, arm))
    select_only([ob])
    bpy.ops.object.mode_set(mode='EDIT')
    for n, parent, head in bones:
        eb = arm.edit_bones.new(n)
        eb.head = Vector(to_bl(head))
        eb.tail = eb.head + Vector((0, 0, .07))
        eb.align_roll(Vector((0, -1, 0)))
        if parent:
            eb.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in arm.bones:
        m = b.matrix_local.to_3x3()
        want = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
        assert all(abs(m[i][j] - want[i][j]) < 1e-4 for i in range(3) for j in range(3)), (b.name, m)
    return ob

def skinned_object(name, verts, tris, uvs, mats, face_mat, W, names, arm_ob):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_bl(verts).tolist(), [], tris.tolist())
    me.update()
    me.shade_smooth()
    uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', np.asarray(uvs, float).ravel())
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', np.asarray(face_mat, np.int32))
    ob = link(bpy.data.objects.new(name, me))
    groups = [ob.vertex_groups.new(name=n) for n in names]
    nz = np.argwhere(W > 0)
    for i, j in nz:
        groups[j].add([int(i)], float(W[i, j]), 'REPLACE')
    for g in list(ob.vertex_groups):
        if not (W[:, names.index(g.name)] > 0).any():
            ob.vertex_groups.remove(g)
    ob.parent = arm_ob
    mod = ob.modifiers.new('armature', 'ARMATURE')
    mod.object = arm_ob
    return ob

# ---------------------------------------------------------------- UVs and baking
def unwrap(verts, tris, angle=66, margin=.004):
    """Smart-project one atlas for a triangle soup; returns per-corner UVs (T x 3 x 2)."""
    ob = mesh_object('unwrap', verts, tris.tolist())
    ob.data.uv_layers.new(name='UVMap')
    select_only([ob])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    a = np.empty(len(ob.data.loops) * 2)
    ob.data.uv_layers[0].data.foreach_get('uv', a)
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return a.reshape(-1, 3, 2)

def bake_material(name='bake'):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    att = nt.nodes.new('ShaderNodeAttribute')
    att.attribute_name = 'col'
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(att.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m, att
def target_material(images):
    m = bpy.data.materials.new('target')
    m.use_nodes = True
    nodes = {}
    for k, im in images.items():
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        nodes[k] = n
    return m, nodes
def new_image(name, size, value=(0, 0, 0, 1)):
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.generated_color = value
    return im
def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)
def setup_cycles(samples=16):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    if not sc.world:
        sc.world = bpy.data.worlds.new('world')
    sc.world.light_settings.distance = .3
def bake_pass(kind, low, highs, node_tree, node, extrusion=.012, ray=.03, margin=6, samples=8):
    bpy.context.scene.cycles.samples = samples
    node_tree.nodes.active = node
    select_only(highs + [low], low)
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=extrusion, max_ray_distance=ray,
                        margin=margin, use_clear=False, normal_space='TANGENT')

def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - .055)
def save_png(name, arr, path, color):
    """arr: H x W x 3 floats already encoded for the file."""
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    im.pixels.foreach_set(np.dstack([arr, np.ones((h, w))]).astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    im.source = 'FILE'
    im.filepath = path
    im.reload()
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return im

def pbr_material(name, base, normal, orm, tint=None, normal_strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = base
    if tint is not None:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        nt.links.new(tb.outputs['Color'], mix.inputs['A'])
        mix.inputs['B'].default_value = (*tint, 1)
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        nt.links.new(tb.outputs['Color'], bsdf.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = normal
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = normal_strength
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = orm
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    return m

# ---------------------------------------------------------------- animation
def equat(e):
    """Euler XYZ as three.js applies it (R = Rx Ry Rz)."""
    return Quaternion((1, 0, 0), e[0]) @ Quaternion((0, 1, 0), e[1]) @ Quaternion((0, 0, 1), e[2])
def asquat(v):
    if isinstance(v, Quaternion):
        return v
    return equat(v)
def V(*a):
    return Vector(a[0] if len(a) == 1 else a)

def two_bone(S, T, L1, L2, pole, leg):
    """Two-bone IK. Returns the upper bone's world rotation and the signed bend of the lower bone
    (about local X), for limbs that hang along -Y at rest. Elbows bend the forearm toward local +Z,
    knees bend the shin toward local -Z."""
    S, T, pole = Vector(S), Vector(T), Vector(pole)
    ax = T - S
    D = max(abs(L1 - L2) + 1e-3, min(L1 + L2 - 1e-4, ax.length))
    ax.normalize()
    pp = pole - ax * pole.dot(ax)
    if pp.length < 1e-5:
        pp = Vector((0, 0, 1)) - ax * ax.z
    pp.normalize()
    a = (L1 * L1 - L2 * L2 + D * D) / (2 * D)
    h = math.sqrt(max(L1 * L1 - a * a, 0))
    E = S + ax * a + pp * h
    u1 = (E - S).normalized()
    u2 = (S + ax * D - E).normalized()
    perp = u2 - u1 * u2.dot(u1)
    perp = -pp if perp.length < 1e-4 else perp.normalized()
    ang = math.acos(max(-1, min(1, u1.dot(u2))))
    Z = -perp if leg else perp
    Y = -u1
    X = Y.cross(Z).normalized()
    Z = X.cross(Y)
    R = Matrix((X, Y, Z)).transposed().to_quaternion()
    return R, (ang if leg else -ang)

class Rig:
    """Forward/inverse kinematics on the conceptual skeleton: every bone frame equals the game axes
    with the arms hanging straight down, so poses are written like the old procedural clips.
    The bind pose has the arms raised by `arm_angle`; solve() converts."""
    def __init__(self, rest, parents, arm_angle=0, arms=(), legs=()):
        self.rest = {k: Vector(v) for k, v in rest.items()}
        self.parents = parents
        self.A = arm_angle
        self.arms, self.legs = arms, legs          # [(upper, fore, hand, side)], [(thigh, shin, foot, side)]
        self.off = {}
        for b, p in parents.items():
            self.off[b] = self.rest[b] - self.rest[p] if p else self.rest[b].copy()
        for up, fore, hand, side in arms:
            self.off[fore] = Vector((0, -(self.rest[fore] - self.rest[up]).length, 0))
            self.off[hand] = Vector((0, -(self.rest[hand] - self.rest[fore]).length, 0))
        self.order = []
        def visit(b):
            self.order.append(b)
            for c, p in parents.items():
                if p == b:
                    visit(c)
        for b, p in parents.items():
            if p is None:
                visit(b)

    def solve(self, pose):
        """pose: bone -> Euler/Quaternion, plus 'rootPos' (x,y,z) for the root bone and IK entries
        '<hand>@' / '<foot>@' = dict(pos, pole, rot|pitch/yaw, space). Returns local quats (conceptual),
        world rotations and positions."""
        root = self.order[0]
        q, Rw, P = {}, {}, {}
        ik = {}
        for up, fore, hand, side in self.arms:
            if hand + '@' in pose:
                ik[up] = (up, fore, hand, side, False, pose[hand + '@'])
        for th, sh, ft, side in self.legs:
            if ft + '@' in pose:
                ik[th] = (th, sh, ft, side, True, pose[ft + '@'])
        skip = set()
        for b in self.order:
            p = self.parents[b]
            if b in skip:
                continue
            if b == root:
                P[b] = Vector(pose.get('rootPos', self.rest[b]))
                q[b] = asquat(pose.get(b, (0, 0, 0)))
                Rw[b] = q[b].copy()
                continue
            P[b] = P[p] + Rw[p] @ self.off[b]
            if b in ik:
                up, mid, end, side, leg, spec = ik[b]
                T = Vector(spec['pos'])
                sp = spec.get('space')
                if sp:
                    T = P[sp] + Rw[sp] @ (T - self.rest[sp])
                L1, L2 = self.off[mid].length, self.off[end].length
                pole = Vector(spec.get('pole', (0, 0, 1) if leg else (0, -.3, -1)))
                if sp and spec.get('pole_local', True) and not leg:
                    pole = Rw[sp] @ pole
                R1, k = two_bone(P[up], T, L1, L2, pole, leg)
                q[up] = Rw[p].inverted() @ R1
                Rw[up] = R1
                q[mid] = Quaternion((1, 0, 0), k)
                Rw[mid] = R1 @ q[mid]
                P[mid] = P[up] + R1 @ self.off[mid]
                P[end] = P[mid] + Rw[mid] @ self.off[end]
                if 'rot' in spec:
                    Rend = asquat(spec['rot'])
                    if sp:
                        Rend = Rw[sp] @ Rend
                    q[end] = Rw[mid].inverted() @ Rend
                elif leg:
                    Rend = Quaternion((0, 1, 0), spec.get('yaw', 0)) @ Quaternion((1, 0, 0), spec.get('pitch', 0)) @ Quaternion((0, 0, 1), spec.get('roll', 0))
                    q[end] = Rw[mid].inverted() @ Rend
                else:
                    q[end] = asquat(pose.get(end, (0, 0, 0)))
                Rw[end] = Rw[mid] @ q[end]
                skip.update((mid, end))
                continue
            q[b] = asquat(pose.get(b, (0, 0, 0)))
            Rw[b] = Rw[p] @ q[b]
        return q, Rw, P

    def blender_pose(self, q):
        """Conceptual local quats -> pose-bone quats for the axis-aligned bones bound in A-pose."""
        out = dict(q)
        for up, fore, hand, side in self.arms:
            down = Quaternion((0, 0, 1), -self.A * side)   # brings the bound arm straight down
            out[up] = q[up] @ down
            for b in (fore, hand):
                out[b] = down.inverted() @ q[b] @ down
        return out

def write_action(arm_ob, rig, name, duration, fn, fps=30, loop=True):
    """Sample fn(t) -> pose every frame into an action named `name`."""
    ad = arm_ob.animation_data or arm_ob.animation_data_create()
    act = bpy.data.actions.new(name)
    ad.action = act
    n = int(round(duration * fps))
    root = rig.order[0]
    last = {}
    first = None
    for f in range(n + 1):
        t = (f / n) * duration
        pose = fn(0 if (loop and f == n) else t)
        q, Rw, P = rig.solve(pose)
        bq = rig.blender_pose(q)
        for b, quat in bq.items():
            pb = arm_ob.pose.bones[b]
            if b in last and last[b].dot(quat) < 0:
                quat = -quat
            last[b] = quat.copy()
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = quat
            pb.keyframe_insert('rotation_quaternion', frame=f)
        pb = arm_ob.pose.bones[root]
        pb.location = P[root] - rig.rest[root]
        pb.keyframe_insert('location', frame=f)
    act.use_fake_user = True
    tr = ad.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, act)
    tr.mute = True
    ad.action = None
    for pb in arm_ob.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    return act

# key-pose helpers -----------------------------------------------------------
def ease(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)
def keyed(t, keys, kind='smooth'):
    """Piecewise interpolation through (time, value) keys; values are floats or tuples."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, v0, *e0), (t1, v1, *e1) in zip(keys, keys[1:]):
        if t <= t1:
            u = (t - t0) / (t1 - t0)
            mode = e1[0] if e1 else kind
            if mode == 'smooth': u = ease(u)
            elif mode == 'in': u = u * u
            elif mode == 'in3': u = u ** 3
            elif mode == 'out': u = 1 - (1 - u) ** 2
            elif mode == 'out3': u = 1 - (1 - u) ** 3
            elif mode == 'over':                       # overshoot and settle
                u = 1 - (1 - u) ** 2 * (1 - 2.2 * u)
            if isinstance(v0, (tuple, list)):
                return tuple(a + (b - a) * u for a, b in zip(v0, v1))
            return v0 + (v1 - v0) * u
    return keys[-1][1]
def pulse(t, a, b, c, d):
    """0 -> 1 between a..b, hold, 1 -> 0 between c..d."""
    return ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
def add(*vs):
    return tuple(sum(x) for x in zip(*vs))
def mul(v, k):
    return tuple(x * k for x in v)
TAU = math.pi * 2

def foot_contact(zc, pitch, ankle=.08, ball=.15, heel=.06):
    """Ankle height and z for a foot whose ball would sit at zc when flat: pivots on the ball when
    the toes point down (pitch > 0) and on the heel when they point up."""
    c, s = math.cos(pitch), math.sin(pitch)
    if pitch >= 0:
        return ankle * c + ball * s, zc - ball * c + ankle * s
    return ankle * c - heel * s, zc - ball - heel + ankle * s + heel * c

def gait_foot(ph, duty, z_front, travel, p_strike, p_off, lift, x, yaw=0, swing_back=.0, flat=(.18, .5)):
    """One foot of a walk or run cycle with the root standing still. ph in 0..1, stance first.
    During stance the contact point moves back at constant speed, so travel/(duty*T) is the speed."""
    def stance(s):
        zc = z_front - travel * s
        if s < flat[0]: p = p_strike * (1 - ease(s / flat[0]))
        elif s < flat[1]: p = 0
        else: p = p_off * ((s - flat[1]) / (1 - flat[1])) ** 1.6
        y, z = foot_contact(zc, p)
        return y, z, p
    if ph < duty:
        y, z, p = stance(ph / duty)
    else:
        w = (ph - duty) / (1 - duty)
        y0, z0, p0 = stance(1)
        y1, z1, p1 = stance(0)
        e = ease(w)
        z = z0 + (z1 - z0) * (e * .85 + w * .15) - swing_back * math.sin(math.pi * w) * (1 - w)
        y = y0 + (y1 - y0) * e + lift * math.sin(math.pi * w ** .8) ** 1.3
        p = p0 + (p1 - p0) * ease(min(1, w * 1.25)) + .25 * math.sin(math.pi * w) * (1 - w)
    return dict(pos=(x, y, z), pitch=p, yaw=yaw)

# ---------------------------------------------------------------- export and previews
def export_glb(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    select_only(objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_tangents=True, export_materials='EXPORT', export_image_format='JPEG', export_image_quality=90, export_jpeg_quality=90,
        export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=False, export_anim_slide_to_zero=True, export_skins=True, export_all_influences=False,
        export_def_bones=False, export_morph=False, export_cameras=False, export_lights=False, export_extras=False,
        export_reset_pose_bones=True, export_rest_position_armature=True)
    log('exported', path, '%.2f MB' % (os.path.getsize(path) / 1e6))

def preview_scene(res=(640, 800), world=.12):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'
    if not sc.world:
        sc.world = bpy.data.worlds.new('world')
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.32, .3, .26, 1)
    bg.inputs[1].default_value = world
    def light(name, kind, loc, energy, color=(1, 1, 1), size=2):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = color
        if kind == 'AREA':
            d.size = size
        o = link(bpy.data.objects.new(name, d))
        o.location = Vector(to_bl(loc))
        o.rotation_euler = (Vector((0, 0, 1.0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        return o
    light('key', 'AREA', (1.8, 3.2, 2.4), 170, (1, .96, .86), 2.5)
    light('fill', 'AREA', (-2.6, 1.6, 1.5), 45, (.8, .88, 1), 3)
    light('rim', 'AREA', (-.5, 2.6, -2.8), 90, (1, .9, .7), 2)
    fl = mesh_object('floor', [(-6, 0, -6), (6, 0, -6), (6, 0, 6), (-6, 0, 6)], [(0, 3, 2, 1)])
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.22, .2, .16, 1)
    fl.data.materials.append(m)
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    sc.camera = cam
    return cam

def aim(cam, eye, target, lens=50, ortho=None):
    cam.location = Vector(to_bl(eye))
    d = Vector(to_bl(target)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = ortho
    else:
        cam.data.type = 'PERSP'
        cam.data.lens = lens

def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

def sheet(paths, out, cols):
    """Tile rendered frames into one contact sheet."""
    ims = [bpy.data.images.load(p) for p in paths]
    w, h = ims[0].size
    rows = (len(ims) + cols - 1) // cols
    canvas = np.zeros((rows * h, cols * w, 4), np.float32)
    for i, im in enumerate(ims):
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        r, c = divmod(i, cols)
        canvas[(rows - 1 - r) * h:(rows - r) * h, c * w:(c + 1) * w] = a.reshape(h, w, 4)
        bpy.data.images.remove(im)
    o = bpy.data.images.new('sheet', cols * w, rows * h)
    o.pixels.foreach_set(canvas.ravel())
    o.filepath_raw = out
    o.file_format = 'PNG'
    o.save()
    bpy.data.images.remove(o)
