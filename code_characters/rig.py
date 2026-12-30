"""Bones and movement. The character is built standing; each movement is a function that says how every bone is turned at a moment.

Axes while building: x to the character's left, y to the back, z up. The character looks along minus y.
A bone turns everything that is tied to it. `weights` says how strongly each point is tied to which bone.
"""
import math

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


def run(u):
    w = 2 * math.pi
    beat = lambda lag: math.cos(2 * w * (u - .18 - lag))      # lowest with a foot under the body, highest in the air
    sway = math.cos(w * (u - .04))
    R, M = {}, {"hips": np.array([0, 0, -1.15 - .95 * beat(0)]), "pack": np.array([0, .1, .3 - .45 * beat(.07)])}
    R["hips"] = turn(3 + beat(.02), 0, -3 * sway)
    R["chest"] = turn(10 + 2 * beat(.02), 0, 9 * sway)
    R["head"] = turn(3 + 2 * beat(.06), 0, -2 * sway)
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


def idle(u):
    w = 2 * math.pi * u
    b = .5 - .5 * math.cos(w)
    R, M = {}, {"hips": np.array([0, 0, -.12 - .3 * b])}
    R["hips"] = np.eye(3)
    R["chest"] = turn(1.6 * b, 0, 1.2 * math.sin(w))
    R["head"] = turn(-1.0 * b, 1.6 * math.sin(w), 3.5 * math.sin(w))
    R["hair"] = R["head"] @ turn(1.8 * math.sin(w - .7), 2.2 * math.sin(w - .9), 0)
    R["hat"] = R["head"] @ turn(-2.0 * math.sin(w - .7), -2.4 * math.sin(w - 1), 0)
    R["pack"] = R["chest"]
    R["lantern"] = turn(4 * math.sin(w - .6), 3 * math.sin(w), 0)
    for s in "RL":
        leg(R, M["hips"], s, (.2, ANKLE), 0)
    arm(R, "R", REST["handR"] + [0, 0, .25 * b], STAFF, (-1, .5, -.8))
    arm(R, "L", REST["handL"] + [0, 0, .25 * b], FIST, (1, .5, -.8))
    return R, M


def jump(u):
    """Crouch, fly, land. The height is part of the movement."""
    air = np.clip((u - .2) / .55, 0, 1)
    h = 13 * 4 * air * (1 - air)
    squat = 3.6 * (ease(0, .13, u) - ease(.13, .22, u) + ease(.74, .82, u) - ease(.82, 1, u))
    tuck = ease(.24, .42, u) - ease(.55, .74, u)
    up = ease(.1, .3, u) - ease(.6, .9, u)
    R, M = {}, {"hips": np.array([0, 0, h - squat - .12])}
    R["hips"] = turn(2.2 * squat)
    R["chest"] = turn(5.5 * squat + 4 * tuck)
    R["head"] = turn(1.5 * squat - 6 * up)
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


CLIPS = {"idle": (idle, 2.6, 26), "run": (run, .66, 16), "jump": (jump, .75, 24)}     # movement, seconds, drawings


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
