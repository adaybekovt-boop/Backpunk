# Skeleton and animation clips for the hazmat person. Poses are written in the game's axes with the
# arms hanging down (Euler XYZ as three.js applies it): thigh x<0 swings the leg forward, shin x>0
# bends the knee, upper arm x<0 raises the arm forward, forearm x<0 bends the elbow, y turns left.
# Feet and (where it matters) hands are placed with two-bone IK so feet stay planted.
from common import *
from math import sin, cos

ARM_ANGLE = math.radians(40)
_d = Vector((sin(ARM_ANGLE), -cos(ARM_ANGLE), 0))
_s = Vector((.2, 1.455, 0))
REST = {'hips': (0, .97, 0), 'spine': (0, 1.09, 0), 'chest': (0, 1.27, 0), 'neck': (0, 1.52, 0), 'head': (0, 1.6, 0),
        'upperArmL': tuple(_s), 'foreArmL': tuple(_s + _d * .29), 'handL': tuple(_s + _d * .55),
        'thighL': (.105, .93, 0), 'shinL': (.105, .5, 0), 'footL': (.105, .08, 0)}
for k in [k for k in REST if k.endswith('L')]:
    v = REST[k]
    REST[k[:-1] + 'R'] = (-v[0], v[1], v[2])
PARENTS = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
           'upperArmL': 'chest', 'foreArmL': 'upperArmL', 'handL': 'foreArmL',
           'upperArmR': 'chest', 'foreArmR': 'upperArmR', 'handR': 'foreArmR',
           'thighL': 'hips', 'shinL': 'thighL', 'footL': 'shinL',
           'thighR': 'hips', 'shinR': 'thighR', 'footR': 'shinR'}

def make_rig():
    return Rig(REST, PARENTS, ARM_ANGLE,
               arms=[('upperArmL', 'foreArmL', 'handL', 1), ('upperArmR', 'foreArmR', 'handR', -1)],
               legs=[('thighL', 'shinL', 'footL', 1), ('thighR', 'shinR', 'footR', -1)])

def breath(u, n=2):
    x = TAU * n * u
    return sin(x - .5 * sin(x))

def stand():
    return {'rootPos': (0, .955, 0), 'hips': (0, 0, 0), 'spine': (.03, 0, 0), 'chest': (.04, 0, 0), 'neck': (.07, 0, 0), 'head': (-.05, 0, 0),
            'upperArmL': (.05, 0, .12), 'foreArmL': (-.3, 0, 0), 'handL': (-.08, 0, 0),
            'upperArmR': (.05, 0, -.12), 'foreArmR': (-.3, 0, 0), 'handR': (-.08, 0, 0),
            'footL@': dict(pos=(.115, .08, .01), yaw=.14), 'footR@': dict(pos=(-.115, .08, -.01), yaw=-.14)}

def idle(t):
    u = t / 4
    b, b2 = breath(u), breath(u - .04)
    shift = pulse(u, .06, .3, .52, .8)                       # settle onto the left leg and back
    look = .45 * pulse(u, .3, .43, .6, .74) - .25 * pulse(u, .76, .84, .9, .985)
    lookn = .45 * pulse(u - .03, .3, .43, .6, .74) - .25 * pulse(u - .03, .76, .84, .9, .985)
    p = stand()
    p['rootPos'] = (.03 * shift - .006, .955 - .007 * shift + .003 * b, 0)
    p['hips'] = (0, .04 * shift, .04 * shift)
    p['spine'] = (.03 - .008 * b, -.02 * shift, -.03 * shift)
    p['chest'] = (.04 - .022 * b, 0, -.015 * shift)
    p['neck'] = (.07 + .01 * b, .35 * lookn, 0)
    p['head'] = (-.05 + .04 * abs(look), .65 * look, .03 * shift)
    p['upperArmL'] = (.05 + .02 * b2 + .03 * shift, 0, .12 + .012 * b)
    p['foreArmL'] = (-.3 - .05 * shift, 0, 0)
    p['upperArmR'] = (.05 + .02 * b2 - .02 * shift, 0, -.12 - .012 * b)
    p['foreArmR'] = (-.3 + .04 * shift - .03 * b2, 0, 0)
    return p

