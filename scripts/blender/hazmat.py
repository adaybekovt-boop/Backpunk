# Builds assets/models/hazmat/hazmat.glb: a person in a baggy hazmat coverall with named animation
# clips. Original work, made entirely by this script (no third-party meshes or textures).
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/blender/hazmat.py
#   ... -- --preview DIR      also render turntable and pose sheets into DIR
#   ... -- --cache DIR        keep the baked model in DIR and reuse it (animation-only iterations)
#   ... -- --quick            skip the texture bake (flat textures), for layout work
import sys, os, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from hazmat_clips import write_clips, make_rig, REST, PARENTS, ARM_ANGLE

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'models', 'hazmat', 'hazmat.glb')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(name):
    return argv[argv.index(name) + 1] if name in argv else None
PREVIEW, CACHE, QUICK = opt('--preview'), opt('--cache'), '--quick' in argv
TEX = 1024
MATS = ['suit', 'rubber', 'visor', 'gear']
SUIT_TINT = (.80, .56, .035)      # preview / default tint; the game sets its own per variant

A = ARM_ANGLE
D = np.array([math.sin(A), -math.cos(A), 0])          # left arm direction in the bind pose
SH = np.array(REST['upperArmL'])
EL, WR = SH + D * .29, SH + D * .55
ARM_N = np.array([0, 0, 1.])                           # front of the arm
ARM_B = np.cross(D, ARM_N)                             # toward the body
LEGX = .105
BONES = list(PARENTS)

# ------------------------------------------------------------------ skinning chains
torso = Chain(['hips', 'spine', 'chest', 'neck', 'head'],
              [(0, .82, 0), (0, 1.09, 0), (0, 1.27, 0), (0, 1.52, 0), (0, 1.6, 0), (0, 1.9, 0)],
              radius=.15, scale=(.75, 1, 1), blend=[.07, .07, .035, .03])
def arm_chain(side):
    m = np.array([side, 1, 1])
    return Chain(['upperArm' + 'LR'[side < 0], 'foreArm' + 'LR'[side < 0], 'hand' + 'LR'[side < 0]],
                 [SH * m, EL * m, WR * m, (WR + D * .22) * m], radius=.075, blend=[.06, .03], side=side)
def leg_chain(side):
    s = 'LR'[side < 0]
    return Chain(['thigh' + s, 'shin' + s], [(LEGX * side, .93, 0), (LEGX * side, .5, 0), (LEGX * side, .0, 0)],
                 radius=.105, blend=[.075], side=side)
armL, armR, legL, legR = arm_chain(1), arm_chain(-1), leg_chain(1), leg_chain(-1)
SUIT_CHAINS = [torso, armL, armR, legL, legR]

def w_chains(chains):
    return lambda P: chain_weights(P, chains, BONES)
def w_bone(b):
    def f(P):
        W = np.zeros((len(P), len(BONES)))
        W[:, BONES.index(b)] = 1
        return W
    return f
def w_boot(side):
    s = 'LR'[side < 0]
    def f(P):
        W = np.zeros((len(P), len(BONES)))
        up = smoothstep(.11, .2, P[:, 1])
        W[:, BONES.index('shin' + s)] = up
        W[:, BONES.index('foot' + s)] = 1 - up
        return W
    return f

# ------------------------------------------------------------------ helpers for surface detail
def arm_coords(P, side):
    """Distance along the left/right arm and the angle around it (0 = toward the body, pi/2 = front)."""
    Q = P * np.array([side, 1, 1]) - SH
    return Q @ D, np.arctan2(Q @ ARM_N, Q @ ARM_B)
def leg_angle(P, side):
    """Angle around the leg: 0 = outer side, pi/2 = front."""
    return np.arctan2(P[:, 2], (P[:, 0] * side - LEGX))
def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi
def folds(phase):
    return np.abs(np.sin(phase / 2)) ** .8 - .62
def attrs(ob, col, rough, metal=0):
    n = len(ob.data.vertices)
    col = np.broadcast_to(np.asarray(col, float), (n, 3))
    rm = np.stack([np.zeros(n), np.broadcast_to(rough, (n,)), np.broadcast_to(metal, (n,))], 1)
    set_attr(ob.data, 'col', col)
    set_attr(ob.data, 'rm', rm)
def displace(ob, d):
    me = ob.data
    set_v(me, get_v(me) + get_n(me) * np.asarray(d)[:, None])

