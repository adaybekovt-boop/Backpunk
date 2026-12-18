# Builds assets/models/creature/creature.glb: a tall, starved, wire-limbed thing for the Backrooms.
# An original design made entirely by this script (no third-party meshes or textures).
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/blender/creature.py
#   ... -- --preview DIR      also render stills and pose sheets into DIR
import sys, os, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from math import sin, cos

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'models', 'creature', 'creature.glb')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
TEX = 1024

A = math.radians(32)
D = np.array([sin(A), -cos(A), 0])
SH = np.array([.2, 2.14, 0])
EL, WR = SH + D * .62, SH + D * 1.3
HX = .1
REST = {'hips': (0, 1.36, 0), 'spine': (0, 1.56, 0), 'chest': (0, 1.86, 0), 'neck': (0, 2.24, 0), 'head': (0, 2.4, 0),
        'upperArmL': tuple(SH), 'foreArmL': tuple(EL), 'handL': tuple(WR),
        'thighL': (HX, 1.3, 0), 'shinL': (HX, .69, 0), 'footL': (HX, .08, 0)}
for k in [k for k in REST if k.endswith('L')]:
    REST[k[:-1] + 'R'] = (-REST[k][0], REST[k][1], REST[k][2])
PARENTS = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
           'upperArmL': 'chest', 'foreArmL': 'upperArmL', 'handL': 'foreArmL',
           'upperArmR': 'chest', 'foreArmR': 'upperArmR', 'handR': 'foreArmR',
           'thighL': 'hips', 'shinL': 'thighL', 'footL': 'shinL', 'thighR': 'hips', 'shinR': 'thighR', 'footR': 'shinR'}
BONES = list(PARENTS)

torso = Chain(['hips', 'spine', 'chest', 'neck', 'head'], [(0, 1.2, 0), (0, 1.56, 0), (0, 1.86, 0), (0, 2.24, 0), (0, 2.4, 0), (0, 2.7, 0)],
              radius=.11, scale=(.8, 1, 1), blend=[.1, .1, .05, .04])
def arm_chain(side):
    m, s = np.array([side, 1, 1]), 'LR'[side < 0]
    return Chain(['upperArm' + s, 'foreArm' + s, 'hand' + s], [SH * m, EL * m, WR * m, (WR + D * .4) * m], radius=.05, blend=[.07, .05], side=side)
def leg_chain(side):
    s = 'LR'[side < 0]
    return Chain(['thigh' + s, 'shin' + s, 'foot' + s], [(HX * side, 1.3, 0), (HX * side, .69, 0), (HX * side, .1, 0), (HX * side, -.2, 0)],
                 radius=.06, blend=[.08, .05], side=side)
CHAINS = [torso, arm_chain(1), arm_chain(-1), leg_chain(1), leg_chain(-1)]

def shape():
    s = Shape()
    rows = np.array([[1.2, .05, .05, 0], [1.3, .105, .085, -.01], [1.4, .085, .07, 0], [1.52, .06, .052, .01], [1.66, .075, .065, .005],
                     [1.8, .13, .105, 0], [1.95, .155, .12, -.01], [2.08, .16, .1, -.02], [2.16, .11, .07, -.01], [2.24, .04, .04, 0], [2.36, .036, .036, .01]])
    s.tube(np.stack([np.zeros(len(rows)), rows[:, 0], rows[:, 3]], 1), rows[:, 1:3], sub=4, seg=32)
    s.ellipsoid((0, 2.47, .02), (.07, .105, .088))                     # small blank head
    s.ellipsoid((0, 2.5, -.04), (.058, .08, .07))
    half = Shape()
    rows = np.array([[-.04, .03], [.03, .05], [.2, .036], [.5, .03], [.62, .043], [.7, .03], [1.0, .024], [1.25, .022], [1.3, .034], [1.38, .03]])
    half.tube(SH[None] + rows[:, :1] * D[None], rows[:, 1], sub=3, seg=16)
    f, p = np.array([0, 0, 1.]), np.cross(D, [0, 0, 1.])
    for i, off in enumerate((-.03, 0, .03)):                            # three long hooked fingers
        a0 = WR + D * .07 + f * off
        ln = (.3, .36, .28)[i]
        half.tube([a0, a0 + D * ln * .5 + f * off * .8 + p * .02, a0 + D * ln * .85 + f * off * 1.2 + p * .07, a0 + D * ln + p * .13],
                  [.014, .012, .009, .004], ref=p, seg=10, sub=3)
    half.tube([WR + D * .03 + f * .03, WR + D * .1 + f * .09, WR + D * .2 + f * .11 + p * .05], [.014, .011, .005], ref=p, seg=10, sub=3)
    rows = np.array([[1.36, .045, 0], [1.25, .06, 0], [1.0, .042, .01], [.76, .034, .015], [.69, .048, .02], [.6, .032, .0], [.3, .026, -.01], [.1, .03, 0], [.04, .03, .01]])
    half.tube(np.stack([np.full(len(rows), HX), rows[:, 0], rows[:, 2]], 1), rows[:, 1], sub=3, seg=16)
    half.ellipsoid((HX, .04, .09), (.04, .034, .15))
    for off in (-.022, .022):
        half.tube([(HX + off, .035, .18), (HX + off * 1.6, .03, .3), (HX + off * 1.8, .012, .36)], [.016, .012, .005], ref=(0, 1, 0), seg=8, sub=2)
    half.ellipsoid(SH + D * .0, (.06, .055, .055))
    # loose wiry strands hanging from the shoulder blades
    rng = np.random.default_rng(7)
    for i in range(4):
        x0 = .05 + .04 * i
        pts = [(x0, 2.1 - .02 * i, -.1)]
        for j in range(1, 6):
            pts.append((x0 + rng.normal(0, .035) + .02 * j, 2.1 - .16 * j - rng.uniform(0, .05), -.13 - .03 * j + rng.normal(0, .03)))
        half.tube(pts, np.linspace(.012, .004, 6), ref=(1, 0, 0), seg=8, sub=4)
    return s.merge(half).merge(half.mirrored())