RUN_T, RUN_V = .7, 3.4
def run(t):
    u = (t / RUN_T) % 1
    c, s = cos(TAU * u), sin(TAU * u)
    cl = cos(TAU * (u - .06))
    ac = cos(TAU * (u - .1))
    duty = .32
    travel = RUN_V * duty * RUN_T
    p = {'rootPos': (.012 * sin(TAU * (u - .1)), .895 - .032 * cos(2 * TAU * (u - .09)), 0),
         'hips': (.06, -.13 * c, .04 * s),
         'spine': (.12, .1 * cl, -.03 * s), 'chest': (.08, .14 * cl, 0),
         'neck': (-.06, -.055 * cl, 0), 'head': (-.1, -.055 * cl, 0),
         'upperArmL': (-.05 + .55 * ac, -.25, .16), 'foreArmL': (-1.45 + .25 * ac, 0, 0), 'handL': (-.1, 0, 0),
         'upperArmR': (-.05 - .55 * ac, .25, -.16), 'foreArmR': (-1.45 - .25 * ac, 0, 0), 'handR': (-.1, 0, 0),
         'footL@': gait_foot(u, duty, .40, travel, -.1, .9, .3, .085, yaw=.05, swing_back=.1),
         'footR@': gait_foot((u + .5) % 1, duty, .40, travel, -.1, .9, .3, -.085, yaw=-.05, swing_back=.1)}
    return p

CARRY_T, CARRY_V = .9, 1.5
def carry(t):
    u = (t / CARRY_T) % 1
    c = cos(TAU * u)
    cl = cos(TAU * (u - .08))
    roll = sin(TAU * (u - .05))
    duty = .62
    travel = CARRY_V * duty * CARRY_T
    p = {'rootPos': (.02 * roll, .915 - .016 * cos(2 * TAU * (u - .03)), -.02),
         'hips': (-.03, -.09 * c, .035 * roll),
         'spine': (-.07, .05 * cl, -.02 * roll), 'chest': (-.05, .05 * cl, -.01 * roll),
         'neck': (.06, -.03 * cl, 0), 'head': (.06, -.03 * cl, 0),
         'handL@': dict(pos=(.235, 1.085, .34), space='chest', pole=(.7, -.6, -.5)), 'handL': (0, 0, 0),
         'handR@': dict(pos=(-.235, 1.085, .34), space='chest', pole=(-.7, -.6, -.5)), 'handR': (0, 0, 0),
         'footL@': gait_foot(u, duty, .44, travel, -.3, .85, .1, .11, yaw=.08, flat=(.15, .55)),
         'footR@': gait_foot((u + .5) % 1, duty, .44, travel, -.3, .85, .1, -.11, yaw=-.08, flat=(.15, .55))}
    return p

def work(t):
    u = (t / 1.4) % 1
    top, hit = (-.3, 1.08, .4), (-.17, .57, .46)
    keys = [(0, hit), (.16, add(hit, (-.01, .03, -.02))), (.5, top), (.6, add(top, (-.01, .03, -.03))), (.72, hit, 'in3'),
            (.79, add(hit, (0, .04, -.01)), 'out'), (1, hit)]
    hand = keyed(u, keys)
    k = (hand[1] - hit[1]) / (top[1] - hit[1])
    kl = (keyed((u - .05) % 1, keys)[1] - hit[1]) / (top[1] - hit[1])
    dip = pulse(u, .72, .75, .76, .88)
    return {'rootPos': (.01 * kl, .54 + .02 * kl, -.05 - .02 * kl),
            'hips': (.15, 0, 0), 'spine': (.3 - .1 * kl + .04 * dip, -.1 * kl, 0), 'chest': (.25 - .1 * kl + .03 * dip, -.12 * kl, 0),
            'neck': (-.05, .05 * kl, 0), 'head': (-.1 + .08 * kl + .06 * dip, .08 * kl, 0),
            'handR@': dict(pos=hand, pole=(-.6, -.4, -.7)), 'handR': (-.45 * k + .2 * dip, 0, 0),
            'handL@': dict(pos=(.15, .63 + .01 * kl, .24), pole=(.8, -.3, -.5)), 'handL': (-.3, 0, 0),
            'footR@': dict(pos=(-.13, .13, -.47), pitch=1.25, pole=(0, -.3, 1)),
            'footL@': dict(pos=(.15, .08, .3), yaw=.2, pole=(.25, 0, 1))}