def suit_detail(ob):
    """Fabric folds where a coverall bunches, seams, the zipper flap, knee and elbow patches, grime."""
    P = get_v(ob.data)
    x, y, z = P.T
    shares = np.stack([c.share(P)[0] for c in SUIT_CHAINS], 1)
    shares /= shares.sum(1, keepdims=True) + 1e-30
    wT, wAL, wAR, wLL, wLR = shares.T
    n1, n2 = fbm(P * 7, 3, 1), fbm(P * 13, 3, 5)
    d = .010 * (fbm(P * 5.5, 3, 3) - .5)                        # the cloth never hangs as a clean tube
    col = np.ones(len(P))
    rough = np.full(len(P), .5)
    patch = np.zeros(len(P))
    seam = np.zeros(len(P))

    # torso: gathers above and below the belt, drape across the chest, creases at the crotch
    th = np.arctan2(z, x)
    belt = gauss((y - 1.067) / .022)
    flap = smoothstep(.023, .018, np.abs(x)) * (z > 0) * smoothstep(.88, .93, y) * (1 - smoothstep(1.46, 1.5, y))
    a1 = .010 * gauss((y - 1.14) / .045) + .007 * gauss((y - .99) / .045)
    t = a1 * folds(th * 13 + 7 * (n1 - .5))
    a2 = .0045 * smoothstep(1.17, 1.24, y) * (1 - smoothstep(1.4, 1.47, y))
    t += a2 * folds(TAU * y / .085 + 2.2 * np.sin(th * 2 + .6) + 7 * (n2 - .5))
    t += .007 * gauss((y - .87) / .05) * folds(TAU * y / .05 + 3 * np.cos(th) + 5 * (n1 - .5))
    hood = smoothstep(1.5, 1.56, y)
    t += hood * (.007 * gauss((y - 1.555) / .03) * folds(TAU * y / .032 + 5 * (n1 - .5)) + .009 * (fbm(P * 10, 3, 8) - .5))
    d += wT * t * (1 - belt) * (1 - .8 * flap)
    d += .0045 * flap * (wT > .3)
    seam += gauss(x / .004) * (y > 1.62) * (z < .06) * wT

    for side, wa, wl in ((1, wAL, wLL), (-1, wAR, wLR)):
        s, ang = arm_coords(P, side)
        tape = 1 - smoothstep(.465, .49, s)
        a = .003 + .012 * gauss((s - .29) / .065) + .008 * gauss((s - .42) / .04) + .005 * gauss((s - .07) / .05)
        brk = .45 + .55 * smoothstep(.3, .7, fbm(np.stack([np.cos(ang) * 2, np.sin(ang) * 2, s * 9 + side], 1), 2, 11))
        d += wa * tape * a * brk * folds(TAU * s / .047 + 1.3 * np.sin(ang + 1) + 6 * (n1 - .5))
        el = smoothstep(1.05, .9, np.abs(wrap(ang + np.pi / 2))) * smoothstep(.2, .225, s) * (1 - smoothstep(.37, .395, s)) * (wa > .5)
        patch = np.maximum(patch, el)
        seam += wa * tape * (gauss(.07 * ang / .0035) + gauss((s - .035) / .005))

        la = leg_angle(P, side)
        hem = smoothstep(.3, .34, y)
        back = .5 + .5 * np.clip(-np.sin(la), 0, 1)
        a = .004 + .013 * gauss((y - .5) / .08) * back + .012 * gauss((y - .37) / .04) + .007 * gauss((y - .86) / .06)
        brk = .45 + .55 * smoothstep(.3, .7, fbm(np.stack([np.cos(la) * 2, np.sin(la) * 2, y * 8 + side], 1), 2, 21))
        kn = smoothstep(1.0, .85, np.abs(wrap(la - np.pi / 2))) * smoothstep(.41, .435, y) * (1 - smoothstep(.6, .625, y)) * (wl > .5)
        d += wl * hem * a * brk * (1 - .6 * kn) * folds(TAU * y / .056 + 1.5 * np.sin(la + .5) + 6 * (n2 - .5))
        patch = np.maximum(patch, kn)
        seam += wl * hem * (y < .88) * (gauss(.09 * la / .0035) + gauss(.09 * wrap(la - np.pi) / .0035))

    d += .0042 * patch + .0018 * np.clip(seam, 0, 1)
    displace(ob, d)
    # colour: an off-white coverall (tinted yellow by the material) with wear and dirt
    grime = .22 * smoothstep(.42, .72, fbm(P * 4, 4, 9)) + .12 * smoothstep(.5, .8, fbm(P * 17, 3, 4))
    low = .30 * (1 - smoothstep(.25, .8, y))
    col = (1 - grime) * (1 - low) * (1 - .38 * patch) * (1 - .16 * np.clip(seam, 0, 1)) * (1 - .06 * flap)
    base = np.array([.84, .83, .78])
    c = col[:, None] * base[None]
    c = c * (1 - patch[:, None] * np.array([0, .02, .06]))
    attrs(ob, c, .48 + .3 * grime + .25 * patch + .1 * low)

