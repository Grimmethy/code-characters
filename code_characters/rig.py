"""Bones and movement. The character is built standing; each movement is a function that says how every bone is turned at a moment.

Axes while building: x to the character's left, y to the back, z up. The character looks along minus y.
A bone turns everything that is tied to it. `weights` says how strongly each point is tied to which bone.
"""
import math
from collections import namedtuple
from functools import partial

import numpy as np

from .shapes import norm, turn

HIP, KNEE, ANKLE = 15.5, 8.6, 2.0
THIGH, SHIN = HIP - KNEE, KNEE - ANKLE

# name: (parent, where it turns)
BONES = {
    "hips": (None, (0, .2, HIP)),
    "chest": ("hips", (0, .2, 17.0)),
    "head": ("chest", (0, -.3, 24.6)),
    "hair": ("head", (0, .6, 33.0)),
    "hat": ("head", (0, .6, 37.5)),
    "pack": ("chest", (0, 3.0, 21.0)),
    "lantern": ("pack", (8.8, 3.7, 20.1)),
    "armR": ("chest", (-3.0, .2, 23.2)), "foreR": ("armR", (-7.5, -1.6, 18.7)), "handR": ("foreR", (-9.6, -4.6, 19.6)),
    "armL": ("chest", (3.0, .2, 23.2)), "foreL": ("armL", (7.1, -1.6, 18.4)), "handL": ("foreL", (3.75, -4.0, 20.4)),
    "thighR": ("hips", (-2.75, .2, HIP)), "shinR": ("thighR", (-2.75, .2, KNEE)), "footR": ("shinR", (-2.75, .2, ANKLE)),
    "thighL": ("hips", (2.75, .2, HIP)), "shinL": ("thighL", (2.75, .2, KNEE)), "footL": ("shinL", (2.75, .2, ANKLE)),
}
NAMES = list(BONES)
REST = {n: np.array(p, float) for n, (_, p) in BONES.items()}
STAFF = norm(np.array([-3.6, -1.0, 16.0]))          # how the standing character holds what is in the right hand
FIST = norm(np.array([.4, -.3, 1.0]))


# How somebody carries themselves, on top of every movement: chest forward, knees bent, head to one side, shoulders to one
# side, and how much of a wobble there is in it.
Way = namedtuple("Way", "lean crouch tilt slump wobble", defaults=(0., 0., 0., 0., 1.))
GNOME, GOBLIN = Way(), Way(lean=15., crouch=2.4, tilt=9., slump=6., wobble=1.8)