def detail(ob):
    P = get_v(ob.data)
    x, y, z = P.T
    sh = np.stack([c.share(P)[0] for c in CHAINS], 1)
    sh /= sh.sum(1, keepdims=True) + 1e-30
    wT = sh[:, 0]
    th = np.arctan2(z, x)
    n = fbm(P * 9, 3, 2)
    d = .004 * (fbm(P * 14, 3, 1) - .5)
    ribs = smoothstep(1.66, 1.74, y) * (1 - smoothstep(2.0, 2.08, y)) * np.clip(np.abs(np.cos(th)) * 1.4, 0, 1)
    d += wT * ribs * .011 * (folds(TAU * (y - .05 * np.abs(np.cos(th))) / .062) + .2)
    spine = gauss(x / .018) * (z < 0) * smoothstep(1.3, 1.4, y) * (1 - smoothstep(2.2, 2.26, y))
    d += wT * spine * .012 * (.4 + np.abs(np.sin(TAU * y / .07)))
    limb = 1 - wT
    d += limb * .0035 * folds(th * 4 + x * 60 + 8 * (n - .5))           # sinew running along the limbs
    d -= .004 * smoothstep(.55, .75, fbm(P * 22, 2, 5))                  # pits
    me = ob.data
    set_v(me, P + get_n(me) * d[:, None])
    k = .7 + .6 * fbm(P * 6, 3, 9)
    wet = smoothstep(.5, .7, fbm(P * 11, 2, 12))
    col = np.array([.022, .02, .021])[None] * k[:, None] + np.array([.012, .004, .004])[None] * ribs[:, None]
    n_ = len(P)
    set_attr(me, 'col', col)
    set_attr(me, 'rm', np.stack([np.zeros(n_), .62 - .32 * wet, np.zeros(n_)], 1))