def plain(col, rough, metal=0, vary=.12, dust=0, seed=0):
    def f(ob):
        P = get_v(ob.data)
        k = 1 - vary * fbm(P * 20, 3, seed)
        c = np.asarray(col, float)[None] * k[:, None]
        r = np.full(len(P), float(rough))
        if dust:
            m = dust * (1 - smoothstep(.02, .22, P[:, 1])) * (.5 + .5 * fbm(P * 30, 2, 2))
            c = c * (1 - m[:, None]) + np.array([.2, .17, .12])[None] * m[:, None]
            r = r + .35 * m
        attrs(ob, c, r, metal)
    return f

def boot_detail(ob):
    P = get_v(ob.data)
    y = P[:, 1]
    d = .0035 * gauss((y - .15) / .04) * folds(TAU * y / .032 + 4 * fbm(P * 12, 2, 3)) + .002 * gauss((y - .037) / .004)
    d -= .0015 * (y < .03) * (np.sin(TAU * P[:, 2] / .022) > .2)
    displace(ob, d)
    sole = (y < .034)
    m = .55 * (1 - smoothstep(.02, .2, y)) * (.4 + .6 * fbm(P * 30, 2, 2))
    c = np.where(sole[:, None], np.array([.018, .018, .018]), np.array([.045, .047, .05]))
    c = c * (1 - m[:, None]) + np.array([.2, .17, .12])[None] * m[:, None]
    attrs(ob, c, .42 + .4 * m + .3 * sole)

def tape_detail(axis_pt, axis):
    def f(ob):
        P = get_v(ob.data)
        s = (P - axis_pt) @ unit(axis)
        d = .0012 * np.sin(TAU * s / .017 + 3 * fbm(P * 25, 2, 6))
        displace(ob, d)
        k = .85 + .3 * fbm(P * 40, 2, 7)
        attrs(ob, np.array([.36, .36, .34])[None] * k[:, None], .42)
    return f

def filter_detail(p0, ax):
    def f(ob):
        P = get_v(ob.data)
        s = (P - p0) @ ax
        r = np.linalg.norm((P - p0) - s[:, None] * ax[None], axis=1)
        face = s > .058
        d = np.where(face, -.0025 * (np.sin(TAU * r / .011) > 0), .0018 * np.sin(TAU * s / .012))
        displace(ob, d)
        c = np.where(face[:, None], np.array([.30, .31, .28]), np.array([.11, .125, .10]))
        attrs(ob, c * (1 - .15 * fbm(P * 40, 2, 3))[:, None], np.where(face, .5, .62), np.where(face, .6, 0))
    return f