def plant_flag(rig):
    _, _, P = rig.solve(stand())
    h0 = {s: tuple(P['hand' + s]) for s in 'LR'}
    gR, gL = (-.035, 1.28, .40), (.035, 1.06, .41)
    def path(g, h, lag):
        o = lambda dy, dz=0: (g[0], g[1] + dy, g[2] + dz)
        return [(0, h), (.38 + lag, g), (.85, o(.36, -.05)), (.95, o(.38, -.06)), (1.13, o(-.2, .02), 'in3'), (1.25, o(-.16, .02), 'out'),
                (1.6, o(-.22, .02)), (1.78 + lag, o(-.22, .02)), (2.1 + lag, (g[0] * 6, g[1] - .2, g[2] - .12)), (2.5 + lag * 2, h, 'out'), (2.6, h)]
    def fn(t):
        p = stand()
        p['rootPos'] = (0,
                        keyed(t, [(0, .955), (.3, .935), (.85, .972), (.95, .975), (1.13, .80, 'in3'), (1.25, .83, 'out'), (1.6, .8), (1.8, .81), (2.3, .965, 'over'), (2.6, .955)]),
                        keyed(t, [(0, 0), (.9, -.02), (1.13, .05), (1.7, .05), (2.4, 0)]))
        p['spine'] = (keyed(t, [(0, .03), (.3, .08), (.9, -.1), (1.13, .42, 'in3'), (1.25, .36, 'out'), (1.6, .44), (1.8, .42), (2.35, -.02), (2.6, .03)]), 0, 0)
        p['chest'] = (keyed(t, [(0, .04), (.9, -.06), (1.16, .2, 'in3'), (1.7, .22), (2.42, 0), (2.6, .04)]), 0, 0)
        p['neck'] = (keyed(t, [(0, .07), (.9, -.1), (1.2, .1), (1.8, .1), (2.3, -.08), (2.6, -.04)]), 0, 0)
        p['head'] = (keyed(t, [(0, -.05), (.4, -.2), (.9, -.35), (1.18, .1), (1.75, .15), (2.25, -.3), (2.6, -.22)]), 0, 0)
        p['handR@'] = dict(pos=keyed(t, path(gR, h0['R'], 0)), pole=(-.6, -.5, -.6))
        p['handL@'] = dict(pos=keyed(t, path(gL, h0['L'], .05)), pole=(.6, -.5, -.6))
        return p
    return fn

def sit(t):
    u = t / 6
    b = breath(u)
    rock = sin(TAU * u)
    lift = pulse(u, .48, .6, .72, .9)
    return {'rootPos': (0, .18, 0), 'hips': (-.3 + .02 * rock, 0, 0),
            'spine': (.5 + .03 * rock - .012 * b - .1 * lift, 0, 0), 'chest': (.45 - .02 * b - .1 * lift, 0, 0),
            'neck': (.25 - .15 * lift, .15 * lift, 0), 'head': (.22 - .3 * lift, .3 * lift, 0),
            'footL@': dict(pos=(.1, .08, .42), yaw=.1, pole=(.15, 1, .3)), 'footR@': dict(pos=(-.1, .08, .4), yaw=-.1, pole=(-.15, 1, .3)),
            'handL@': dict(pos=(-.05, .36, .455), pole=(1, -.6, -.2)), 'handL': (0, 0, 0),
            'handR@': dict(pos=(.05, .32, .465), pole=(-1, -.6, -.2)), 'handR': (0, 0, 0)}

