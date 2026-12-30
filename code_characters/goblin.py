"""Goblins, put together from parts that all fit each other.

Every slot (head, nose, ears, eyes, mouth, hat, hair, body, outfit, feet, pack, holds) has a list of parts. A recipe names
the part for a slot; what it leaves out is drawn from its seed, so any number is a goblin. To add a part, write a function
and put @part("slot") above it. Nothing is straight: `crooked` says by how much.
"""
import math

import numpy as np

from .character import pack
from .shapes import along, ball, both, grid, lathe, norm, out, rgb, ring, smooth, tube, turn

BASE = dict(kind="goblin", name="Goblin", seed=1, tall=.82, crooked=1., skin=None, eye=None, cloth=None, cloth2=None, leather="#5a3d28",
            head=None, nose=None, nose_size=None, ears=None, ear_size=None, eyes=None, mouth=None, hat=None, hair=None, body=None, outfit=None,
            feet=None, pack=None, holds=None)
SKINS = ["#7f9a3f", "#5f8a45", "#9aa04a", "#6f8f6a", "#a08a4e", "#54806a", "#8a9a72"]
EYES = ["#f2c12e", "#e8702a", "#d9e04a", "#e04a3a", "#f0e0a0"]
CLOTHS = ["#7a4a34", "#8a6f45", "#5a5648", "#6a4a5a", "#94743a", "#4f5f58", "#8a4438"]
PARTS = {}                                         # slot -> {name: function}
HAND = dict(R=np.array([-9.6, -4.6, 19.6]), L=np.array([3.75, -4.0, 20.4]))
GRIP = dict(R=norm(np.array([-3.6, -1.0, 16.])), L=norm(np.array([.4, -.3, 1.])))
STEEL, RUST, WOOD, BONE, ROPE, DARK = "#8d929a", "#8f5a38", "#6e4d30", "#e6dcc0", "#b89a66", "#1d1613"


ASKED = ("bow",)                                       # parts no goblin gets by chance: only when its recipe says so


def part(slot):
    def keep(f):
        PARTS.setdefault(slot, {})[f.__name__.rstrip("_")] = f
        return f
    return keep


def mix(a, b, t):
    return "#%02x%02x%02x" % tuple(int(255 * min(1, max(0, x * (1 - t) + y * t)) + .5) for x, y in zip(rgb(a), rgb(b)))


def rusty(p):
    """Slow, soft blotches for rust and dirt."""
    return .38 + .2 * np.sin(p[:, 0] * .55 + p[:, 2] * .5) + .16 * np.sin(p[:, 2] * .8 - p[:, 1] * .5 + 1)


class Goblin:
    """What a part gets to work with: the settings, chance, and the surfaces of the head and the body."""

    def __init__(self, k, q):
        self.k, self.q, self.S, self.C, self.names, self.now = dict(k), q, [], [], [], "body"
        self.rnd = np.random.default_rng(k["seed"])
        draw = lambda a: a[self.rnd.integers(len(a))]
        for slot, choice in (("skin", SKINS), ("eye", EYES), ("cloth", CLOTHS), ("cloth2", CLOTHS)):
            v = draw(choice)
            self.k[slot] = k[slot] or v
        for slot in ("head", "nose", "ears", "eyes", "mouth", "hat", "hair", "body", "outfit", "feet", "pack", "holds"):
            v = [draw([n for n in PARTS[slot] if n not in ASKED]) for _ in "RL"]
            v = v if slot in ("ears", "feet") else v[0]
            got = k[slot] or v
            got = [got, got] if slot in ("ears", "feet") and isinstance(got, str) else got
            for g in got if isinstance(got, list) else [got]:
                if g not in PARTS[slot]:
                    raise ValueError(f"unknown {slot}: {g} (there is {', '.join(PARTS[slot])})")
            self.k[slot] = got
        a, b = self.rnd.uniform(.95, 1.3), self.rnd.uniform(.95, 1.25)
        self.k["nose_size"], self.k["ear_size"] = k["nose_size"] or a, k["ear_size"] or b
        self.skin, self.dark, self.pink = self.k["skin"], mix(self.k["skin"], "#20301a", .35), mix(self.k["skin"], "#b8553f", .42)
        self.neck_y = -1.6

    def use(self, slot, *place, which=0):
        """Build one part. It gets its own chance, so that swapping one part leaves all the others as they are."""
        self.chance(list(PARTS).index(slot) + 1, which)
        got = self.k[slot]
        PARTS[slot][got[which] if isinstance(got, list) else got](self, *place)

    def chance(self, *what):
        self.rnd = np.random.default_rng([self.k["seed"], *what])

    def n(self, count, least=4):
        return max(least, int(round(count * self.q)))

    def any(self, a, b):
        return self.rnd.uniform(a, b)

    def add(self, T, c, gloss=False, glow=0., to=None, by=None):
        """Colour c; with `to` and `by`, it runs over into the second colour (by: points -> 0..1)."""
        self.S.append((T, rgb(c), gloss, glow))
        C = np.tile(rgb(c), (len(T), 1))
        if to is not None:
            t = np.clip(by(T.mean(1)), 0, 1)[:, None]
            C = C * (1 - t) + np.array(rgb(to)) * t
        self.C.append(C)
        self.names += [self.now] * len(T)

    # the head and the body are stacks of ovals: (height, half width, depth to the front, depth to the back)
    def set_head(self, rows):
        self.head = np.clip(smooth(np.array(rows, float), 60), [0, .01, .01, .01], None)

    def set_body(self, rows):
        self.body = np.clip(smooth(np.array(rows, float), 60), [0, .01, .01, .01], None)

    @staticmethod
    def size(table, z):
        return [np.interp(z, table[:, 0], table[:, i]) for i in (1, 2, 3)]

    def on(self, x, z, o=0.):
        """The point of the face at x, z; o = how far in front of it."""
        w, f, _ = self.size(self.head, z)
        return np.array([x, self.neck_y - f * math.sqrt(max(0, 1 - (x / w) ** 2)) - o, z])

    def at(self, a, z, o=0.):
        """The point of the body at angle a (front is -90) and height z."""
        w, f, b = self.size(self.body, z)
        s = math.sin(math.radians(a))
        return np.array([(w + o) * math.cos(math.radians(a)), ((b if s > 0 else f) + o) * s + .2, z])

    def oval(self, table, y0, rows, cols):
        t = np.linspace(0, 1, rows)
        z = table[0, 0] + (table[-1, 0] - table[0, 0]) * (.5 - .5 * np.cos(math.pi * t))
        a = np.linspace(0, 2 * math.pi, cols + 1)
        w, f, b = (v[:, None] for v in self.size(table, z))
        s = np.sin(a)[None]
        return out(grid(np.stack([w * np.cos(a)[None], np.where(s > 0, b, f) * s + y0, z[:, None] + 0 * s], -1)))

    def cloth(self, z0, z1, a0, a1, o, c, rag=0., flare=0.):
        """A piece of cloth that follows the body, with a ragged lower edge."""
        A = np.linspace(a0, a1, self.n(46, 14))
        low = z0 - rag * np.abs(np.sin(A * .061 * 3 + self.any(0, 6)) * np.sin(A * .061 * 7.3)) - rag * .35 * (np.arange(len(A)) % 2)
        t = np.linspace(0, 1, self.n(16, 6))
        P = np.array([[self.at(a, l + (z1 - l) * u, o + flare * (1 - u) ** 2) for a, l in zip(A, low)] for u in t])
        self.add(both(grid(P)), c, to=mix(c, "#1c1510", .45), by=lambda p: (z0 + 2.2 - p[:, 2]) / 4)

    def patch(self, a, z, c, o=.5, size=1.):
        P = np.array([[self.at(a + u * 11 * size, z + v * 1.1 * size, o) for u in np.linspace(-1, 1, 5)] for v in np.linspace(-1, 1, 5)])
        self.add(both(grid(P)), c)
        for u, v in [(x, y) for x in (-1, 0, 1) for y in (-1, 1)] + [(-1, 0), (1, 0)]:
            d = np.array([u * 3.5, v * .35]) if u else np.array([0, v * .35])
            self.add(tube([self.at(a + u * 11 * size + s * d[0], z + v * 1.1 * size + s * d[1], o + .1) for s in (-1, 1)], .09, 3, 4), ROPE)

    def cone(self, a, b, r, c, gloss=False, sides=7):
        self.add(tube([a, (np.asarray(a, float) + b) / 2, b], [r, r * .6, .03], self.n(6, 4), self.n(sides, 5)), c, gloss)