def build(tex_dir):
    hi = voxel(shape(), 'hi_creature', .005, 4)
    detail(hi)
    v, t = decimated(hi, 6400)
    W = limit_weights(chain_weights(v, CHAINS, BONES))
    uv = unwrap(v, t)
    imgs = {'normal': new_image('b_normal', TEX, (.5, .5, 1, 1)), 'ao': new_image('b_ao', TEX, (1, 1, 1, 1)),
            'col': new_image('b_col', TEX, (.02, .02, .02, 1)), 'rm': new_image('b_rm', TEX, (0, .6, 0, 1))}
    setup_cycles()
    bmat, att = bake_material()
    tmat, nodes = target_material(imgs)
    hi.data.materials.append(bmat)
    low = mesh_object('low', v, t.tolist())
    low.data.shade_smooth()
    low.data.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
    low.data.materials.append(tmat)
    bake_pass('NORMAL', low, [hi], tmat.node_tree, nodes['normal'], samples=4, extrusion=.008, ray=.02)
    bake_pass('AO', low, [hi], tmat.node_tree, nodes['ao'], samples=48, extrusion=.008, ray=.02)
    bake_pass('EMIT', low, [hi], tmat.node_tree, nodes['col'], samples=2, extrusion=.008, ray=.02)
    att.attribute_name = 'rm'
    bake_pass('EMIT', low, [hi], tmat.node_tree, nodes['rm'], samples=2, extrusion=.008, ray=.02)
    for o in (low, hi):
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    nrm, ao, col, rm = (pixels(imgs[k])[:, :, :3] for k in ('normal', 'ao', 'col', 'rm'))
    aov = np.clip(ao[:, :, :1], 0, 1)
    base = save_png('creature_basecolor', srgb(col * (1 - .75 * (1 - aov))), os.path.join(tex_dir, 'creature_basecolor.png'), True)
    normal = save_png('creature_normal', np.clip(nrm, 0, 1), os.path.join(tex_dir, 'creature_normal.png'), False)
    orm = save_png('creature_orm', np.clip(np.dstack([aov, rm[:, :, 1:2], rm[:, :, 2:3]]), 0, 1), os.path.join(tex_dir, 'creature_orm.png'), False)
    mat = pbr_material('creature', base, normal, orm)
    arm = make_armature('creature', [(b, PARENTS[b], REST[b]) for b in BONES])
    body = skinned_object('creature_body', v, t, uv, [mat], np.zeros(len(t), int), W, BONES, arm)
    log('creature %d triangles, %d vertices' % (len(t), len(v)))
    return arm, body

# ------------------------------------------------------------------ clips
def twitch(u, at, size, w=.035):
    """A sudden jerk that eases back slowly."""
    x = (u - at) % 1
    return size * (ease(x / w) if x < w else max(0, 1 - (x - w) / .22) ** 2)

def hunched():
    return {'rootPos': (0, 1.27, -.05), 'hips': (.12, 0, 0), 'spine': (.3, 0, 0), 'chest': (.28, 0, 0), 'neck': (-.25, 0, 0), 'head': (-.3, 0, 0),
            'upperArmL': (-.25, 0, .1), 'foreArmL': (-.35, 0, 0), 'handL': (-.2, 0, 0),
            'upperArmR': (-.25, 0, -.1), 'foreArmR': (-.35, 0, 0), 'handR': (-.2, 0, 0),
            'footL@': dict(pos=(.13, .08, .04), yaw=.2), 'footR@': dict(pos=(-.13, .08, -.06), yaw=-.25)}

def idle(t):
    u = t / 3
    sway = sin(TAU * u)
    sway2 = sin(TAU * (u - .12))
    tw = twitch(u, .22, 1) - twitch(u, .61, .8) + twitch(u, .8, .5)
    tw2 = twitch(u, .25, 1) - twitch(u, .66, 1)
    p = hunched()
    p['rootPos'] = (.035 * sway, 1.27 + .012 * sin(TAU * 2 * u), -.05)
    p['hips'] = (.12, .03 * sway, .03 * sway)
    p['spine'] = (.3 + .03 * sway2, .05 * sway2, -.05 * sway)
    p['chest'] = (.28 + .02 * sin(TAU * 2 * u), .06 * sway2 + .05 * tw2, -.04 * sway2)
    p['neck'] = (-.25 + .12 * tw, .3 * tw2, .1 * tw)
    p['head'] = (-.3 - .1 * tw2, .35 * tw2, .45 * tw)
    p['upperArmL'] = (-.25 + .06 * sway2, 0, .1 + .05 * tw)
    p['foreArmL'] = (-.35 - .25 * twitch(u, .4, 1), 0, 0)
    p['handL'] = (-.2 - .5 * twitch(u, .42, 1), 0, 0)
    p['upperArmR'] = (-.25 - .06 * sway2, 0, -.1 - .08 * tw2)
    p['foreArmR'] = (-.35 - .3 * twitch(u, .85, 1), 0, 0)
    p['handR'] = (-.2 + .4 * twitch(u, .87, 1), 0, 0)
    return p