# ------------------------------------------------------------------ the pieces
def body_shapes():
    """name -> (group, material, Shape, voxel, smooth, triangles, detail fn, weight fn)"""
    out = {}
    suit = Shape()
    rows = np.array([[.80, .10, .09, 0], [.86, .187, .15, -.005], [.95, .2, .166, -.012], [1.03, .19, .15, -.004],
                     [1.065, .176, .136, 0], [1.10, .19, .15, .002], [1.15, .207, .164, .006], [1.25, .212, .166, .006],
                     [1.35, .21, .16, 0], [1.43, .195, .14, -.006], [1.49, .15, .115, -.01], [1.53, .105, .1, -.006], [1.57, .09, .09, 0]])
    suit.tube(np.stack([np.zeros(len(rows)), rows[:, 0], rows[:, 3]], 1), rows[:, 1:3], sub=4, seg=40)
    arm = Shape()
    rows = np.array([[-.04, .078, .082], [.04, .09, .092], [.14, .08, .082], [.24, .071, .073], [.29, .069, .071],
                     [.36, .067, .069], [.44, .064, .066], [.47, .05, .05], [.535, .042, .042]])
    arm.tube(SH[None] + rows[:, :1] * D[None], rows[:, 1:], sub=4, seg=28)
    suit.merge(arm).merge(arm.mirrored())
    leg = Shape()
    rows = np.array([[1.0, .088, .1, .11], [.9, .098, .116, .112], [.8, .097, .113, .11], [.65, .09, .101, .108], [.52, .086, .096, .106],
                     [.4, .083, .091, .105], [.35, .087, .095, .105], [.32, .072, .078, .105], [.25, .067, .073, .105]])
    leg.tube(np.stack([rows[:, 3], rows[:, 0], np.zeros(len(rows))], 1), rows[:, 1:3], sub=4, seg=32)
    leg.box((LEGX + .088, .68, .0), (.04, .16, .13))                  # cargo pocket
    leg.box((LEGX + .09, .745, .0), (.046, .045, .14))                 # its flap
    suit.merge(leg).merge(leg.mirrored())
    # hood: roomy, a little peak at the back, gathered rim around the face, cape onto the shoulders
    suit.ellipsoid((0, 1.665, -.005), (.13, .155, .147))
    suit.ellipsoid((0, 1.72, -.055), (.1, .1, .112))
    rows = np.array([[1.47, .17, .13, -.01], [1.52, .135, .118, -.008], [1.57, .112, .112, -.004], [1.64, .11, .12, 0]])
    suit.tube(np.stack([np.zeros(len(rows)), rows[:, 0], rows[:, 3]], 1), rows[:, 1:3], sub=3, seg=32)
    a = np.linspace(0, TAU, 40, endpoint=False)
    rim = np.stack([.086 * np.cos(a), 1.652 + .108 * np.sin(a), .106 - .018 * np.sin(a) - .025 * np.cos(a) ** 2], 1)
    suit.tube(rim, .017, ref=(0, 0, 1), seg=12, closed=True)
    suit.box((.095, 1.355, .15), (.095, .085, .045))                   # chest pocket
    suit.box((.095, 1.39, .152), (.1, .03, .05))
    out['suit'] = ('body', 'suit', suit, .0045, 6, 7400, suit_detail, w_chains(SUIT_CHAINS))

    boot = Shape()
    rows = np.array([[.345, .06, .066, -.004], [.25, .058, .064, -.006], [.14, .057, .066, -.008], [.07, .056, .075, -.004], [.03, .054, .08, 0]])
    boot.tube(np.stack([np.full(len(rows), LEGX), rows[:, 0], rows[:, 3]], 1), rows[:, 1:3], sub=3)
    boot.ellipsoid((LEGX, .062, .075), (.054, .052, .125))
    boot.ellipsoid((LEGX, .052, .15), (.053, .044, .062))
    boot.box((LEGX, .017, .055), (.108, .034, .30))
    boot.box((LEGX, .02, -.062), (.1, .04, .085))
    a = np.linspace(0, TAU, 28, endpoint=False)
    boot.tube(np.stack([LEGX + .061 * np.cos(a), np.full(28, .34), -.004 + .067 * np.sin(a)], 1), .007, ref=(0, 1, 0), seg=10, closed=True)
    out['bootL'] = ('body', 'rubber', boot, .0035, 4, 520, boot_detail, w_boot(1))
    out['bootR'] = ('body', 'rubber', boot.mirrored(), .0035, 4, 520, boot_detail, w_boot(-1))

    glove = Shape()
    f, p = ARM_N, ARM_B
    glove.tube([WR - D * .05, WR + D * .035], [.037, .034])
    glove.ellipsoid(WR + D * .068, (1, 1, 1), rot=np.stack([p * .021, D * .052, f * .044], 1))
    for i, off in enumerate((-.031, -.0105, .0105, .031)):
        ln = (.066, .078, .074, .058)[i]
        a0 = WR + D * .1 + f * off
        glove.tube([a0, a0 + D * ln * .55 + p * .008, a0 + D * ln + p * .03], [.0118, .0112, .0095], ref=p, seg=12, sub=3)
    t0 = WR + D * .035 + f * .03
    glove.tube([t0, t0 + D * .035 + f * .034 + p * .006, t0 + D * .07 + f * .046 + p * .02], [.0145, .013, .0105], ref=p, seg=12, sub=3)
    gl = plain((.055, .06, .05), .5, vary=.2, seed=4)
    out['gloveL'] = ('body', 'rubber', glove, .0025, 3, 480, gl, w_chains([armL]))
    out['gloveR'] = ('body', 'rubber', glove.mirrored(), .0025, 3, 480, gl, w_chains([armR]))

    mask = Shape()
    mask.ellipsoid((0, 1.64, .07), (.088, .115, .08))
    mask.ellipsoid((0, 1.585, .112), (.052, .046, .056))
    mask.cyl((0, 1.578, .15), (0, 1.572, .186), .024, .022)
    a = np.linspace(0, TAU, 36, endpoint=False)          # raised frame around the lens
    mask.tube(np.stack([.07 * np.cos(a), 1.677 + .046 * np.sin(a), .137 - .028 * np.cos(a) ** 2], 1), .008, seg=10, closed=True)
    out['mask'] = ('body', 'rubber', mask, .003, 3, 560, plain((.028, .028, .03), .55, vary=.2), w_bone('head'))
    visor = Shape().ellipsoid((0, 1.677, .083), (.068, .044, .074))
    out['visor'] = ('body', 'visor', visor, .003, 4, 160, plain((.012, .016, .02), .09, vary=0), w_bone('head'))
    for side in (1, -1):
        p0 = np.array([.052 * side, 1.602, .128])
        ax = unit(np.array([.72 * side, -.32, .6]))
        fl = Shape().cyl(p0, p0 + ax * .062, .041).cyl(p0 + ax * .05, p0 + ax * .072, .033)
        out['filter' + 'LR'[side < 0]] = ('body', 'gear', fl, .0025, 2, 200, filter_detail(p0, ax), w_bone('head'))

    belt = Shape()
    belt.tube([(0, 1.044, 0), (0, 1.09, 0)], [[.193, .153], [.193, .153]], seg=48)
    out['belt'] = ('body', 'gear', belt, .004, 2, 220, plain((.07, .065, .05), .8, vary=.25), w_chains([torso]))
    out['buckle'] = ('body', 'gear', Shape().box((0, 1.067, .152), (.06, .05, .022)).box((0, 1.067, .162), (.03, .028, .012)), .0025, 2, 60,
                     plain((.42, .4, .34), .38, metal=1, vary=.2), w_chains([torso]))
    for side in (1, -1):
        m = np.array([side, 1, 1])
        s = 'LR'[side < 0]
        tp = Shape().tube([(SH + D * .472) * m, (SH + D * .525) * m], [.054, .049], seg=24)
        out['tapeWrist' + s] = ('body', 'gear', tp, .003, 2, 70, tape_detail(SH * m, D * m), w_chains([armL if side > 0 else armR]))
        tp = Shape().tube([(LEGX * side, .268, 0), (LEGX * side, .318, 0)], [[.075, .081], [.077, .083]], seg=28)
        out['tapeAnkle' + s] = ('body', 'gear', tp, .003, 2, 80, tape_detail(np.zeros(3), np.array([0, 1., 0])), w_chains([legL if side > 0 else legR]))
    return out