# ---- heads ------------------------------------------------------------------------------------------------------------
@part("head")
def round_(g):
    g.set_head([(23.0, 0, 0, 0), (23.5, 2.7, 2.5, 2.3), (25.5, 4.7, 4.2, 3.9), (28.5, 5.8, 4.8, 4.8), (31.5, 5.2, 4.5, 4.7), (33.7, 3.2, 3.0, 3.1), (34.5, 0, 0, 0)])


@part("head")
def wedge(g):
    g.set_head([(21.8, 0, 0, 0), (22.3, 1.2, 1.9, 1.2), (24.8, 3.1, 3.7, 3.0), (28.4, 5.5, 4.6, 4.5), (31.3, 6.2, 4.7, 4.9), (33.5, 4.1, 3.3, 3.4), (34.3, 0, 0, 0)])


@part("head")
def pear(g):
    g.set_head([(22.6, 0, 0, 0), (23.1, 3.9, 3.4, 2.7), (25.3, 6.5, 5.0, 4.2), (28.5, 5.4, 4.5, 4.4), (31.5, 4.1, 3.9, 3.9), (34.0, 2.5, 2.4, 2.5), (34.9, 0, 0, 0)])


@part("head")
def flat(g):
    g.set_head([(23.4, 0, 0, 0), (23.9, 3.7, 3.0, 2.4), (26.1, 6.6, 4.6, 4.0), (28.8, 7.4, 4.9, 4.7), (31.2, 6.1, 4.4, 4.4), (32.7, 3.5, 2.8, 2.8), (33.3, 0, 0, 0)])


@part("head")
def long(g):
    g.set_head([(20.9, 0, 0, 0), (21.4, 1.9, 2.4, 1.4), (24.3, 3.5, 3.8, 3.0), (28.0, 4.7, 4.3, 4.3), (31.5, 4.9, 4.3, 4.5), (34.8, 3.2, 3.0, 3.2), (36.0, 0, 0, 0)])


# ---- noses: a curve that starts on the face. Each row: sideways, to the front, up, thickness ----------------------------
def nose(g, rows, tip=.55, nostril=-2):
    s, root = g.k["nose_size"], g.on(0, 28.3)
    rows = np.array(rows, float)
    P = root + rows[:, :3] * [s, -s, s]
    r = rows[:, 3] * (1 + (s - 1) * .6)
    end = -P[-1, 1]
    g.add(tube(P, r, g.n(26, 9), g.n(18, 8)), g.skin, to=g.pink, by=lambda p: np.clip((-p[:, 1] - end) / (end + root[1]) + 1, 0, 1) ** 2 * tip)
    p, w = P[nostril], r[nostril]
    for x in (-1, 1):
        g.add(ball(p + [x * w * .78, .5 * w, -.32 * w], (w * .52, w * .66, w * .5), g.q * .8), mix(g.skin, g.pink, .6))
        g.add(ball(p + [x * w * .7, .1 * w, -.76 * w], (w * .24, w * .32, w * .14), g.q * .5), DARK)
    for i in range(g.rnd.integers(1, 4)):                                                                                  # warts
        j, a = g.any(.8, len(P) - 1.4), g.any(-.4, 3.5)
        c = np.array([np.interp(j, range(len(P)), P[:, i]) for i in range(3)])
        w = np.interp(j, range(len(P)), r)
        g.add(ball(c + [w * math.cos(a), 0, w * math.sin(a)], g.any(.2, .34), g.q * .5), g.dark)


@part("nose")
def hook(g):
    nose(g, [(0, -1, 1.2, .8), (.1, 1.6, 1.7, 1.15), (.3, 4.3, 1.0, 1.4), (.2, 5.9, -.9, 1.15), (0, 5.8, -2.9, .15)], nostril=2)


@part("nose")
def potato(g):
    nose(g, [(0, -1, 1, .9), (0, 1.4, .6, 1.3), (.3, 3.4, -.2, 2.15), (.4, 4.9, -.6, 2.0), (.4, 6.4, -.6, .3)], tip=.8, nostril=2)


@part("nose")
def spike(g):
    nose(g, [(0, -1, .8, 1.1), (0, 2.0, .7, 1.3), (-.3, 5.4, .2, .95), (.3, 9.6, .8, .1)], nostril=1)


@part("nose")
def crooked(g):
    nose(g, [(0, -1, 1.2, .8), (.2, 1.6, 1.9, 1.25), (.9, 4.2, 1.5, 1.35), (1.3, 6.4, -.5, .8), (.7, 7.9, -1.9, .3), (.4, 8.6, -1.6, .04)], tip=.5, nostril=2)


@part("nose")
def broken(g):
    nose(g, [(0, -1, 1.2, .9), (.2, 1.4, 1.5, 1.2), (1.5, 2.9, .8, 1.35), (-.5, 4.6, -.1, 1.25), (.5, 6.2, -1.2, 1.1), (.8, 7.0, -1.9, .15)], nostril=1)


@part("nose")
def snub(g):
    nose(g, [(0, -1, .6, 1.2), (0, 1.8, 0, 1.6), (-.2, 3.8, .7, 1.7), (-.3, 5.0, 1.9, 1.25), (-.3, 5.3, 2.7, .2)], tip=.7, nostril=2)