def rest(t):
    u = t / 6
    b = breath(u)
    warm = pulse(u, .5, .62, .78, .92)                        # reaches a hand toward the fire
    look = pulse(u, .1, .2, .32, .42)
    hr = tuple(a + (c - a) * warm for a, c in zip((-.17, .5, .4), (-.12, .6, .5)))
    return {'rootPos': (0, .18, 0), 'hips': (-.28, .12, 0),
            'spine': (.3 - .01 * b, -.05, 0), 'chest': (.26 - .02 * b + .05 * warm, -.05, 0),
            'neck': (.1, .12 * look - .05, 0), 'head': (.1 - .08 * warm, .25 * look - .05, 0),
            'footR@': dict(pos=(-.17, .08, .4), yaw=-.1, pole=(-.3, 1, .2)),
            'footL@': dict(pos=(-.02, .1, .3), yaw=-1.2, pitch=.3, pole=(1, .25, .4)),
            'handR@': dict(pos=hr, pole=(-.7, -.6, -.3)), 'handR': (-.5 * warm + .3, 0, 0),
            'handL@': dict(pos=(.33, .3, .2), pole=(.8, -.2, -.6)), 'handL': (.2, 0, 0)}

def defend(t):
    u = t / 1.6
    def sw(g, w, h, f):
        return keyed(u, [(0, g), (.3, w), (.4, add(w, (-.02, .02, -.02))), (.52, h, 'in3'), (.62, f, 'out'), (1, g)])
    R = sw((-.14, 1.05, .26), (-.34, 1.28, -.02), (.0, 1.04, .44), (.08, .98, .42))
    L = sw((.0, 1.14, .38), (-.2, 1.37, .12), (.14, 1.1, .47), (.22, 1.02, .42))
    tw = lambda x: keyed(x % 1, [(0, -.1), (.3, -.5), (.4, -.55), (.52, .25, 'in3'), (.62, .35, 'out'), (1, -.1)])
    twist, lead = tw(u), tw(u + .03)
    push = keyed(u, [(0, 0), (.4, 0), (.52, 1, 'in3'), (.66, .8), (1, 0)])
    return {'rootPos': (0, keyed(u, [(0, .87), (.3, .89), (.52, .83, 'in3'), (.64, .84), (1, .87)]),
                        keyed(u, [(0, -.02), (.3, -.09), (.4, -.1), (.52, .07, 'in3'), (.62, .09, 'out'), (1, -.02)])),
            'hips': (.05, -.35 + .35 * lead, 0), 'spine': (.12, .3 * twist, 0), 'chest': (.08 + .08 * push, .4 * twist, 0),
            'neck': (-.03, .15 - .3 * twist, 0), 'head': (-.05, .2 - .4 * twist, 0),
            'handR@': dict(pos=R, pole=(-.6, -.5, -.5)), 'handR': (-.3, 0, 0),
            'handL@': dict(pos=L, pole=(.6, -.6, -.3)), 'handL': (-.3, 0, 0),
            'footL@': dict(pos=(.14, .08, .26), yaw=.1),
            'footR@': dict(pos=(-.18, .08 + .05 * push, -.28), yaw=-.75, pitch=.45 * push)}

def write_clips(arm, rig):
    clips = {'idle': (4, idle, True), 'run': (RUN_T, run, True), 'carry': (CARRY_T, carry, True), 'work': (1.4, work, True),
             'plant-flag': (2.6, plant_flag(rig), False), 'sit': (6, sit, True), 'rest': (6, rest, True), 'defend': (1.6, defend, True)}
    for name, (dur, fn, loop) in clips.items():
        write_action(arm, rig, name, dur, fn, loop=loop)
    return {n: c[0] for n, c in clips.items()}