def snapped(bvh, pts, offset, sub=6, keep=lambda p: False):
    """Lay a path on the high-poly suit: resample, pull each point onto the surface, lift it off."""
    pts = catmull(np.asarray(pts, float), sub)
    out, nrm = [], []
    for p in pts:
        loc, n, _, _ = bvh.find_nearest(Vector(to_bl(p)))
        n = to_game(np.array(n))
        if keep(p):
            out.append(p)
        else:
            out.append(to_game(np.array(loc)) + n * offset)
        nrm.append(n)
    return np.array(out), np.array(nrm)

def strap(bvh, pts, width=.021, thick=.0065, keep=lambda p: False):
    path, nrm = snapped(bvh, pts, thick + .002, keep=keep)
    for i in range(3):                                         # relax the kinks the snapping leaves
        path[1:-1] = .5 * path[1:-1] + .25 * (path[:-2] + path[2:])
        nrm[1:-1] = unit(.5 * nrm[1:-1] + .25 * (nrm[:-2] + nrm[2:]))
    s = Shape()
    s.tube(path, [[width, thick]] * len(path), ref=nrm, seg=10)
    return s

def kit_shapes(bvh):
    out = {}
    canvas, dark, webbing = (.13, .14, .095), (.085, .09, .065), (.045, .045, .038)
    behind = lambda p: p[2] < -.13
    def harness(top, bottom):
        s = Shape()
        for side in (1, -1):
            pts = np.array([[.1, top, -.17], [.105, 1.535, -.07], [.11, 1.52, .06], [.118, 1.41, .16], [.13, 1.28, .17],
                            [.175, 1.17, .09], [.2, 1.13, -.05], [.15, bottom, -.17]]) * np.array([side, 1, 1])
            s.merge(strap(bvh, pts, keep=behind))
        s.merge(strap(bvh, [(-.115, 1.385, .165), (-.05, 1.39, .17), (.05, 1.39, .17), (.115, 1.385, .165)], width=.012, thick=.005))
        return s
    # backpack: soft main bag, lid, pockets, bedroll, shoulder straps and a chest strap
    bag = Shape().box((0, 1.29, -.262), (.31, .40, .175)).box((0, 1.2, -.36), (.22, .2, .05))
    for side in (1, -1):
        bag.box((.168 * side, 1.2, -.262), (.05, .2, .115))
    out['pack_bag'] = ('kit_pack', 'gear', bag, .005, 7, 520, plain(canvas, .85, vary=.3, seed=2), w_bone('chest'))
    lid = Shape().box((0, 1.475, -.262), (.325, .1, .19), rot=(-.12, 0, 0)).box((0, 1.41, -.352), (.2, .07, .02))
    out['pack_lid'] = ('kit_pack', 'gear', lid, .005, 5, 200, plain(dark, .85, vary=.3, seed=3), w_bone('chest'))
    roll = Shape().cyl((-.19, 1.575, -.255), (.19, 1.575, -.255), .058, ref=(0, 1, 0))
    out['pack_roll'] = ('kit_pack', 'gear', roll, .004, 4, 200, plain((.21, .225, .25), .9, vary=.35, seed=6), w_bone('chest'))
    ties = Shape()
    for sx in (-.1, .1):
        ties.cyl((sx - .012, 1.575, -.255), (sx + .012, 1.575, -.255), .063, ref=(0, 1, 0))
        ties.box((sx, 1.44, -.36), (.022, .13, .014))
        ties.box((sx, 1.4, -.368), (.032, .028, .014))
    out['pack_ties'] = ('kit_pack', 'gear', ties, .003, 2, 180, plain(webbing, .7, vary=.2), w_bone('chest'))
    out['pack_straps'] = ('kit_pack', 'gear', harness(1.46, 1.12), .003, 2, 420, plain(webbing, .75, vary=.2), w_bone('chest'))

    # air tank: steel cylinder on a back plate, valve, bands, hose to a regulator on the chest
    tank = Shape()
    rows = np.array([[1.045, .03], [1.065, .066], [1.11, .083], [1.42, .083], [1.47, .066], [1.5, .03]])
    tank.tube(np.stack([np.zeros(6), rows[:, 0], np.full(6, -.27)], 1), rows[:, 1], sub=3, seg=32)
    out['tank_bottle'] = ('kit_tank', 'gear', tank, .004, 3, 300, plain((.36, .075, .05), .42, metal=.15, vary=.3, seed=8), w_bone('chest'))
    metal = Shape().cyl((0, 1.49, -.27), (0, 1.56, -.27), .024, ref=(1, 0, 0)).cyl((-.05, 1.55, -.27), (.05, 1.55, -.27), .017, ref=(0, 1, 0))
    for yy in (1.16, 1.38):
        metal.cyl((0, yy - .014, -.27), (0, yy + .014, -.27), .087, ref=(1, 0, 0), seg=32)
    metal.cyl((-.12, 1.4, .165), (-.12, 1.395, .205), .033)
    out['tank_metal'] = ('kit_tank', 'gear', metal, .003, 2, 260, plain((.42, .41, .38), .38, metal=1, vary=.25), w_bone('chest'))
    plate = Shape().box((0, 1.28, -.185), (.25, .38, .03))
    out['tank_plate'] = ('kit_tank', 'gear', plate, .004, 3, 80, plain((.06, .06, .058), .6, vary=.2), w_bone('chest'))
    hose, _ = snapped(bvh, [(0, 1.555, -.27), (-.07, 1.6, -.2), (-.135, 1.56, -.08), (-.13, 1.52, .05), (-.122, 1.44, .15), (-.12, 1.41, .17)], .016,
                      keep=lambda p: p[2] < -.1)
    out['tank_hose'] = ('kit_tank', 'gear', Shape().tube(hose, .0125, seg=10), .003, 2, 140, plain((.03, .03, .03), .55, vary=.1), w_bone('chest'))
    out['tank_straps'] = ('kit_tank', 'gear', harness(1.44, 1.13), .003, 2, 420, plain(webbing, .75, vary=.2), w_bone('chest'))

    # head lamp on an elastic band
    a = np.linspace(0, TAU, 48, endpoint=False)
    ring = np.stack([.125 * np.cos(a), np.full(48, 1.742) - .012 * np.sin(a), -.005 + .14 * np.sin(a)], 1)
    path, nrm = [], []
    for p in ring:
        loc, n, _, _ = bvh.find_nearest(Vector(to_bl(p)))
        n = to_game(np.array(n))
        path.append(to_game(np.array(loc)) + n * .006)
        nrm.append(n)
    band = Shape().tube(np.array(path), [[.012, .005]] * 48, ref=np.array(nrm), seg=10, closed=True)
    band.box((0, 1.735, -.158), (.06, .04, .03))
    out['lamp_band'] = ('kit_lamp', 'gear', band, .0025, 2, 220, plain((.05, .05, .055), .7, vary=.2), w_bone('head'))
    lamp = Shape().cyl((0, 1.745, .125), (0, 1.74, .172), .03, .036)
    def lamp_detail(ob):
        P = get_v(ob.data)
        lens = (P[:, 2] > .168) & (np.hypot(P[:, 0], P[:, 1] - 1.74) < .028)
        attrs(ob, np.where(lens[:, None], np.array([.95, .9, .62]), np.array([.07, .07, .075])), np.where(lens, .15, .45))
    out['lamp_body'] = ('kit_lamp', 'gear', lamp, .002, 2, 110, lamp_detail, w_bone('head'))

    # belt pouches and a canteen
    pouches, flaps = Shape(), Shape()
    for side in (1, -1):
        c = np.array([.158 * side, .99, .1])
        yaw = math.atan2(c[0], c[2] + .06)
        pouches.box(c, (.1, .125, .06), rot=(0, yaw, 0))
        flaps.box(c + np.array([.004 * side, .045, .003]), (.108, .05, .068), rot=(0, yaw, 0))
        flaps.box(c + np.array([.022 * side, .01, .024]), (.02, .03, .02), rot=(0, yaw, 0))
    pouches.box((.13, .99, -.155), (.11, .1, .05), rot=(0, 2.45, 0))
    out['pouch_bags'] = ('kit_pouches', 'gear', pouches, .003, 4, 300, plain(canvas, .85, vary=.3, seed=5), w_bone('hips'))
    out['pouch_flaps'] = ('kit_pouches', 'gear', flaps, .003, 3, 160, plain(dark, .85, vary=.3, seed=7), w_bone('hips'))
    can = Shape().ellipsoid((-.135, .975, -.145), (.058, .078, .042), rot=(0, -.75, 0)).cyl((-.135, 1.04, -.145), (-.135, 1.075, -.145), .018, ref=(1, 0, 0))
    out['pouch_canteen'] = ('kit_pouches', 'gear', can, .003, 3, 160, plain((.17, .2, .15), .5, metal=.6, vary=.3, seed=9), w_bone('hips'))
    return out