STALK_T, STALK_V = .92, 1.9
def stalk(t):
    u = (t / STALK_T) % 1
    c = cos(TAU * u)
    cl = cos(TAU * (u - .1))
    ac = cos(TAU * (u - .16))
    roll = sin(TAU * (u - .05))
    duty = .58
    travel = STALK_V * duty * STALK_T
    lurch = cos(2 * TAU * (u - .08))
    return {'rootPos': (.04 * roll, 1.31 - .035 * lurch, 0), 'hips': (.2, -.14 * c, .06 * roll),
            'spine': (.38 + .04 * lurch, .1 * cl, -.05 * roll), 'chest': (.34 + .03 * lurch, .12 * cl, -.03 * roll),
            'neck': (-.3 - .05 * lurch, -.1 * cl, 0), 'head': (-.38, -.08 * cl, .12 * sin(TAU * (u - .2))),
            'upperArmL': (-.35 + .5 * ac, 0, .14), 'foreArmL': (-.5 + .25 * ac, 0, 0), 'handL': (-.3 - .3 * ac, 0, 0),
            'upperArmR': (-.35 - .5 * ac, 0, -.14), 'foreArmR': (-.5 - .25 * ac, 0, 0), 'handR': (-.3 + .3 * ac, 0, 0),
            'footL@': gait_foot(u, duty, .52, travel, -.2, .8, .22, .1, yaw=.12, swing_back=.08, flat=(.15, .55)),
            'footR@': gait_foot((u + .5) % 1, duty, .52, travel, -.2, .8, .22, -.1, yaw=-.12, swing_back=.08, flat=(.15, .55))}

def swipe(t):
    u = t / 1.0
    k = lambda a, b: keyed(u, [(0, 0), (.3, a), (.38, a * 1.08), (.5, b, 'in3'), (.6, b * 1.1, 'out'), (1, 0)])
    lunge = keyed(u, [(0, 0), (.3, -.5), (.38, -.6), (.5, 1, 'in3'), (.62, .85, 'out'), (1, 0)])
    p = hunched()
    p['rootPos'] = (0, 1.25 - .09 * max(lunge, 0) + .03 * max(-lunge, 0), -.05 + .14 * lunge)
    p['hips'] = (.12 + .1 * max(lunge, 0), .12 * lunge, 0)
    p['spine'] = (.3 + .16 * lunge, .2 * lunge, 0)
    p['chest'] = (.28 + .14 * lunge, .3 * lunge, 0)
    p['neck'] = (-.25 - .1 * lunge, -.2 * lunge, 0)
    p['head'] = (-.3 - .14 * lunge, -.25 * lunge, .2 * twitch(u, .55, 1))
    p['upperArmR'] = (k(-2.3, -.9), .3 * lunge, -.25 + k(-.5, .35))
    p['foreArmR'] = (k(-1.1, -.15) - .35, 0, 0)
    p['handR'] = (k(.5, -.7) - .2, 0, 0)
    p['upperArmL'] = (-.25 + .5 * max(lunge, 0) - .3 * max(-lunge, 0), 0, .25)
    p['foreArmL'] = (-.6 - .3 * max(-lunge, 0), 0, 0)
    p['footL@'] = dict(pos=(.14, .08, .12), yaw=.2)
    p['footR@'] = dict(pos=(-.14, .08 + .04 * max(lunge, 0), -.22), yaw=-.3, pitch=.35 * max(lunge, 0))
    return p

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    arm, body = build(tempfile.mkdtemp(prefix='creature_tex_'))
    rig = Rig(REST, PARENTS, A, arms=[('upperArmL', 'foreArmL', 'handL', 1), ('upperArmR', 'foreArmR', 'handR', -1)],
              legs=[('thighL', 'shinL', 'footL', 1), ('thighR', 'shinR', 'footR', -1)])
    clips = {'idle': (3, idle), 'run': (STALK_T, stalk), 'work': (1.0, swipe)}
    for name, (dur, fn) in clips.items():
        write_action(arm, rig, name, dur, fn)
    export_glb(OUT, [arm, body])
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        cam = preview_scene((520, 760))
        shots = []
        for i, eye in enumerate(((0, 1.5, 7), (7, 1.5, 0), (-2.5, 2, -6.5), (2.9, 5.9, 4.6))):
            aim(cam, eye, (0, 1.3, 0), lens=85)
            f = os.path.join(PREVIEW, 'creature_%d.png' % i)
            render(f)
            shots.append(f)
        sheet(shots, os.path.join(PREVIEW, 'creature_turn.png'), 4)
        sc = bpy.context.scene
        sc.render.resolution_x, sc.render.resolution_y = 380, 520
        for name, (dur, fn) in clips.items():
            arm.animation_data.action = bpy.data.actions[name]
            n = int(round(dur * 30))
            shots = []
            for row, eye in enumerate(((7, 1.4, 1), (2.9, 5.9, 4.6))):
                for i in range(7):
                    sc.frame_set(int(round(i * n / 7)))
                    aim(cam, eye, (0, 1.2, 0), lens=60)
                    f = os.path.join(PREVIEW, 'cclip_%s_%d_%d.png' % (name, row, i))
                    render(f)
                    shots.append(f)
            sheet(shots, os.path.join(PREVIEW, 'creature_clip_%s.png' % name), 7)
            for f in shots:
                os.remove(f)

main()