def ease(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def weights(points, part):
    """For each point: two bones and how much the second one counts. part = the name the point was built under."""
    first, second, share = np.zeros(len(points), int), np.zeros(len(points), int), np.zeros(len(points))
    x, y, z = points.T
    ix = NAMES.index

    def tie(mask, a, b=None, w=0.):
        first[mask] = ix(a)
        second[mask] = ix(b or a)
        share[mask] = np.broadcast_to(w, len(points))[mask] if b else 0

    for name in ("pack", "lantern", "handR", "handL", "footR", "footL", "shinR", "shinL", "thighR", "thighL"):
        tie(part == name, name)
    tie(part == "body", "hips", "chest", ease(15, 21, z))
    tie(part == "head", "chest", "head", ease(23.8, 25.6, z))
    tie(part == "hair", "head", "hair", np.clip((32.6 - z) / 10, 0, 1) ** 1.3 * (.3 + .7 * ease(-5, -1, y)))
    tie(part == "ear", "head", "hair", .75 * ease(5, 13, np.abs(x)))
    tie(part == "horn", "head")
    for s, side in (("R", x < 0), ("L", x >= 0)):       # cloth round the legs goes along with the nearest one
        tie((part == "skirt") & side, "hips", "thigh" + s, ease(16.5, 8.5, z) * np.clip(np.abs(x) / 2.2, 0, 1))
    tie(part == "hat", "head", "hat", np.clip((z - 35.5) / 6, 0, 1) ** 1.2)
    for s in "RL":
        to = lambda n: np.linalg.norm(points - REST[n + s], axis=1)
        tie(part == "sleeve" + s, "arm" + s, "fore" + s, ease(.44, .68, to("arm") / (to("arm") + to("hand"))))
    return first, second, share


def between(a, b):
    """The smallest turn that takes direction a to direction b."""
    a, b = norm(np.asarray(a, float)), norm(np.asarray(b, float))
    v, c = np.cross(a, b), float(a @ b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c + 1e-9)


def leg(R, move, side, ankle, pitch):
    """Put the ankle where it is asked to be: the hip and the knee follow from the lengths of the leg."""
    hip = REST["thigh" + side] + move
    d = np.array([hip[0], *ankle]) - hip
    D = min(np.linalg.norm(d), THIGH + SHIN - .02)
    lean = math.atan2(-d[1], -d[2])
    thigh = lean + math.acos(np.clip((THIGH ** 2 + D * D - SHIN ** 2) / (2 * THIGH * D), -1, 1))
    knee = hip + THIGH * np.array([0, -math.sin(thigh), -math.cos(thigh)])
    v = hip + norm(d) * D - knee
    R["thigh" + side] = turn(-math.degrees(thigh))
    R["shin" + side] = turn(-math.degrees(math.atan2(-v[1], -v[2])))
    R["foot" + side] = turn(-pitch)


def arm(R, side, hand, hold, elbow_way):
    """The hand goes to a place in front of the chest; the elbow bends towards elbow_way."""
    S, E, H = REST["arm" + side], REST["fore" + side], REST["hand" + side]
    a, b = np.linalg.norm(E - S), np.linalg.norm(H - E)
    d = np.asarray(hand, float) - S
    D = np.clip(np.linalg.norm(d), abs(a - b) + .05, a + b - .05)
    d = norm(d)
    along = (a * a + D * D - b * b) / (2 * D)
    way = np.asarray(elbow_way, float)
    way = norm(way - (way @ d) * d)
    elbow = S + d * along + way * math.sqrt(max(0, a * a - along * along))
    C = R["chest"]
    R["arm" + side] = C @ between(E - S, elbow - S)
    R["fore" + side] = C @ between(H - E, S + d * D - elbow)
    R["hand" + side] = C @ between(STAFF if side == "R" else FIST, hold)
    if side == "R":
        R["held"] = S + d * D, norm(np.asarray(hold, float))              # for a second hand on the same handle


# ---- running -------------------------------------------------------------------------------------------------------
RUN_LENGTH = 27.2      # ground covered in one run cycle (two steps)
#        moment, foot (forward is minus), ankle height, foot tilt (toe up is plus)
FOOT = np.array([(0, -4.6, 2.0, 14), (.07, -2.7, 2.0, 0), (.18, .3, 2.0, 0), (.28, 3.0, 2.3, -14), (.36, 5.2, 3.4, -42),
                 (.46, 7.2, 6.4, -68), (.58, 5.6, 8.4, -62), (.70, .6, 7.6, -30), (.82, -4.4, 5.9, 0), (.92, -6.2, 3.8, 18)])


def foot(u):
    """A soft curve through the table that closes on itself."""
    k = np.concatenate([FOOT - [1, 0, 0, 0], FOOT, FOOT + [1, 0, 0, 0]])
    i = np.searchsorted(k[:, 0], u, "right") - 1
    a, b, c, d = k[i - 1:i + 3]
    h = c[0] - b[0]
    t = (u - b[0]) / h
    m0, m1 = (c - a) / (c[0] - a[0]) * h, (d - b) / (d[0] - b[0]) * h
    return ((2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c + (t ** 3 - t * t) * m1)[1:]


def sole(pitch):
    """How high the ankle has to be so that a tilted boot does not sink into the ground."""
    y, z = np.array([-4.45, -3.6, 0, 1.4, 1.7]) - .2, np.array([.3, 0, 0, 0, .4]) - ANKLE
    r = math.radians(-pitch)
    return -(math.sin(r) * y + math.cos(r) * z).min()


def run(u, way=GNOME):
    w = 2 * math.pi
    beat = lambda lag: math.cos(2 * w * (u - .18 - lag))      # lowest with a foot under the body, highest in the air
    sway = math.cos(w * (u - .04))
    R, M = {}, {"hips": np.array([0, 0, -1.15 - .95 * beat(0) - .6 * way.crouch]), "pack": np.array([0, .1, .3 - .45 * beat(.07)])}
    R["hips"] = turn(3 + beat(.02), 4 * (way.wobble - 1) * sway, -3 * sway * way.wobble)
    R["chest"] = turn(10 + 2 * beat(.02) + .8 * way.lean, way.slump - 5 * (way.wobble - 1) * sway, 9 * sway)
    R["head"] = turn(3 + 2 * beat(.06), way.tilt * sway, -2 * sway)
    R["hair"] = R["head"] @ turn(17 + 8 * beat(.10), 4 * math.sin(w * (u - .1)), 0)
    R["hat"] = R["head"] @ turn(-12 - 7 * beat(.10), 0, 0)
    R["pack"] = R["chest"] @ turn(-2 - 2 * beat(.09), 0, 0)
    R["lantern"] = turn(18 + 16 * beat(.14), 0, 0)
    for s, o in (("R", 0.), ("L", .5)):
        y, z, p = foot((u + o) % 1)
        leg(R, M["hips"], s, (.2 + y, max(z, sole(p))), p)
    a = -sway
    arm(R, "R", (-8.4, -3.6 - 3.6 * a, 19.4 + 1.8 * a), (-.42, -1, .42 + .16 * a), (-.7, .9, -.5))
    arm(R, "L", (6.0, -3.4 + 3.4 * a, 19.6 - 1.8 * a), (.25, -.75, .8), (.7, .9, -.5))
    return R, M


def idle(u, way=GNOME):
    w = 2 * math.pi * u
    b = .5 - .5 * math.cos(w)
    R, M = {}, {"hips": np.array([0, 0, -.12 - .3 * b - way.crouch])}
    R["hips"] = np.eye(3)
    R["chest"] = turn(1.6 * b + way.lean, way.slump, 1.2 * math.sin(w))
    R["head"] = turn(-1.0 * b, 1.6 * way.wobble * math.sin(w) - way.tilt, 3.5 * way.wobble * math.sin(w))
    R["hair"] = R["head"] @ turn(1.8 * math.sin(w - .7), 2.2 * math.sin(w - .9), 0)
    R["hat"] = R["head"] @ turn(-2.0 * math.sin(w - .7), -2.4 * math.sin(w - 1), 0)
    R["pack"] = R["chest"]
    R["lantern"] = turn(4 * math.sin(w - .6), 3 * math.sin(w), 0)
    for s in "RL":
        leg(R, M["hips"], s, (.2, ANKLE), 0)
    arm(R, "R", REST["handR"] + [0, 0, .25 * b], STAFF, (-1, .5, -.8))
    arm(R, "L", REST["handL"] + [0, 0, .25 * b], FIST, (1, .5, -.8))
    return R, M


def jump(u, way=GNOME):
    """Crouch, fly, land. The height is part of the movement."""
    air = np.clip((u - .2) / .55, 0, 1)
    h = 13 * 4 * air * (1 - air)
    squat = 3.6 * (ease(0, .13, u) - ease(.13, .22, u) + ease(.74, .82, u) - ease(.82, 1, u))
    tuck = ease(.24, .42, u) - ease(.55, .74, u)
    up = ease(.1, .3, u) - ease(.6, .9, u)
    R, M = {}, {"hips": np.array([0, 0, h - squat - .12 - way.crouch * (1 - tuck)])}
    R["hips"] = turn(2.2 * squat)
    R["chest"] = turn(5.5 * squat + 4 * tuck + way.lean, way.slump)
    R["head"] = turn(1.5 * squat - 6 * up, -way.tilt)
    fall = ease(.45, .7, u) - ease(.76, .95, u)
    R["hair"] = R["head"] @ turn(12 * up + 26 * fall)
    R["hat"] = R["head"] @ turn(-14 * up + 10 * fall)
    R["pack"] = R["chest"]
    R["lantern"] = turn(20 * up - 24 * fall)
    for s, f in (("R", 1.), ("L", .55)):
        leg(R, M["hips"], s, (.2 + 2.6 * tuck * f, ANKLE + h + 5.0 * tuck * f), -34 * tuck * f)
    arm(R, "R", REST["handR"] + np.array([-.6, -.6, 5.0]) * up, STAFF, (-1, .5, -.8))
    arm(R, "L", REST["handL"] + np.array([4.6, -.5, 5.5]) * up, FIST, (1, .5, -.8))
    return R, M


def through(u, rows):
    """Values that pass softly through a table of (moment, value, value ...)."""
    k = np.array(rows, float)
    i = int(np.clip(np.searchsorted(k[:, 0], u, "right") - 1, 0, len(k) - 2))
    return k[i, 1:] + (k[i + 1, 1:] - k[i, 1:]) * ease(k[i, 0], k[i + 1, 0], u)


def follow(R, hair=0., hat=0., lantern=0.):
    R["hair"], R["hat"] = R["head"] @ turn(hair), R["head"] @ turn(hat)
    R["pack"], R["lantern"] = R["chest"], turn(lantern)


HIT = .46                                            # the moment in the swing at which it lands


#            moment, twist, lean, step        the hand                                    where the weapon points
SWINGS = dict(
    right=([(0, 0, 0, 0), (.26, -34, -5, .3), (HIT, 22, 13, 1), (.6, 40, 11, 1), (1, 0, 0, 0)],
           [(.26, -7.6, 3.4, 29.5), (.38, -8.8, -5.5, 28), (HIT, -3.6, -9.6, 23.5), (.6, 3.2, -7.8, 18.5)],
           [(.26, -.35, .95, .45), (.38, -.7, -.35, .75), (HIT, 0, -1, .12), (.6, .95, -.5, -.3), (.8, .3, -.8, .5)]),
    left=([(0, 0, 0, 0), (.26, 42, -4, .3), (HIT, -14, 13, 1), (.6, -36, 11, 1), (1, 0, 0, 0)],
          [(.26, 3.2, -7.6, 27.5), (.38, 1.4, -9.4, 26), (HIT, -4.4, -9.4, 23), (.6, -10.6, -4.6, 19.5)],
          [(.26, .8, .3, .75), (.38, .85, -.5, .35), (HIT, .05, -1, .1), (.6, -.95, -.4, -.2), (.8, -.6, -.6, .6)]),
    high=([(0, 0, 0, 0), (.26, -12, -12, .3), (HIT, 6, 15, 1), (.6, 9, 24, 1), (1, 0, 0, 0)],
          [(.26, -6.2, .4, 32.4), (.38, -5.2, -5.4, 32), (HIT, -3.6, -9.8, 25), (.6, -3, -8.6, 17.6)],
          [(.26, .1, .9, .5), (.38, .1, -.15, 1), (HIT, .08, -1, .22), (.6, .05, -.85, -.5), (.8, -.1, -.8, .5)]))


def attack(u, way=GNOME, side="right"):
    """Wind up, sweep through, recover. Holding the swing at .26 makes it a heavy one."""
    body, hands, holds = SWINGS[side]
    twist, lean, step = through(u, body)
    hand = through(u, [(0, *REST["handR"]), *hands, (1, *REST["handR"])])
    hold = through(u, [(0, *STAFF), *holds, (1, *STAFF)])
    R, M = {}, {"hips": np.array([0, -1.4 * step, -.3 - 1.5 * step - way.crouch])}
    R["hips"] = turn(2 * step, 0, twist * .3)
    R["chest"] = turn(lean + way.lean, way.slump, twist)
    R["head"] = turn(3 * step, -way.tilt * .5, twist * .25)
    follow(R, 9 * step, -8 * step, .5 * twist)
    leg(R, M["hips"], "R", (.2 + 2.6 * step, ANKLE + .5 * step), -14 * step)
    leg(R, M["hips"], "L", (.2 - 3.4 * step, ANKLE), 0)
    arm(R, "R", hand, hold, (-.8, .7, -.3))
    arm(R, "L", REST["handL"] + np.array([3.4, 1.5, 1.0]) * step, FIST, (.8, .8, -.4))
    return R, M


#             twist, the hand, where the weapon points: across the way the blow comes
GUARDS = dict(right=(-22, (-9.6, -7.2, 24), (-.25, -.25, 1)), left=(24, (1.8, -9.2, 24.5), (.3, -.25, 1)), high=(4, (-6.6, -6.6, 31.5), (1, -.25, .12)))


def block(u, way=GNOME, side="right"):
    """The weapon comes up between you and the blow, and stays there from .1 to .8."""
    up = ease(0, .1, u) - ease(.8, 1, u)
    twist, hand, hold = GUARDS[side]
    R, M = {}, {"hips": np.array([0, .5 * up, -.12 - way.crouch - 1.3 * up])}
    R["hips"] = turn(0, 0, twist * .3 * up)
    R["chest"] = turn(way.lean - 5 * up, way.slump, twist * up)
    R["head"] = turn(5 * up, -way.tilt, -twist * .5 * up)
    follow(R, -4 * up, 3 * up, 5 * up)
    leg(R, M["hips"], "R", (.2 + 2.4 * up, ANKLE), 0)
    leg(R, M["hips"], "L", (.2 - 2.0 * up, ANKLE), 0)
    arm(R, "R", REST["handR"] + (np.array(hand) - REST["handR"]) * up, STAFF * (1 - up) + norm(np.array(hold, float)) * up, (-1, .5, -.5))
    arm(R, "L", REST["handL"] + np.array([1.5, -1.5, 3.5]) * up, FIST, (1, .5, -.6))
    return R, M


def cast(u, way=GNOME):
    """The weapon goes up, the other hand points out the one who is next."""
    up = ease(0, .3, u) - ease(.8, 1, u)
    point = ease(.2, .5, u) - ease(.8, 1, u)
    shake = math.sin(u * 40) * .25 * up
    R, M = {}, {"hips": np.array([0, 0, -.12 + .1 * up - way.crouch * (1 - .5 * up)])}
    R["hips"] = np.eye(3)
    R["chest"] = turn(-6 * up + way.lean * (1 - .5 * up), way.slump, -12 * point)
    R["head"] = turn(-4 * up, 0, 0)
    follow(R, 5 * up, -4 * up, 6 * up)
    for s in "RL":
        leg(R, M["hips"], s, (.2, ANKLE), 0)
    arm(R, "R", REST["handR"] + np.array([1.6 + shake, .6, 10.5]) * [1, up, up], STAFF * (1 - up) + np.array([.05, -.1, 1]) * up, (-1, .3, -.3))
    arm(R, "L", REST["handL"] + np.array([1.4, -6.0, 3.6]) * point, FIST * (1 - point) + np.array([.1, -.4, 1]) * point, (1, .4, -.6))
    return R, M


def hurt(u, way=GNOME):
    back = ease(0, .25, u) - ease(.35, 1, u)
    R, M = {}, {"hips": np.array([0, 1.2 * back, -.12 - way.crouch - 1.0 * back])}
    R["hips"] = turn(-5 * back)
    R["chest"] = turn(way.lean - 26 * back, way.slump, 10 * back)
    R["head"] = turn(-20 * back, 14 * back - way.tilt, 0)
    follow(R, -14 * back, 12 * back, -20 * back)
    leg(R, M["hips"], "R", (.2 + 2.5 * back, ANKLE), 0)
    leg(R, M["hips"], "L", (.2 - 1.6 * back, ANKLE + 1.6 * back), 20 * back)
    arm(R, "R", REST["handR"] + np.array([-1.5, -1, 5]) * back, STAFF, (-1, .5, -.8))
    arm(R, "L", REST["handL"] + np.array([5, -2, 5]) * back, FIST, (1, .5, -.8))
    return R, M


def die(u, way=GNOME):
    """Knocked back, sways, goes over backwards, legs in the air, one last twitch. `grounded` puts it on the floor."""
    tip, sway, legs, arms = through(u, [(0, 0, 0, 0, 0), (.1, -16, 8, 0, .8), (.24, 9, -14, 0, .3), (.36, -8, 12, 0, .7), (.54, -90, 0, 38, 1), (.62, -80, 0, 74, 1),
                                        (.7, -90, 0, 66, .9), (.82, -90, 0, 10, .6), (.88, -90, 0, 20, .7), (.94, -90, 0, 6, .6), (1, -90, 0, 6, .6)])
    down = ease(.36, .54, u)
    R, M = {}, {"hips": np.zeros(3)}
    H = R["hips"] = turn(tip, sway, 0)
    R["chest"] = H @ turn(way.lean * (1 - down) - 5 * down, way.slump * (1 - down) + sway * .5, 0)
    R["head"] = R["chest"] @ turn(-way.lean * (1 - down) - 10 * down, -way.tilt - sway, 12 * down)
    follow(R, 10 * down, 0, tip * .8)
    for s, f in (("R", 1.), ("L", .72)):
        bend = 20 * (1 - down) * abs(math.sin(u * 14))
        R["thigh" + s] = H @ turn(-legs * f - bend)
        R["shin" + s] = H @ turn(-legs * f + bend + 24 * down * f)
        R["foot" + s] = H @ turn(-legs * f + 18 * down)
    arm(R, "R", REST["handR"] + np.array([-2.6, 2.5, 6]) * arms, STAFF * (1 - .8 * down) + np.array([-1, .1, .2]) * down, (-1, .3, -.3))
    arm(R, "L", REST["handL"] + np.array([8.5, 2.5, 6]) * arms, FIST, (1, .3, -.3))
    return R, M


def kick(u, way=GNOME):
    """Knee up, boot out, back. It lands at .45."""
    up, out = ease(0, .22, u) - ease(.66, 1, u), ease(.24, .45, u) - ease(.52, .74, u)
    y, z, pitch = through(u, [(0, .2, ANKLE, 0), (.24, -2.2, 8.4, 8), (.45, -11.2, 9.6, 34), (.54, -10.6, 9.4, 30), (.74, -2.4, 7, 6), (1, .2, ANKLE, 0)])
    R, M = {}, {"hips": np.array([0, -1.4 * out, -.12 - .5 * up - way.crouch * (1 - .5 * up)])}
    R["hips"] = turn(-7 * out, 0, 10 * out)
    R["chest"] = turn(way.lean * (1 - .6 * up) - 15 * out, way.slump, -8 * out)
    R["head"] = turn(8 * out, -way.tilt, 0)
    follow(R, 12 * out, -9 * out, 16 * out)
    leg(R, M["hips"], "R", (y, z), pitch)
    leg(R, M["hips"], "L", (.2 + .8 * up, ANKLE), 0)
    arm(R, "R", REST["handR"] + np.array([-1.6, 1.6, 2.4]) * up, STAFF, (-1, .5, -.6))
    arm(R, "L", REST["handL"] + np.array([4.6, .6, 4.4]) * up, FIST, (1, .5, -.6))
    return R, M


def dodge(u, way=GNOME):
    """A quick low hop, tucked in. Where it goes is up to the game."""
    low, air = ease(0, .16, u) - ease(.72, 1, u), 4 * np.clip((u - .1) / .66, 0, 1) * (1 - np.clip((u - .1) / .66, 0, 1))
    h = 2.6 * air
    R, M = {}, {"hips": np.array([0, 0, h - 3.4 * low - .12 - way.crouch * (1 - low)])}
    R["hips"] = turn(6 * low)
    R["chest"] = turn(way.lean * (1 - low) + 20 * low, way.slump, 6 * low)
    R["head"] = turn(-6 * low, -way.tilt * (1 - low), 0)
    follow(R, 16 * air, -12 * air, 24 * air)
    for s, f in (("R", 1.), ("L", -.8)):
        leg(R, M["hips"], s, (.2 + 2.6 * low * f, ANKLE + h + 1.8 * air), -20 * air * f)
    arm(R, "R", REST["handR"] + np.array([1.2, -1.2, 2.2]) * low, STAFF, (-1, .5, -.6))
    arm(R, "L", REST["handL"] + np.array([1.4, -1.4, 2.4]) * low, FIST, (1, .5, -.6))
    return R, M


def panic(u, way=GNOME):
    """The run, upright and flailing: both arms wave in the air, the head goes everywhere."""
    R, M = run(u, way)
    w = 2 * math.pi
    a, b = math.sin(w * 2 * u), math.sin(w * 2 * u + 2.2)
    M["hips"] = M["hips"] + [0, 0, .35 * way.crouch]
    R["chest"] = turn(-3 + 4 * math.cos(w * 2 * u), 9 * math.sin(w * u), 8 * math.cos(w * u))
    R["head"] = turn(-14 + 6 * b, 15 * math.sin(w * u + 1), 16 * math.sin(w * u))
    follow(R, 24 + 10 * a, -14 - 8 * b, 30 * a)
    arm(R, "R", (-8.6 + 4.6 * a, -1.5 - 2.2 * b, 33), (.9 * a, -.35 * b, 1), (-1, .1, .1))
    arm(R, "L", (8.6 + 4.6 * b, -1.5 + 2.2 * a, 33), (.7 * b, -.3, 1), (1, .1, .1))
    for s in "RL":                                   # short arms behind big ears: they stretch, as in a cartoon
        M["arm" + s] = R["chest"] @ np.array([0, -.4, 1.6])
        M["fore" + s] = R["arm" + s] @ norm(REST["fore" + s] - REST["arm" + s]) * 6.5
    R["handL"] = R["foreL"]                          # the empty hand goes where its arm goes
    return R, M


def both(u, way=GNOME, move=idle, below=3.2, **more):
    """The same movement with two hands on the handle: the right hand comes in until the left one can reach."""
    R, M = move(u, way, **more)
    hand, hold = R["held"]
    if move in (idle, run):
        hand, hold = np.array([-5.2, -7.2, 18.8]) + (hand - REST["handR"]), norm(np.array([-.35, -.3, 1.]))
    S = REST["armL"]
    most = np.linalg.norm(REST["foreL"] - S) + np.linalg.norm(REST["handL"] - REST["foreL"]) - .3
    for _ in range(12):
        far = hand - hold * below - S
        gap = np.linalg.norm(far) - most
        if gap <= 0:
            break
        hand = hand - norm(far) * gap
    arm(R, "R", hand, hold, (-1, .4, -.7))
    arm(R, "L", hand - hold * below, hold, (1, .4, -.8))
    return R, M


def loose(u, way=GNOME, kind="bow"):
    """Aim, let go, lower it. A bow stands upright in the right hand and the left hand draws; a crossbow lies along the aim."""
    up = ease(0, .22, u) - ease(.72, 1, u)
    kick = ease(.27, .36, u) - ease(.4, .7, u)
    R, M = {}, {"hips": np.array([0, .4 * kick, -.12 - .9 * up - way.crouch])}
    turned = 38 if kind == "bow" else 10
    R["hips"] = turn(0, 0, turned * .4 * up)
    R["chest"] = turn(way.lean * (1 - up) - 3 * kick, way.slump * (1 - up), turned * up)
    R["head"] = turn(0, 0, -.35 * turned * up)
    follow(R, -5 * kick, 4 * kick, 8 * kick)
    leg(R, M["hips"], "R", (.2 - 2.6 * up, ANKLE), 0)
    leg(R, M["hips"], "L", (.2 + 2.2 * up, ANKLE), 0)
    back = R["chest"].T
    if kind == "bow":
        hand, hold = np.array([-5.2, -9.4, 25.2]), back @ np.array([-.06, 0, 1.])
        far = np.array([-3.6, -6.6 + 1.6 * kick, 25.4]) if u < .05 else np.array([1.8, -4.2 + 1.2 * kick, 26.0])
        grip = FIST
    else:
        hand, hold = np.array([-3.4, -5.4 + 1.1 * kick, 24.2]), back @ np.array([0, -1., .12 * kick])
        far, grip = hand + hold * 3.6 + [.4, 0, -.7], norm(np.array([1., -.2, .3]))
    arm(R, "R", REST["handR"] + (hand - REST["handR"]) * up, STAFF * (1 - up) + hold * up, (-1, .3, -.6))
    arm(R, "L", REST["handL"] + (far - REST["handL"]) * up, FIST * (1 - up) + grip * up, (1, .6, -.3))
    return R, M


CLIPS = {"idle": (idle, 2.6, 26), "run": (run, .66, 16), "jump": (jump, .75, 24), "attack": (attack, .62, 26), "attackL": (partial(attack, side="left"), .62, 26),
         "attackH": (partial(attack, side="high"), .62, 26), "blockR": (block, 1.1, 22), "blockL": (partial(block, side="left"), 1.1, 22),
         "blockH": (partial(block, side="high"), 1.1, 22), "cast": (cast, 1., 24),
         "hurt": (hurt, .4, 12), "die": (die, 1.7, 44), "panic": (panic, .66, 16),
         "kick": (kick, .5, 20), "dodge": (dodge, .36, 14)}      # movement, seconds, drawings
# With a weapon that takes both hands, and with one that shoots. Only the people who can pick a weapon need these.
MORE = {"idle2": (partial(both, move=idle), 2.6, 26), "run2": (partial(both, move=run), .66, 16),
        **{f"attack{n}2": (partial(both, move=attack, side=s), .62, 26) for n, s in (("", "right"), ("L", "left"), ("H", "high"))},
        **{f"block{n}2": (partial(both, move=block, side=s), 1.1, 22) for n, s in (("R", "right"), ("L", "left"), ("H", "high"))},
        "attackB": (partial(loose, kind="bow"), .62, 26), "attackX": (partial(loose, kind="crossbow"), .62, 26)}


def grounded(move, points, part):
    """The same movement, but the figure always rests on the floor with whatever is lowest."""
    keep = ~np.isin(part, ["handR", "handL", "ear", "lantern", "hat"])
    P = points[keep][::5]
    tie, floor = weights(P, part[keep][::5]), points[np.isin(part, ["footR", "footL"])][:, 2].min()

    def on_floor(u):
        R, M = move(u)
        low = posed(P, tie, bones_at(R, M))[:, 2].min()
        return R, dict(M, hips=M["hips"] + [0, 0, floor - low])
    return on_floor


def on_wrists(move, points, part):
    """The same movement, but each hand turns about this figure's own wrist, so it never comes off the sleeve."""
    wrist = {}
    for s in "RL":
        sleeve, hand = points[part == "sleeve" + s], points[part == "hand" + s][::5]
        if len(sleeve) and len(hand):
            far = np.array([np.linalg.norm(hand - p, axis=1).min() for p in sleeve])
            wrist[s] = sleeve[far < far.min() + .5].mean(0) - REST["hand" + s]

    def with_wrists(u):
        R, M = move(u)
        return R, dict(M, **{"hand" + s: (R["fore" + s] - R["hand" + s]) @ w for s, w in wrist.items()})
    return with_wrists


def clips(way, points=None, part=None, armed=False):
    all_ = {n: (partial(move, way=way), seconds, count) for n, (move, seconds, count) in {**CLIPS, **(MORE if armed else {})}.items()}
    if points is not None:
        all_ = {n: (on_wrists(move, points, part), *rest) for n, (move, *rest) in all_.items()}
        all_["die"] = (grounded(all_["die"][0], points, part), *all_["die"][1:])
    return all_


def bones_at(R, M):
    """Turn a pose into one 3 x 4 matrix per bone that moves the standing character's points."""
    at, out = {}, []
    for n, (parent, p) in BONES.items():
        p = np.asarray(p, float)
        at[n] = (p if parent is None else at[parent] + R[parent] @ (p - REST[parent])) + M.get(n, 0)
        out.append(np.concatenate([R[n], (at[n] - R[n] @ p)[:, None]], 1))
    return np.array(out)


def posed(points, tie, matrices):
    first, second, share = tie
    A = matrices[first] * (1 - share)[:, None, None] + matrices[second] * share[:, None, None]
    return np.einsum("nij,nj->ni", A[:, :, :3], points) + A[:, :, 3]