# ------------------------------------------------------------------ build
def build_model(tex_dir):
    log('building high-poly pieces')
    pieces = []
    def make(specs):
        for name, (group, mat, shape, vox, smooth, tris, detail, wfn) in specs.items():
            hi = voxel(shape, 'hi_' + name, vox, smooth)
            detail(hi)
            v, t = decimated(hi, tris)
            pieces.append(dict(name=name, group=group, mat=mat, hi=hi, v=v, t=t, W=limit_weights(wfn(v))))
            log('  %-14s high %7d tris -> low %5d' % (name, len(get_tris(hi.data)), len(t)))
    make(body_shapes())
    suit_hi = pieces[0]['hi']
    bvh = BVHTree.FromPolygons([tuple(v.co) for v in suit_hi.data.vertices], [tuple(p.vertices) for p in suit_hi.data.polygons])
    make(kit_shapes(bvh))

    # one atlas for everything
    offs, n = [], 0
    for p in pieces:
        offs.append(n)
        n += len(p['v'])
    allv = np.vstack([p['v'] for p in pieces])
    allt = np.vstack([p['t'] + o for p, o in zip(pieces, offs)])
    log('unwrapping', len(allt), 'triangles')
    uv = unwrap(allv, allt)
    k = 0
    for p in pieces:
        p['uv'] = uv[k:k + len(p['t'])]
        k += len(p['t'])

    groups = {}
    for p in pieces:
        groups.setdefault(p['group'], []).append(p)
    def merged(ps):
        o, n = [], 0
        for p in ps:
            o.append(n)
            n += len(p['v'])
        return (np.vstack([p['v'] for p in ps]), np.vstack([p['t'] + oo for p, oo in zip(ps, o)]), np.vstack([p['uv'] for p in ps]),
                np.concatenate([np.full(len(p['t']), MATS.index(p['mat'])) for p in ps]), np.vstack([p['W'] for p in ps]))

    # bake high -> low, group by group (the suit on its own so nothing else bleeds into it)
    imgs = {'normal': new_image('b_normal', TEX, (.5, .5, 1, 1)), 'ao': new_image('b_ao', TEX, (1, 1, 1, 1)),
            'col': new_image('b_col', TEX, (.5, .5, .5, 1)), 'rm': new_image('b_rm', TEX, (0, .6, 0, 1))}
    if not QUICK:
        setup_cycles()
        bmat, att = bake_material()
        tmat, nodes = target_material(imgs)
        for p in pieces:
            p['hi'].data.materials.append(bmat)
        sets = [('suit', [p for p in pieces if p['name'] == 'suit']), ('attach', [p for p in groups['body'] if p['name'] != 'suit'])]
        sets += [(g, ps) for g, ps in groups.items() if g != 'body']
        for gname, ps in sets:
            v, t, u, fm, W = merged(ps)
            low = mesh_object('low_' + gname, v, t.tolist())
            low.data.shade_smooth()
            low.data.uv_layers.new(name='UVMap').data.foreach_set('uv', u.ravel())
            low.data.materials.append(tmat)
            highs = [p['hi'] for p in ps]
            for p in pieces:                                   # kits do not shadow the body or each other
                p['hi'].hide_render = not (p['group'] == 'body' or any(p is q for q in ps))
            att.attribute_name = 'col'
            bake_pass('NORMAL', low, highs, tmat.node_tree, nodes['normal'], samples=4)
            bake_pass('AO', low, highs, tmat.node_tree, nodes['ao'], samples=48)
            bake_pass('EMIT', low, highs, tmat.node_tree, nodes['col'], samples=2)
            att.attribute_name = 'rm'
            bake_pass('EMIT', low, highs, tmat.node_tree, nodes['rm'], samples=2)
            me = low.data
            bpy.data.objects.remove(low)
            bpy.data.meshes.remove(me)
            log('  baked', gname)
    nrm, ao, col, rm = (pixels(imgs[k])[:, :, :3] for k in ('normal', 'ao', 'col', 'rm'))
    aov = np.clip(ao[:, :, :1], 0, 1)
    shade = 1 - .7 * (1 - aov) ** 1.1
    base = save_png('hazmat_basecolor', srgb(col * shade), os.path.join(tex_dir, 'hazmat_basecolor.png'), True)
    normal = save_png('hazmat_normal', np.clip(nrm, 0, 1), os.path.join(tex_dir, 'hazmat_normal.png'), False)
    orm = save_png('hazmat_orm', np.clip(np.dstack([aov, rm[:, :, 1:2], rm[:, :, 2:3]]), 0, 1), os.path.join(tex_dir, 'hazmat_orm.png'), False)
    for p in pieces:
        me = p['hi'].data
        bpy.data.objects.remove(p['hi'])
        bpy.data.meshes.remove(me)

    mats = [pbr_material(n, base, normal, orm, tint=SUIT_TINT if n == 'suit' else None) for n in MATS]
    arm = make_armature('hazmat', [(b, PARENTS[b], REST[b]) for b in BONES])
    objs = [arm]
    for g, ps in groups.items():
        v, t, u, fm, W = merged(ps)
        used = sorted(set(fm.tolist())) if g != 'body' else list(range(len(MATS)))
        remap = {m: i for i, m in enumerate(used)}
        ob = skinned_object(g, v, t, u, [mats[m] for m in used], [remap[m] for m in fm.tolist()], W, BONES, arm)
        objs.append(ob)
        log('  %-12s %5d triangles, %5d vertices' % (g, len(t), len(v)))
    return objs

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    blend = os.path.join(CACHE, 'hazmat_model.blend') if CACHE else None
    if blend and os.path.exists(blend):
        bpy.ops.wm.open_mainfile(filepath=blend)
        objs = [bpy.data.objects['hazmat']] + [o for o in bpy.data.objects if o.type == 'MESH']
        log('reused', blend)
    else:
        tex_dir = CACHE or tempfile.mkdtemp(prefix='hazmat_tex_')
        os.makedirs(tex_dir, exist_ok=True)
        objs = build_model(tex_dir)
        if blend:
            bpy.ops.wm.save_as_mainfile(filepath=blend)
    arm = objs[0]
    rig = make_rig()
    clips = write_clips(arm, rig)
    log('clips', clips)
    export_glb(OUT, objs)
    if PREVIEW:
        previews(arm, objs, clips)