# ---- ears: a leaf along a curve. s = -1 right, 1 left --------------------------------------------------------------------
def ear(g, s, line, width, bites=(), curl=1.):
    L = g.k["ear_size"] * g.any(.9, 1.1)
    line = np.array(line, float) * L
    tip = turn(0, s * g.any(-14, 14), 0)
    base = np.array([g.size(g.head, 28.6)[0] * .9 * s, g.neck_y + .4, 28.6])
    n, m = g.n(24, 9), g.n(12, 6)
    mid = smooth(line, n) @ tip.T * [s, 1, 1]
    t = norm(np.gradient(mid, axis=0))
    side = norm(np.stack([-t[:, 2] * s, 0 * t[:, 0], t[:, 0] * s], 1))
    u = np.linspace(0, 1, n)
    W = np.clip(smooth(width, n)[:, 0], .05, None) * L
    top = W.copy()
    for at, deep, wide in bites:
        top *= 1 - deep * np.exp(-((u - at) / wide) ** 2)
    ripple = .12 * np.sin(u * 17 + g.any(0, 6)) * L

    def sheet(fill, y):
        v = np.linspace(-fill, fill, m)
        up = np.where(v[None] > 0, top[:, None], W[:, None]) * v[None]
        hollow = 1.25 * curl * (1 - v[None] ** 2) * np.minimum(1, W / 2)[:, None]
        P = base + mid[:, None] + side[:, None] * up[..., None]
        P[..., 1] += hollow + y + ripple[:, None] * v[None]
        return P
    front, back = sheet(1, 0), sheet(1, 0)
    back[..., 1] += .55 * (1 - np.linspace(-1, 1, m) ** 2) + .06
    far = np.abs(mid[-1, 0]) + abs(base[0])
    g.now = "ear"
    g.add(out(grid(np.concatenate([front, back[:, ::-1], front[:, :1]], 1))), g.skin, to=g.pink, by=lambda p: (np.abs(p[:, 0]) / far - .45) * .9)
    g.add(both(grid(sheet(.66, -.22)[1:-max(1, n // 9)])), mix(g.skin, "#d98a72", .6), to=g.dark, by=lambda p: .9 - (np.abs(p[:, 0]) - abs(base[0])) / 3)
    if g.rnd.random() < .6:                                                                                                # an earring
        i = int(n * .62)
        c = base + mid[i] - side[i] * W[i] * .85
        g.add(ring(c + [0, .3, -.7], .8, .15, rot=turn(90, 0, 25 * s), n=g.n(20, 9), s=g.n(6)), "#c79a45", True)
    g.now = "head"


@part("ears")
def blade(g, s):
    ear(g, s, [(0, 0, 0), (4, .7, 1.4), (8.5, 1.8, 2.2), (13, 3.4, 1.8)], [1.5, 2.6, 1.8, .05])


@part("ears")
def floppy(g, s):
    ear(g, s, [(0, 0, 0), (3.6, .5, 1.6), (7.2, 1.2, -.4), (8.8, 1.8, -5.2)], [1.4, 2.5, 2.4, .5], curl=.8)


@part("ears")
def bat(g, s):
    ear(g, s, [(0, 0, 0), (3.4, .6, 2.2), (7.2, 1.6, 4.8), (10, 2.8, 9)], [1.7, 3.5, 2.7, .05])


@part("ears")
def bitten(g, s):
    ear(g, s, [(0, 0, 0), (4, .7, .8), (8.2, 1.8, 1.6), (12, 3.2, 3)], [1.5, 2.8, 2.2, .1], bites=((.45, .75, .07), (.72, .6, .05)))


@part("ears")
def stump(g, s):
    ear(g, s, [(0, 0, 0), (2.8, .5, .8), (5.6, 1.2, 1.2), (7.2, 1.8, 1.4)], [1.5, 2.7, 2.5, 1.4], bites=((.9, .6, .06),))


# ---- eyes ---------------------------------------------------------------------------------------------------------------
def eye(g, s, r, lid=0., low=0., tilt=0.):
    """A bulging eye; lid and low = how far the upper and the lower lid are closed (0 to 1)."""
    x, z = s * max(1.9, .43 * g.size(g.head, 29.4)[0]), 29.5 + g.any(-.35, .35) * g.k["crooked"]
    c = g.on(x, z, -.35 * r)
    g.add(ball(c, r * 1.13, g.q, along((0, 0, 0), (0, -1, 0)) @ np.diag([1, 1, .8])), g.dark)
    g.add(ball(c + [0, -.22 * r, 0], r, g.q * 1.2), "#efe6bf", True)
    look = norm(np.array([-.16 * s + g.any(-.12, .12), -1, g.any(-.12, .1)]))
    M = along((0, 0, 0), look)
    cap = lambda size, wide: lathe([(size * math.sin(t), size * math.cos(t)) for t in np.linspace(0, wide, 6)], c + [0, -.22 * r, 0], n=g.n(22, 10), rows=0, rot=M)
    g.add(cap(r * 1.02, .66), g.k["eye"], True)
    g.add(cap(r * 1.045, .30), "#120d0a", True)
    g.add(ball(c + [0, -.22 * r, 0] + r * norm(look + [-.28, 0, .33]), r * .13, g.q * .5), "#ffffff", glow=.9)
    for much, way in ((lid, 1), (low, -1)):
        if much:
            wide = .55 + 1.05 * much
            top = turn(0, tilt * s * way, 0) @ along((0, 0, 0), (0, -.35, way))
            g.add(both(lathe([(r * 1.13 * math.sin(t), r * 1.13 * math.cos(t)) for t in np.linspace(0, wide, 7)], c + [0, -.18 * r, 0], n=g.n(24, 10), rows=0, rot=top)), g.skin if way > 0 else g.dark)
    return c


def brow(g, s, lift, slope):
    x = s * max(1.9, .43 * g.size(g.head, 29.4)[0])
    z = 31.3 + lift
    g.add(tube([g.on(x - 1.7 * s, z - slope, .1), g.on(x, z + .35, .45), g.on(x + 1.8 * s, z + slope, .0)], [.35, .75, .25], g.n(12, 5), g.n(9, 6)), g.dark)


@part("eyes")
def mismatched(g):
    big = 1 if g.rnd.random() < .5 else -1
    for s in (-1, 1):
        eye(g, s, 1.95 if s == big else 1.25, .12 if s == big else .4)
        brow(g, s, .8 if s == big else -.1, .3)


@part("eyes")
def sly(g):
    for s in (-1, 1):
        eye(g, s, 1.55, .62, .35, 14)
        brow(g, s, -.1, .75)


@part("eyes")
def startled(g):
    for s in (-1, 1):
        eye(g, s, 1.8 + .15 * s)
        brow(g, s, 1.1, -.4)


@part("eyes")
def sleepy(g):
    for s in (-1, 1):
        eye(g, s, 1.6, .8 if s > 0 else .55, .1, -12)
        brow(g, s, .4, -.5)


@part("eyes")
def patched(g):
    s = 1 if g.rnd.random() < .5 else -1
    eye(g, -s, 1.75, .25)
    brow(g, -s, .4, .5)
    x = s * max(1.9, .43 * g.size(g.head, 29.4)[0])
    P = np.array([[g.on(x + 1.75 * f * math.cos(a), 29.5 + 1.75 * f * math.sin(a), .75 - .35 * f) for a in np.linspace(0, 2 * math.pi, g.n(20, 9))] for f in (.01, .5, 1)])
    g.add(both(grid(P)), "#2a201b")
    w = lambda z: g.size(g.head, z)[0] * .97
    g.add(tube([g.on(-s * w(32), 32.0, .15), g.on(0, 31.4, .22), g.on(x, 30.6, .45), g.on(s * w(28.6), 28.7, .2)], .2, g.n(20, 8), g.n(6)), "#2a201b")


@part("eyes")
def goggle(g):
    s = 1 if g.rnd.random() < .5 else -1
    eye(g, -s, 1.4, .3)
    brow(g, -s, .2, .4)
    c = eye(g, s, 1.7) + [0, -1.2, 0]
    M = along((0, 0, 0), (0, -1, 0))
    g.add(lathe([(2.05, -1.0), (2.15, .6), (2.35, .7), (2.35, 1.1), (1.9, 1.1), (1.85, .3)], c, n=g.n(26, 11), rows=0, rot=M), "#a5793a", True)
    w = lambda z: g.size(g.head, z)[0] * .98
    g.add(tube([g.on(-w(30.5), 30.6, .1), g.on(-s * 1.0, 30.5, .3), c + [-s * 2.2, .9, .3]], .4, g.n(12, 6), g.n(6), (.4, 1.4)), g.k["leather"])
    g.add(tube([c + [s * 2.2, .9, 0], g.on(s * w(30), 30.0, .2)], .4, 4, g.n(6), (.4, 1.4)), g.k["leather"])


# ---- mouths --------------------------------------------------------------------------------------------------------------
def mouth(g, wide, line, gape, teeth, up=()):
    """line = the shape of the upper lip from right to left (heights), gape = how far it is open; teeth: (place -1..1, length, thickness)."""
    z0 = max(25.2, g.head[0, 0] + 2.6)
    w = min(wide, .74 * g.size(g.head, z0)[0])
    xs = np.linspace(-1, 1, g.n(24, 11))
    top = z0 + np.interp(xs, np.linspace(-1, 1, len(line)), line)
    hole = gape * np.sqrt(np.clip(1 - xs ** 2, 0, 1)) + .02
    P = np.array([[g.on(x * w, a - h * f, .07) for x, a, h in zip(xs, top, hole)] for f in np.linspace(0, 1, 5)])
    g.add(both(grid(P)), "#3a1414")
    for z, r in ((top, .24), (top - hole, .32)):
        g.add(tube([g.on(x * w, v, .08) for x, v in zip(xs, z)], r, len(xs), g.n(7, 5)), mix(g.dark, g.pink, .45))
    for rows, way, edge in ((teeth, -1, top), (up, 1, top - hole)):
        for at, size, thick in rows:
            x, z = at * w, np.interp(at, xs, edge)
            lean = g.any(-.22, .22) * size
            g.cone(g.on(x, z, .02), g.on(x + lean, z + way * size, .28), thick, mix(BONE, "#b89a3a", g.any(.05, .5)), True)


@part("mouth")
def grin(g):
    mouth(g, 4.4, [1.5, .3, -.1, .1, .9, 1.9], 1.5, [(x, g.any(.7, 1.3), g.any(.26, .38)) for x in (-.75, -.48, -.2, .3, .55, .8)], [(-.35, .8, .3), (.1, 1.0, .33)])


@part("mouth")
def underbite(g):
    mouth(g, 3.7, [-.6, .1, .3, .2, -.3], .5, [], [(-.72, 2.3, .5), (.66, 1.6, .45), (.2, .7, .28)])


@part("mouth")
def snaggle(g):
    mouth(g, 3.3, [.5, .1, 0, .3, 1.2], .35, [(-.3, 1.5, .42)])


@part("mouth")
def yell(g):
    mouth(g, 3.0, [.5, 1.0, 1.1, .9, .4], 2.4, [(-.6, .9, .34), (.15, .6, .3), (.6, 1.1, .36)], [(-.3, 1.0, .33), (.4, .7, .3)])


@part("mouth")
def grump(g):
    mouth(g, 3.6, [-1.1, -.1, .3, .1, -.8], .2, [(.45, .9, .3)], [(-.5, 1.1, .36)])


# ---- hair ----------------------------------------------------------------------------------------------------------------
@part("hair")
def bald(g):
    pass


@part("hair")
def wisps(g):
    for i in range(9):
        s = -1 if i % 2 else 1
        z = g.any(29.5, 32.5)
        a = np.array([g.size(g.head, z)[0] * .93 * s, g.neck_y + g.any(1.5, 3), z])
        g.add(tube([a, a + [s * g.any(.6, 1.6), .8, .4], a + [s * g.any(1, 2.4), 1.6, -g.any(1.5, 4)]], [.22, .16, .03], g.n(9, 5), 5), "#2b2622")


@part("hair")
def beard(g):
    z = g.head[0, 0] + 1.4
    for i, x in enumerate(np.linspace(-2.4, 2.4, 9)):
        a = g.on(x * .8, z + abs(x) * .45, -.1)
        g.add(tube([a, a + [x * .1, -.8, -1.2], a + [x * .25 + g.any(-.4, .4), -.5, -g.any(2.2, 4)]], [.42, .3, .03], g.n(8, 5), 5), mix("#8a8476", "#3b332c", g.any(0, 1)))


# ---- hats: built around their own middle, then set askew on the head ------------------------------------------------------
class Lid:
    def __init__(self, g, z=31.9, askew=1.):
        w, f, b = g.size(g.head, z)
        self.g, self.R = g, max(w, (f + b) / 2) + .25
        self.sx, self.sy = (w + .25) / self.R, ((f + b) / 2 + .25) / self.R
        c = g.k["crooked"] * askew
        self.M = turn(g.any(-8, 3) * c, g.any(5, 13) * c * (1 if g.rnd.random() < .5 else -1), 0)
        self.c = np.array([0, g.neck_y + (b - f) / 2, z - .5])

    def __call__(self, P):
        return np.asarray(P, float) @ self.M.T + self.c

    def turned(self, prof, c, gloss=False, dent=0., rows=22, **kw):
        g = self.g
        T = lathe(prof, sx=self.sx, sy=self.sy, n=g.n(40, 14), rows=g.n(rows, 8) if rows else 0)
        if dent:
            d = np.array([math.cos(1 + dent), -abs(math.sin(1 + dent)), .4]) * self.R
            near = np.exp(-((T - d - [0, 0, 2]) ** 2).sum(-1) / 5)
            T = T - (norm(d) * near[..., None] * min(1.3, dent))
        g.add(self(T), c, gloss, **kw)

    def band(self, z, r, c, gloss=False, out_=0., flat=(1, 1)):
        g = self.g
        g.add(self(ring((0, 0, z), self.R + out_, r, self.sx, self.sy, n=g.n(44, 14), s=g.n(7, 5), flat=flat)), c, gloss)


@part("hat")
def none(g):
    pass


@part("hat")
def pot(g):
    h = Lid(g)
    R = h.R
    h.turned([(R, 0), (R * 1.05, .2), (R * 1.08, 4.9), (R * .98, 5.7), (0, 5.9)], "#5d6068", True, dent=1.1, rows=0 if g.q < .3 else 26, to=RUST, by=lambda p: rusty(p))
    h.band(.1, .3, STEEL, True)
    s = 1 if g.rnd.random() < .5 else -1
    g.add(h(tube([(s * R * h.sx, 0, .9), (s * (R + 4), -.8, 1.4), (s * (R + 8.4), -1.4, .7)], [.55, .42, .6], g.n(14, 6), g.n(9, 6), (.5, 1.3))), "#3b3d42", True)
    g.add(h(tube([(-s * R * h.sx, -1.2, 3), (-s * (R * h.sx + 1.6), 0, 3.1), (-s * R * h.sx, 1.2, 3)], .28, g.n(10, 5), g.n(7, 5))), STEEL, True)


@part("hat")
def helm(g):
    h = Lid(g)
    R = h.R
    h.turned([(R, 0), (R, 1.4), (R * .93, 3.4), (R * .6, 5.4), (0, 6.2)], "#77706a", True, dent=.9, to=RUST, by=lambda p: rusty(p))
    h.band(.5, .7, RUST, True, .1, (.35, 1))
    g.add(h(tube([(0, -R * h.sy, .4), (0, -R * h.sy * .93, 3.2), (0, 0, 6.35), (0, R * h.sy * .93, 3.2)], .4, g.n(22, 9), g.n(7, 5), (.5, 1.4))), RUST, True)
    s = 1 if g.rnd.random() < .5 else -1
    x = R * h.sx * .92
    g.add(h(tube([(s * x, 0, 2.6), (s * (x + 2.6), -.2, 3.2), (s * (x + 4.4), -.6, 5.6), (s * (x + 4.2), -1.2, 8.4)], [1.15, 1.0, .65, .05], g.n(20, 8), g.n(12, 7))), BONE, to="#6d5a40", by=lambda p: (p[:, 2] - 36) / 6)
    g.add(h(tube([(-s * x, 0, 2.6), (-s * (x + 1.9), -.2, 3.0)], [1.15, .95], 4, g.n(12, 7))), BONE)                      # the other horn broke off
    for a in np.linspace(0, 2 * math.pi, 9)[:-1]:
        g.add(h(ball((R * h.sx * 1.05 * math.cos(a), R * h.sy * 1.05 * math.sin(a), .55), .3, g.q * .5)), STEEL, True)


@part("hat")
def stolen(g):
    """A gnome's hat, by the look of it."""
    h = Lid(g)
    R, s = h.R, 1 if g.rnd.random() < .5 else -1
    c = g.k["cloth2"] if g.rnd.random() < .5 else "#a03a30"
    g.now = "hat"
    n = g.n(40, 14)
    P = smooth([(0, 0, -.3), (0, .3, 3), (.9 * s, .6, 6.4), (3.4 * s, .6, 8.8), (6.6 * s, .2, 8), (8.6 * s, -.2, 4.6)], n)
    r = smooth([R, R * .93, R * .68, R * .42, R * .24, .3], n)[:, 0] * (1 + .05 * np.sin(np.linspace(0, 34, n)))
    g.add(h(tube(P, r, n, g.n(30, 11), (h.sx, h.sy), (1, 0, 0))), c, to=mix(c, "#1c1510", .5), by=lambda p: .6 * rusty(p))
    g.add(h(ball(P[-1] + [0, 0, -.6], 1.0, g.q)), "#d9d0b8")
    g.now = "head"
    h.band(.2, .85, "#cfc4a8", False, .15, (.7, 1))


@part("hat")
def cap(g):
    h = Lid(g)
    R, c = h.R, g.k["leather"]
    h.turned([(R, -.6), (R * 1.02, 1), (R * .93, 3.4), (R * .55, 5.3), (0, 5.9)], c)
    g.add(h(tube([(0, -R * h.sy * 1.02, .3), (0, -R * h.sy * .95, 3.4), (0, 0, 6.0), (0, R * h.sy * .95, 3.4)], .22, g.n(22, 9), 5)), ROPE)
    for s in (-1, 1):                                                                                                      # goggles pushed up
        p = np.array([s * 2.0, -R * h.sy * 1.0, 2.4])
        M = along((0, 0, 0), (s * .25, -1, .45))
        g.add(h(lathe([(1.45, -.6), (1.6, .5), (1.85, .55), (1.85, .95), (1.4, 1.0)], p, n=g.n(24, 10), rows=0, rot=M)), "#a5793a", True)
        g.add(h(ball(p + [s * .1, -.55, .25], (1.4, 1.4, .35), g.q, M)), "#6fb0a8", True)
    h.band(2.0, .5, "#2e221a", False, .05, (.3, 1.3))


@part("hat")
def topper(g):
    h = Lid(g)
    R, c = h.R, mix(g.k["cloth2"], "#1c1a20", .55)
    a, t = np.linspace(0, 2 * math.pi, g.n(56, 18) + 1), np.linspace(0, 1, g.n(8, 4))[:, None]
    B = np.stack([(R + 3.4 * t) * h.sx * np.cos(a), (R + 3.2 * t) * h.sy * np.sin(a), .9 * t * np.sin(2 * a + 1) + .35 * t * np.sin(5 * a)], -1)
    g.add(h(out(grid(np.concatenate([B + [0, 0, .16], B[::-1] - [0, 0, .16], B[:1] + [0, 0, .16]])))), c)
    s = 1 if g.rnd.random() < .5 else -1
    n = g.n(34, 12)
    P = smooth([(0, 0, 0), (.5 * s, 0, 2.6), (-.5 * s, .1, 5), (1.2 * s, .1, 7.4), (2.0 * s, .2, 9.6)], n)
    r = R * (.98 + .07 * np.sin(np.linspace(0, 19, n)))
    g.add(h(tube(P, r, n, g.n(34, 12), (h.sx, h.sy), (1, 0, 0))), c)
    h.band(.9, .8, g.k["cloth"], False, .1, (.3, 1))
    g.add(h(tube([(-s * R * .8, -R * h.sy * .6, 1), (-s * R, -R * h.sy * .75, 5), (-s * (R + 1.6), -R * h.sy * .6, 9)], [.16, .9, .05], g.n(14, 6), g.n(8, 5), (.12, 1))), "#c9b48a")


@part("hat")
def toadstool(g):
    h = Lid(g, askew=.8)
    R = h.R
    h.turned([(R * .8, -.2), (R * 1.75, -.5), (R * 1.82, .6), (R * 1.5, 3.4), (R * .8, 5.6), (0, 6.3)], "#b8402e", True, to="#6a1f1c", by=lambda p: (p[:, 2] - 35) / 5)
    for i in range(11):
        a, d = i * 2.4, .25 + .068 * i
        r = R * 1.7 * d
        z = np.interp(d * 1.7, [0, .8, 1.5, 1.82], [6.3, 5.6, 3.4, .6])
        g.add(h(ball((r * math.cos(a) * h.sx, r * math.sin(a) * h.sy, z), np.array([1, 1, .45]) * g.any(.55, 1.0), g.q * .6, along((0, 0, 0), (math.cos(a) * d, math.sin(a) * d, 1.1 - d)))), "#efe4cf")


@part("hat")
def bucket(g):
    h = Lid(g)
    R = h.R
    for i in range(13):                                                                                                    # staves, one missing
        if i == 4:
            continue
        a = i * 2 * math.pi / 13
        d, w, top = np.array([math.cos(a) * h.sx, math.sin(a) * h.sy, 0]), np.array([-math.sin(a), math.cos(a), 0]), 6.2 + g.any(-.5, .6)
        P = [[d * (R + e) * (1.05 - .02 * z) + w * v * R * .235 + [0, 0, z] for v, e in ((-1, 0), (1, 0), (1, .5), (-1, .5), (-1, 0))] for z in (0, 0, top, top)]
        P[0], P[3] = [np.mean(P[0], 0)] * 5, [np.mean(P[3], 0)] * 5
        g.add(h(out(grid(np.array(P)))), mix(WOOD, "#a8865a", g.any(0, .6)))
    h.turned([(R * .96, 5.2), (0, 5.3)], WOOD, rows=0)
    for z in (1.1, 4.6):
        h.band(z, .5, RUST, True, .75, (.25, 1))
    g.add(h(tube([(-R * 1.1 * h.sx, 0, 1), (-R * .8, -R * 1.2, -.2), (R * .8, -R * 1.25, .1), (R * 1.1 * h.sx, 0, 1)], .18, g.n(20, 8), 5)), STEEL, True)


@part("hat")
def crown(g):
    h = Lid(g, z=32.3)
    R = h.R
    n = 7
    a = np.linspace(0, 2 * math.pi, n * 6 + 1)
    tops = np.interp(np.arange(len(a)) % 6, [0, 3, 6], [1.7, 4.6, 1.7]) * (1 - .3 * (np.arange(len(a)) // 6 % 3 == 1))
    P = np.stack([np.stack([(R + .1 + .5 * u) * np.cos(a) * h.sx, (R + .1 + .5 * u) * np.sin(a) * h.sy, tops * u], -1) for u in np.linspace(0, 1, 6)])
    g.add(h(both(grid(P))), "#b8892e", True, to=RUST, by=lambda p: rusty(p))
    h.band(.2, .4, "#c79a45", True, .1)
    for i in range(n):
        b = (i + .5) * 2 * math.pi / n
        g.add(h(ball((R * 1.05 * math.cos(b) * h.sx, R * 1.05 * math.sin(b) * h.sy, 1.5), .5, g.q * .6)), ["#b8402e", "#4f9a8a", "#d9cfa8"][i % 3], True)


@part("hat")
def topknot(g):
    c = np.array([0, g.neck_y + .4, g.head[-1, 0] - .5])
    for i in range(g.n(20, 11)):
        a, d = i * 2.4, g.any(.6, 2.6)
        g.add(tube([c + [.4 * math.cos(a), .4 * math.sin(a), 0], c + [.25 * math.cos(a), .25 * math.sin(a), 1.8], c + [d * math.cos(a), d * math.sin(a), g.any(3.8, 5.6)], c + [1.7 * d * math.cos(a), 1.7 * d * math.sin(a), g.any(2, 4.5)]], [.3, .3, .26, .03], g.n(11, 6), 5), mix("#241c1a", "#7a3a22", g.any(0, .7)))
    g.add(ring(c + [0, 0, 1.6], .75, .32, n=g.n(18, 9), s=5), ROPE)
    bone(g, c + [-3.6, -.7, 1.3], c + [3.6, -.7, 2.2], .33)


def bone(g, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float)
    g.add(tube([a, (a + b) / 2, b], [r * 1.2, r * .85, r * 1.2], g.n(9, 5), g.n(9, 6)), BONE)
    side = norm(np.cross(b - a, [0, 1., .1]))
    for p in (a, b):
        for s in (-1, 1):
            g.add(ball(p + side * s * r * 1.05, r * 1.35, g.q * .7), BONE)


# ---- bodies --------------------------------------------------------------------------------------------------------------
@part("body")
def potbelly(g):
    g.set_body([(13.4, 0, 0, 0), (14.1, 3.9, 3.5, 3.0), (16.4, 5.4, 5.6, 3.6), (18.6, 5.1, 5.1, 3.9), (21, 4.2, 3.1, 4.4), (23, 3.4, 1.9, 4.0), (24.6, 1.9, 1.5, 2.3), (25.3, 0, 0, 0)])


@part("body")
def scrawny(g):
    g.set_body([(13.4, 0, 0, 0), (14.1, 3.3, 2.5, 2.4), (16.4, 3.3, 2.5, 2.7), (18.6, 3.5, 2.6, 3.3), (21, 3.8, 2.5, 4.2), (23, 3.2, 1.8, 3.9), (24.6, 1.8, 1.4, 2.2), (25.3, 0, 0, 0)])


@part("body")
def barrel(g):
    g.set_body([(13.4, 0, 0, 0), (14.1, 4.1, 3.2, 3.1), (16.4, 4.9, 4.1, 3.8), (18.6, 5.3, 4.3, 4.4), (21, 5.0, 3.4, 4.9), (23, 3.8, 2.1, 4.3), (24.6, 2.0, 1.5, 2.4), (25.3, 0, 0, 0)])


# ---- outfits -------------------------------------------------------------------------------------------------------------
def belt(g, z=15.9, buckle=False):
    g.add(tube([g.at(a, z + .35 * math.sin(math.radians(a * 2)), .55) for a in np.linspace(0, 360, 40)], .42, g.n(40, 16), g.n(7, 5), cap=False), g.k["leather"] if buckle else ROPE)
    c = g.at(-96, z, .8)
    if buckle:
        g.add(ring(c, .95, .24, rot=along((0, 0, 0), (0, -1, 0)), n=5, s=5), "#c79a45", True)
    else:
        g.add(ball(c, .7, g.q * .8), ROPE)
        for x in (-.7, .5):
            g.add(tube([c, c + [x, -.35, -1.4], c + [x * 1.5, 0, -g.any(2.2, 3.4)]], [.3, .24, .3], g.n(8, 5), 5), ROPE)


@part("outfit")
def sack(g):
    g.cloth(12.9, 23.2, 0, 360, .4, mix("#a08a5e", g.k["cloth"], .3), 1.6, .9)
    g.patch(g.any(-80, -60), g.any(18.5, 20.5), g.k["cloth2"], .6)
    g.patch(g.any(-150, -120), 17.5, g.k["cloth"], .6, .8)
    belt(g)


@part("outfit")
def vest(g):
    g.cloth(14.6, 23.4, -48, 228, .45, g.k["leather"], .9, .5)
    for a in (-48, 228):
        g.add(tube([g.at(a, z, .55) for z in np.linspace(14.8, 23, 9)], .28, g.n(14, 6), 5), mix(g.k["leather"], "#d8b98a", .5))
    g.add(ball(g.at(-90, 16.6, -.02), (.42, .2, .5), g.q * .6), g.dark)                                                   # navel
    g.cloth(13.4, 15.2, 0, 360, .3, g.k["cloth"], .3)
    belt(g, 15.0, True)


@part("outfit")
def overalls(g):
    g.cloth(13.4, 17.6, 0, 360, .35, g.k["cloth"], .2)
    g.cloth(17.2, 21.6, -128, -52, .4, g.k["cloth"])
    g.patch(-90, 19.4, mix(g.k["cloth2"], "#d8c9a0", .35), .55, 1.2)
    g.add(tube([g.at(-60, 21.2, .6), g.at(-52, 22.6, .7), (2.6, -.4, 24.6), (2.4, 2.4, 24.0), g.at(60, 18, .5)], .5, g.n(18, 8), g.n(7, 5), (.35, 1)), g.k["cloth"])
    g.add(ball(g.at(-61, 21.1, .75), (.5, .25, .5), g.q * .6), "#c79a45", True)
    g.add(tube([g.at(-121, 21.2, .5), g.at(-126, 19, .9), g.at(-120, 16.8, 1.0)], .5, g.n(9, 5), g.n(7, 5), (.35, 1)), g.k["cloth"])   # the other strap hangs


@part("outfit")
def scrap(g):
    g.cloth(13.2, 23.0, 0, 360, .3, mix(g.k["cloth"], "#2a2520", .3), .9, .4)
    c = g.at(-92, 19.6, .55)
    M = along((0, 0, 0), (-.06, -1, .12))
    g.add(lathe([(0, .55), (2.3, .5), (2.8, .1), (3.15, .15), (3.2, -.1)], c, n=g.n(30, 12), rows=0, rot=M), "#6b6e76", True, to=RUST, by=lambda p: rusty(p))
    for a in (.6, 2.4, 3.9, 5.5):
        g.add(ball(c + M @ [2.75 * math.cos(a), 2.75 * math.sin(a), .25], .3, g.q * .5), STEEL, True)
    p = np.array([-3.9, .4, 23.4])                                                                                         # shoulder: a lid with a spike
    M = along((0, 0, 0), (-.7, 0, 1))
    g.add(lathe([(0, .9), (1.6, .6), (2.5, -.3)], p, n=g.n(24, 10), rows=g.n(8, 5), rot=M), "#7d8088", True)
    g.cone(p + M @ [0, 0, .7], p + M @ [0, 0, 3.4], .5, RUST, True)
    belt(g, 15.6, True)


# ---- feet: s = -1 right, 1 left -------------------------------------------------------------------------------------------
@part("feet")
def bare(g, s):
    x = 2.95 * s
    g.add(ball((x, .1, 1.25), (1.25, 1.45, 1.25), g.q), g.skin)
    g.add(ball((x + .1 * s, -1.7, .85), (1.65, 2.3, .85), g.q, turn(0, 0, 8 * s)), g.skin)
    for i, t in enumerate((-1.05, 0, 1.05)):
        p = np.array([x + .25 * s + t, -3.1 + .25 * abs(t), .58])
        g.add(ball(p, (.6, .95, .55), g.q * .8), mix(g.skin, g.pink, .4))
        g.cone(p + [0, -.6, .05], p + [.06 * t, -1.35, -.22], .3, "#3a3026")


@part("feet")
def boot(g, s):
    x = 2.95 * s
    c = mix(g.k["leather"], "#241a14", g.any(0, .4))
    g.add(ball((x, -1.4, 1.2), (1.95, 2.9, 1.25), g.q, turn(0, 0, 9 * s), .85), c)
    g.add(ball((x, -1.35, .38), (2.1, 3.05, .4), g.q, turn(0, 0, 9 * s), .6), "#241812")
    g.add(ball((x + .4 * s, -3.4, 1.35), (.6, .5, .5), g.q * .7), g.skin)                                                  # a toe looks out
    g.now = g.now.replace("foot", "shin")
    g.add(lathe([(1.75, .9), (1.65, 2.6), (2.0, 4.4), (2.45, 5.4)], (x * .97, .2, 0), n=g.n(22, 9), rows=g.n(10, 5)), c)
    g.add(ring((x * .97, .2, 5.3), 2.4, .28, n=g.n(24, 9), s=5), mix(c, "#d8b98a", .4))


@part("feet")
def wraps(g, s):
    bare(g, s)
    x = 2.75 * s
    for i, y in enumerate((-1.9, -1.0)):
        g.add(ring((x + .3 * s, y, .85), 1.62, .3, .98, .62, rot=turn(90 + 8 * (i - .5), 0, 0), n=g.n(22, 9), s=5, flat=(.5, 1.5)), "#c3b592")
    g.now = g.now.replace("foot", "shin")
    for i in range(6):
        g.add(ring((x, .2, 2.0 + .85 * i), 1.12 + .06 * i, .32, rot=turn(g.any(-14, 14), g.any(-14, 14), 0), n=g.n(20, 8), s=5, flat=(.45, 1.5)), mix("#c3b592", "#7a6a4a", g.any(0, .5)))


# ---- on the back ----------------------------------------------------------------------------------------------------------
@part("pack")
def nothing(g):
    pass


def straps(g):
    now, g.now = g.now, "body"
    for s in (-1, 1):
        g.add(tube([(3.4 * s, 3.4, 23.0), (3.3 * s, .4, 24.7), (3.5 * s, -2.5, 23.0), (3.8 * s, -3.4, 20.5), (4.7 * s, -2.6, 17.8), (4.6 * s, 2.6, 16.6)], .45, g.n(24, 9), g.n(7, 5)), ROPE)
    g.now = now


@part("pack")
def loot(g):
    straps(g)
    c = g.k["cloth2"]
    g.add(ball((.5, 7.2, 19.0), (5.3, 3.7, 5.4), g.q * 1.4, turn(0, 9, 0), .85), mix(c, "#a08a5e", .45), to=mix(c, "#1c1510", .5), by=lambda p: (19 - p[:, 2]) / 9 + .2 * np.sin(p[:, 0] * 1.7))
    g.add(ring((.9, 6.8, 24.1), 2.0, .35, n=g.n(24, 9), s=5), ROPE)
    g.add(lathe([(1.9, 24.0), (2.9, 25.4), (3.1, 26.0)], (.9, 6.8, 0), n=g.n(22, 9), rows=g.n(6, 4)), mix(c, "#a08a5e", .45))
    bone(g, (2.2, 6.5, 23.5), (4.6, 7.4, 30.2), .42)
    g.add(tube([(-.2, 7, 24), (-1.6, 7.3, 31)], .32, 4, g.n(7, 5)), WOOD)
    g.add(ball((-1.75, 7.35, 32), (1.0, .35, 1.5), g.q, turn(0, -11, 0)), WOOD)                                               # a wooden spoon
    dangle(g)


@part("pack")
def keg(g):
    straps(g)
    M = turn(0, 78, 0)
    c = np.array([0, 7.0, 20.4])
    g.add(lathe([(2.9, -5.4), (3.6, -2.6), (3.8, 0), (3.6, 2.6), (2.9, 5.4)], c, n=g.n(28, 11), rows=g.n(14, 6), rot=M), "#80593a", to="#4b3220", by=lambda p: .5 + .5 * np.sin(np.arctan2(p[:, 2] - 20.4, p[:, 1] - 7) * 11))
    for z, r in ((-4.2, 3.35), (-1.6, 3.8), (1.6, 3.8), (4.2, 3.35)):
        g.add(ring(c + M @ [0, 0, z], r, .4, rot=M, n=g.n(28, 11), s=5, flat=(.3, 1.2)), RUST, True)
    g.add(tube([c + [0, .8, 3.4], c + [0, .8, 4.8]], .5, 3, g.n(8, 6)), WOOD)
    dangle(g)


@part("pack")
def basket(g):
    straps(g)
    c = np.array([0, 6.9, 14.6])
    g.add(both(lathe([(3.1, 0), (4.0, 3), (4.3, 6.5), (4.9, 9)], c, sy=.78, n=g.n(30, 12), rows=g.n(12, 6))), "#8d6b40")
    for i in range(9):
        g.add(ring(c + [0, 0, .5 + i], np.interp(.5 + i, [0, 3, 6.5, 9], [3.1, 4.0, 4.3, 4.9]) + .1, .32, 1, .78, n=g.n(34, 12), s=5), mix("#8d6b40", "#c9a468", (i % 2) * .7))
    for i in range(7):
        a = i * 2.4
        p = c + [2.4 * math.cos(a) * (i > 0), 1.8 * math.sin(a) * (i > 0), 9.3 + .8 * (i == 0)]
        g.add(tube([p - [0, 0, 1], p + [0, 0, .7]], .5, 3, g.n(8, 5)), "#efe4cf")
        g.add(lathe([(1.6, .5), (1.5, 1.0), (.9, 1.7), (0, 1.95)], p, n=g.n(18, 8), rows=g.n(6, 4), rot=turn(g.any(-15, 15), g.any(-15, 15), 0)), "#b8402e" if i % 2 else "#c98a3a")
    dangle(g)


def dangle(g):
    """A frying pan on a string; it swings on the lantern's bone."""
    g.now = "lantern"
    p = np.array([8.8, 3.7, 20.1])
    g.add(tube([p + [-4, 1.5, .4], p, p + [0, 0, -1.2]], .13, g.n(8, 5), 4), ROPE)
    g.add(tube([p + [0, 0, -1.0], p + [0, 0, -4.6]], .32, 4, g.n(7, 5), (.5, 1.2)), "#3b3d42", True)
    g.add(lathe([(0, 0), (1.8, 0), (2.3, .9), (2.05, .9), (1.6, .25), (0, .25)], p + [0, 0, -6.6], n=g.n(24, 10), rows=0, rot=turn(90, 0, 70)), "#3b3d42", True)
    g.now = "pack"


# ---- in the hand: p(z) is the place z along the grip ----------------------------------------------------------------------
def stick(g, p, a, b, r, bend=.5, c=WOOD):
    z = np.linspace(a, b, 6)
    off = np.array([[g.any(-bend, bend), g.any(-bend, bend), 0] if abs(v) > 2.5 else [0, 0, 0] for v in z])
    P = np.array([p(v) for v in z]) + off
    g.add(tube(P, r, g.n(26, 9), g.n(10, 6)), c, to=mix(c, "#2b1c10", .6), by=lambda q: rusty(q))
    return P[-1]


@part("holds")
def bow(g, p, M):
    """Bent out of whatever branch was lying about; one end is longer than the other."""
    from .weapons import EDGE, SIDE
    A = np.array([SIDE, EDGE, GRIP["R"]]).T
    at = lambda e, z, s=0.: p(0) + A @ np.array([s, e, z])
    a = np.linspace(-1, 1, 13)
    g.add(tube([at(1.0 - 3.2 * abs(v) ** 1.6, v * (8.2 if v < 0 else 9.4), .35 * math.sin(5 * v)) for v in a], [.2, .45, .62, .66, .55, .4, .18], g.n(34, 12), g.n(12, 6)), WOOD, to="#4a3320", by=lambda q: rusty(q))
    g.add(tube([at(-2.0, -8.0), at(-2.0, 0), at(-2.0, 9.2)], .1, g.n(6, 4), 5), ROPE)
    for z in (-1.3, -.4, .5, 1.4):
        g.add(ring(at(1.0, z), .74, .24, rot=along((0, 0, 0), GRIP["R"]) @ turn(g.any(-14, 14), 0, 0), n=g.n(14, 8), s=5), ROPE)


@part("holds")
def club(g, p, M):
    end = stick(g, p, -4.5, 12, [.55, .5, .6, 1.0, 1.6, 1.9, 1.3], .45)
    for i in range(9):
        a, z = i * 2.4, 7.0 + .55 * i
        c, d = p(z), M @ [math.cos(a), math.sin(a), .15]
        g.cone(c + d * 1.3, c + d * 3.1, .2, STEEL, True)


@part("holds")
def fork(g, p, M):
    stick(g, p, -9, 11, [.42, .45, .42, .38], .35, "#777c84")
    c = p(11.4)
    g.add(tube([c + M @ [-1.7, 0, 1.2], c + M @ [-1.2, 0, 0], c, c + M @ [1.2, 0, 0], c + M @ [1.7, 0, 1.2]], .45, g.n(16, 8), g.n(8, 5)), STEEL, True)
    for x, bend in ((-1.7, -.1), (0, .0), (1.7, .9)):                                                                      # one prong is bent
        g.add(tube([c + M @ [x, 0, 0 if x == 0 else 1], c + M @ [x, 0, 3], c + M @ [x + bend, -.3 * bend, 6]], [.4, .34, .05], g.n(9, 5), g.n(7, 5)), STEEL, True)


@part("holds")
def spear(g, p, M):
    end = stick(g, p, -13, 13, .45, .7)
    P = [[end + M @ [x * f, y, z] for x, y in ((-1, 0), (0, -.35), (1, 0), (0, .35), (-1, 0))] for z, f in ((-.6, .35), (.6, 1.25), (2.2, .85), (3.0, 1.0), (4.6, .45), (6.0, .01))]
    g.add(out(grid(np.array(P))), "#a9b0b8", True, to=RUST, by=lambda q: rusty(q))
    for i in range(4):
        g.add(ring(end + M @ [0, 0, -1.4 + .45 * i], .62, .26, rot=M @ turn(g.any(-18, 18), 0, 0), n=g.n(16, 8), s=5), ROPE)
    g.add(tube([end - M @ [0, 0, 1.4], end + [1.0, -.2, -3.2], end + [1.5, 0, -5.6]], [.2, .8, .05], g.n(12, 6), g.n(7, 5), (.15, 1)), "#a03a30")


@part("holds")
def torch(g, p, M):
    end = stick(g, p, -7, 8, [.5, .5, .65], .4)
    g.add(ball(end, (1.15, 1.15, 1.6), g.q, M), "#3a2a20")
    for r, h, c, w in ((1.25, 5.2, "#ff7a2a", 1.3), (.85, 3.7, "#ffc04a", 1.7), (.45, 2.4, "#fff0b0", 2.0)):
        g.add(tube([end + [0, -.02, -.2], end + [.2, 0, h * .35], end + [-.25, 0, h * .7], end + [.35, .1, h]], [r * .7, r, r * .6, .03], g.n(14, 7), g.n(12, 6)), c, glow=w)


@part("holds")
def sword(g, p, M):
    stick(g, p, -2.6, 2.4, .5, 0, "#4b2e1f")
    g.add(ball(p(-3.0), .8, g.q * .7), RUST, True)
    g.add(tube([p(2.4) + M @ [-2.3, 0, .6], p(2.4), p(2.4) + M @ [2.3, 0, -.1]], [.4, .5, .4], g.n(9, 5), g.n(8, 5)), RUST, True)
    z = np.linspace(2.4, 16, 12)
    chip = np.where(np.arange(12) % 4 == 2, .55, 1)
    W = np.interp(z, [2.4, 11, 14.2, 16], [1.0, 1.5, 1.35, .01])
    P = [[p(v) + M @ [x, y, 0] + [.045 * (v - 2.4) ** 1.6 * .35, 0, 0] for x, y in ((-w, 0), (0, -.22), (w * c, 0), (0, .22), (-w, 0))] for v, w, c in zip(z, W, chip)]
    g.add(out(grid(np.array(P))), "#9aa0a8", True, to=RUST, by=lambda q: rusty(q))


@part("holds")
def femur(g, p, M):
    bone(g, p(-5), p(11), .8)


@part("holds")
def fish(g, p, M):
    """Yesterday's."""
    c = p(6.6)
    g.add(ball(c, (1.25, 2.0, 5.2), g.q * 1.2, M), "#6f8f98", True, to="#c9cfc4", by=lambda q: (-(q[:, 1] - c[1]) + .3) / 2.4)
    g.add(tube([p(-1.4), p(2.6)], [.55, .8], 5, g.n(9, 6)), "#6f8f98", True)
    for s in (-1, 1):
        g.add(tube([p(-1.2), p(-2.6) + M @ [0, s * .9, 0], p(-4.2) + M @ [0, s * 2.1, 0]], [.4, .8, .05], g.n(8, 5), g.n(7, 5), (.2, 1)), "#557680")
    for x in (-1, 1):
        e = p(9.7) + M @ [x * .82, -.4, 0]
        g.add(ball(e, .5, g.q * .6), "#f2ecd0", True)
        g.add(ball(e + M @ [x * .3, -.12, 0], .27, g.q * .5), DARK, True)
    g.add(tube([p(6) + M @ [0, 1.8, 2], p(6) + M @ [0, 3.1, .2], p(6) + M @ [0, 1.8, -2.6]], [.05, .8, .05], g.n(9, 5), g.n(6, 5), (1, .2)), "#557680")


# ---- the goblin -----------------------------------------------------------------------------------------------------------
def fist(g, side):
    s, h, ax = (-1 if side == "R" else 1), HAND[side], GRIP[side]
    g.add(ball(h, (1.2, 1.2, 1.4), g.q), g.skin)
    out_ = norm(np.cross(ax, [0, -1., 0]))
    front = -norm(np.cross(ax, out_)) if np.cross(ax, out_)[1] > 0 else norm(np.cross(ax, out_))
    for i in range(3):
        c = h + ax * (.95 - .85 * i)
        tip = c + front * 1.45 - out_ * .45 * s
        g.add(tube([c + out_ * 1.15 * s, c + front * 1.25 + out_ * .85 * s, tip], [.42, .46, .36], g.n(8, 5), g.n(8, 5)), g.skin)
        g.cone(tip + out_ * .1 * s, tip - out_ * .9 * s + front * .1, .26, "#3a3026")


def goblin(k, q=1.):
    g = Goblin({**BASE, **k}, q)
    k = g.k
    for slot in ("head", "body"):
        g.use(slot)
    for i, s in enumerate((-1, 1)):                                                                                         # legs like sticks, with knobbly knees
        side, x = "RL"[i], 2.75 * s
        g.now = "foot" + side
        g.use("feet", s, which=i)
        g.now = "shin" + side
        g.add(tube([(x, .2, 1.6), (x + .12 * s, .3, 5), (x, .2, 8.6)], [.95, 1.05, .95], g.n(10, 5), g.n(11, 7)), g.skin)
        g.add(ball((x, -.15, 8.6), (1.3, 1.35, 1.25), g.q), g.dark)
        g.now = "thigh" + side
        g.add(tube([(x, .2, 8.4), (x, .2, 16)], [1.0, 1.7], 5, g.n(12, 7)), g.skin)
        g.chance(90, i)
        low = g.any(9.2, 11.3)
        a = np.linspace(0, 2 * math.pi, g.n(30, 13))
        rag = .55 * (np.arange(len(a)) % 2) + .4 * np.sin(a * 2 + s)
        rag[-1] = rag[0]
        P = np.array([[(x + r * math.cos(b), .2 + r * math.sin(b), low + (16.4 - low) * u + e * (1 - u)) for b, e in zip(a, rag)] for u, r in ((0, 2.1 + .1 * s), (.35, 2.25), (.75, 2.5), (1, 2.3))])
        g.add(both(grid(P)), k["cloth"], to=mix(k["cloth"], "#1c1510", .5), by=lambda p, low=low: (low + 2 - p[:, 2]) / 3)
    g.now = "body"
    g.add(g.oval(g.body, .2, g.n(34, 14), g.n(36, 14)), g.skin)
    g.add(tube([(0, .6, 23), (0, -.6, 25.4), (0, g.neck_y + .3, 27)], [2.0, 1.7, 1.8], g.n(8, 5), g.n(14, 8)), g.dark)
    g.use("outfit")
    for side, s, line in (("R", -1, [(-3.0, .2, 23.2), (-5.6, -.1, 21.2), (-7.5, -1.6, 18.7), (-9.1, -3.9, 19.2)]), ("L", 1, [(3.0, .2, 23.2), (6.0, .3, 21.0), (7.1, -1.6, 18.4), (4.9, -3.5, 19.7)])):
        g.now = "sleeve" + side
        g.chance(91, s + 1)
        g.add(tube(line, [1.55, 1.2, 1.15, .9], g.n(20, 9), g.n(13, 8)), g.skin)
        g.add(ball(line[2], 1.32, g.q), g.dark)                                                                            # elbow
        if k["outfit"] != "vest":
            g.add(tube(line[:2], [1.95, 1.75], g.n(6, 4), g.n(14, 8)), k["cloth2"] if s > 0 else k["cloth"])
        a, b = np.array(line[2]), np.array(line[3])
        for t in (.35, .6, .85):
            g.add(ring(a + (b - a) * t, 1.12 - .1 * t, .3, rot=along(a, b) @ turn(g.any(-12, 12), 0, 0), n=g.n(18, 8), s=5, flat=(.5, 1.4)), "#c3b592" if s > 0 else k["leather"])
        g.now = "hand" + side
        fist(g, side)
    M = along((0, 0, 0), GRIP["R"])
    g.now = "handR"
    g.use("holds", lambda z: HAND["R"] + GRIP["R"] * z, M)
    g.now = "head"
    g.add(g.oval(g.head, g.neck_y, g.n(44, 16), g.n(52, 18)), g.skin, to=g.dark, by=lambda p: .55 * np.clip((p[:, 1] - g.neck_y) / 5, 0, 1) + .25 * np.clip((27 - p[:, 2]) / 5, 0, 1))
    for s in (-1, 1):                                                                                                      # cheekbones
        w = g.size(g.head, 27)[0]
        g.add(ball(g.on(s * w * .62, 27.1, -.55), (1.35, 1.0, 1.0), g.q), mix(g.skin, g.pink, .35))
    for i, slot in enumerate(("ears", "ears", "eyes", "mouth", "nose", "hair", "hat")):
        if slot == "ears":
            g.use(slot, (-1, 1)[i], which=i)
        else:
            g.use(slot)
        g.now = "head"
    g.now = "pack"
    g.use("pack")
    m = pack(g.S)
    g.chance(99)
    p, a = m["T"], g.rnd.uniform(0, 6.28, 6)                                                                               # nothing on a goblin is straight
    A = .85 * k["crooked"] * np.clip((p[..., 2] - 2.5) / 6, 0, 1)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    bend = np.stack([1.3 * np.sin(.24 * z + a[0]) + .5 * np.sin(.3 * y + a[1]), .7 * np.sin(.27 * z + a[2]) + .4 * np.sin(.3 * x + a[3]), .8 * np.sin(.2 * x + a[4]) + .4 * np.sin(.33 * y + a[5])], -1)
    return dict(m, T=(p + bend * A[..., None]) * (1 if k["tall"] == 1 else k["tall"]), C=np.concatenate(g.C), B=np.array(g.names), parts={s: k[s] for s in PARTS})