def previews(arm, objs, clips):
    os.makedirs(PREVIEW, exist_ok=True)
    cam = preview_scene()
    by = {o.name: o for o in objs}
    def kit(*names):
        for n, o in by.items():
            if n.startswith('kit_'):
                o.hide_render = n not in names
    views = {'front': ((0, 1.0, 4.6), (0, .92, 0)), 'side': ((4.6, 1.0, 0), (0, .92, 0)), 'back': ((-1.6, 1.3, -4.3), (0, .92, 0)),
             'game': ((1.9, 3.9, 3.0), (0, .85, 0)), 'face': ((.5, 1.7, 1.25), (0, 1.56, 0))}
    if '--no-turn' not in argv:
        shots = []
        for kits in ((), ('kit_pack', 'kit_pouches'), ('kit_tank', 'kit_lamp')):
            kit(*kits)
            for v in ('front', 'side', 'back', 'game'):
                aim(cam, *views[v], lens=85)
                f = os.path.join(PREVIEW, 'turn_%s_%s.png' % ('-'.join(k[4:] for k in kits) or 'plain', v))
                render(f)
                shots.append(f)
        sheet(shots, os.path.join(PREVIEW, 'turnaround.png'), 4)
        kit('kit_lamp')
        bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 900, 900
        aim(cam, *views['face'], lens=70)
        render(os.path.join(PREVIEW, 'face.png'))
        aim(cam, (1.5, 1.6, 2.6), (0, 1.15, 0), lens=70)
        render(os.path.join(PREVIEW, 'upper.png'))
        aim(cam, (1.2, 1.0, 2.4), (0, .4, 0), lens=70)
        render(os.path.join(PREVIEW, 'lower.png'))
    kit('kit_pack', 'kit_pouches')
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 380, 470
    only = opt('--clips')
    for name, dur in clips.items():
        if only and name not in only.split(','):
            continue
        arm.animation_data.action = bpy.data.actions[name]
        n = int(round(dur * 30))
        shots = []
        for row, (eye, lens) in enumerate((((4.6, 1.0, .6), 60), ((1.9, 3.9, 3.0), 60))):
            for i in range(7):
                sc.frame_set(int(round(i * n / 7)))
                aim(cam, eye, (0, .8, 0), lens=lens)
                f = os.path.join(PREVIEW, 'clip_%s_%d_%d.png' % (name, row, i))
                render(f)
                shots.append(f)
        sheet(shots, os.path.join(PREVIEW, 'clip_%s.png' % name), 7)
        for f in shots:
            os.remove(f)
    arm.animation_data.action = None

main()
