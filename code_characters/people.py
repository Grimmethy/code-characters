"""Ordinary people of nine races, in loose pieces: a body, heads, hair and simple clothes that all share one set of bones.

Every piece is its own small model. The page puts them together, dyes them and reshapes them, so one shirt fits everybody.
Colours here are only light and dark: "skin", "hair", "top" and so on say which dye goes over them.
Axes: x to the character's left, y to the back, z up; the character looks along minus y.
"""
import math

import numpy as np

from .shapes import along, ball, both, grid, lathe, norm, rgb, ring, smooth, tube, turn

HR, HL = np.array([-9.6, -4.6, 19.6]), np.array([3.75, -4.0, 20.4])
STAFF, FIST = norm(np.array([-3.6, -1.0, 16.0])), norm(np.array([.4, -.3, 1.0]))
ARMS = {"R": [(-3.0, .2, 23.2), (-5.6, -.1, 21.2), (-7.5, -1.6, 18.7), (-9.1, -3.9, 19.2)],
        "L": [(3.0, .2, 23.2), (6.0, .3, 21.0), (7.1, -1.6, 18.4), (4.9, -3.5, 19.7)]}
TORSO = [(4.6, 14.6), (5.0, 16.3), (4.5, 18.4), (4.0, 20.6), (3.7, 22.6), (2.6, 24.2), (1.5, 25)]
LIGHT, MID, DARK, DEEP = "#ffffff", "#d2d2d2", "#a6a6a6", "#6e6e6e"
HEAD = np.array([0, -.2, 29.6])


def waist(z):
    return np.interp(z, [p[1] for p in TORSO], [p[0] for p in TORSO])


def around(a, z, o=0.):
    a = math.radians(a)
    return np.array([(waist(z) + o) * math.cos(a), (waist(z) + o) * .8 * math.sin(a), z])


class Piece:
    """Collects shapes. `dye` is what colours them, `part` is what they are tied to."""

    def __init__(self, dye, part="body", q=.42, seed=1):
        self.dye, self.part, self.q, self.shapes = dye, part, q, []
        self.rnd = np.random.default_rng(seed)

    def add(self, T, shade=LIGHT, dye=None, part=None, metal=False, glow=0.):
        self.shapes.append((T, rgb(shade), metal, glow, part or self.part, dye or self.dye))

    def n(self, count, least=4):
        return max(least, int(round(count * self.q)))

    def shade(self, lo=.72, hi=1.):
        v = int(255 * self.rnd.uniform(lo, hi))
        return f"#{v:02x}{v:02x}{v:02x}"

    def mesh(self, name):
        S = [s for s in self.shapes if len(s[0])]
        n = [len(s[0]) for s in S]
        side = [(np.arange(m) >= m // 2) * 1 if m % 2 == 0 and np.allclose(s[0][:m // 2], s[0][m // 2:, ::-1]) else np.zeros(m, int) for m, s in zip(n, S)]
        every = lambda i: np.repeat(np.array([s[i] for s in S]), n, 0)
        return dict(name=name, T=np.concatenate([s[0] for s in S]), V=np.concatenate([2 * i + a for i, a in enumerate(side)]),
                    C=every(1), G=every(2), E=every(3), B=every(4), D=every(5))


# ---- the body: neck, trunk, arms, hands, legs and bare feet
def body(p):
    I = p.n
    p.add(lathe([(r * .86, z) for r, z in TORSO if z > 20], (0, .1, 0), sy=.76, n=I(34), rows=I(26)))      # only what a collar can show
    p.add(ball((0, .2, 15.7), (4.4, 2.5, 1.9), p.q), "#efe6d2", "plain")
    p.add(tube([(0, 0, 23.5), (0, 0, 26.6)], 1.5, I(4), I(16)), part="head")
    for s, L in ((-1, "R"), (1, "L")):
        x = 2.75 * s
        p.add(lathe([(2.2, 14.6), (2.2, 13.2), (1.85, 11), (1.6, 8.7), (1.5, 8)], (x, .1, 0), n=I(24), rows=I(18)), part="thigh" + L)
        p.add(lathe([(1.5, 9.2), (1.62, 8.2), (1.68, 6.2), (1.3, 3.6), (1.12, 2.0), (1.2, 1.2)], (x, .2, 0), n=I(22), rows=I(18)), part="shin" + L)
        p.add(tube(ARMS[L], [1.1, 1.3, 1.2, .95], I(20), I(16)), part="sleeve" + L)
        h, ax = (HR, STAFF) if s < 0 else (HL, FIST)
        out, fwd = norm(np.cross(ax, [0, -1., 0])), None
        fwd = np.cross(out, ax)
        fwd = -fwd if fwd[1] > 0 else fwd
        p.add(ball(h, (1.0, 1.05, 1.2), p.q), part="hand" + L)
        for i in range(4):
            c = h + ax * (.78 - .52 * i)
            p.add(tube([c + out * s, c + fwd + out * .7 * s, c + fwd * 1.15 - out * .35 * s], .32, I(12), I(12, 5)), part="hand" + L)
        p.add(tube([h + ax * 1.0, h + ax * 1.25 + fwd * .8, h + ax * .9 + fwd * 1.3], .34, I(10), I(12, 5)), part="hand" + L)


def feet(p):                                            # left out when shoes cover them
    for s, L in ((-1, "R"), (1, "L")):
        x = 2.75 * s
        p.add(ball((x * 1.05, -1.2, .95), (1.5, 2.6, .95), p.q, turn(0, 0, 8 * s), .85), part="foot" + L)
        for i in range(5):
            p.add(ball((x * 1.05 + s * (i - 1.7) * .58, -3.65 + .16 * i, .62), (.42 - .03 * i, .55, .45), p.q * .6), "#fff0ea", part="foot" + L)


def fur(p):                                             # halflings: hair on their feet
    for s, L in ((-1, "R"), (1, "L")):
        for i in range(16):
            a, y = p.rnd.uniform(-.9, .9), p.rnd.uniform(-2.8, .6)
            c = np.array([2.9 * s + a, y, 1.55 - .3 * abs(a) + .12 * y * .4])
            p.add(tube([c, c + [a * .3, -.35, .35], c + [a * .7, -.9, .1]], [.2, .16, .03], 5, 4), p.shade(), part="foot" + L)


def tail(p, scaly=False):
    path = [(0, 2.2, 15.8), (0, 4.4, 14.4), (.6, 6.2, 11.0), (1.8, 7.6, 7.6), (3.6, 8.6, 6.4), (5.2, 8.6, 7.6)]
    p.add(tube(path, [1.0, .8, .62, .5, .4, .22], p.n(50), p.n(22)))
    a, b = np.array(path[-1]), norm(np.array([1.4, 0, 1.6]))
    p.add(ball(a + b * .9, (.95, .3, 1.35), p.q, along([0, 0, 0], b)), DARK)


# ---- heads
def face(p, wide=1., long=1., jaw=0., cheeks=0., eye=1., slant=0., brow=1., chin=0., tusks=False, lip=1.):
    """A round head with eyes, brows and a mouth painted along its surface. Returns the function that finds the surface."""
    I, hr = p.n, np.array([5.1 * wide, 4.85, 5.05 * long])
    p.part = "head"
    p.add(ball(HEAD, hr, p.q * 2))
    if jaw:
        p.add(ball((0, -.9, 26.5), (3.6 * wide + 1.1 * jaw, 3.5 + .5 * jaw, 2.0 + .35 * jaw), p.q * 1.4))
    if chin:
        p.add(ball((0, -3.6, 25.3), (1.3, 1.1, .9 * chin), p.q))
    if cheeks:
        for s in (-1, 1):
            p.add(ball((2.9 * s * wide, -3.1, 27.2), (1.6 * cheeks, 1.4, 1.35), p.q), "#ffe2da")

    def on(x, z, o=0.):
        t = max(0, 1 - (x / hr[0]) ** 2 - ((z - HEAD[2]) / hr[2]) ** 2)
        y = HEAD[1] - math.sqrt(t) * hr[1]
        if jaw:
            k = np.array([3.6 * wide + 1.1 * jaw, 3.5 + .5 * jaw, 2.0 + .35 * jaw])
            t = 1 - (x / k[0]) ** 2 - ((z - 26.5) / k[2]) ** 2
            y = min(y, -.9 - math.sqrt(t) * k[1]) if t > 0 else y
        return np.array([x, y - o, z])

    def spot(x, z, a, b, shade, o, dye="plain", tilt=0., glow=0.):
        w, ring_ = np.linspace(0, 2 * math.pi, p.n(44, 16) + 1), []
        for f in (.001, .35, .7, 1.):
            ring_.append([on(x + a * f * math.cos(v), z + b * f * math.sin(v) + tilt * a * f * math.cos(v), o) for v in w])
        p.add(both(grid(np.array(ring_))), shade, dye, glow=glow)

    for s in (-1, 1):
        x, z, k = 2.05 * s * wide, 29.0, slant * s
        spot(3.2 * s * wide, 27.0, 1.0, .6, "#ffb7a6", .03, "skin")
        spot(x, z, 1.1 * eye, 1.25 * eye, "#fbfaf7", .05, tilt=k)
        spot(x, z - .02, .88 * eye, 1.1 * eye, "#2a2f3a", .08)
        spot(x, z - .05, .78 * eye, .98 * eye, LIGHT, .11, "eye")
        spot(x, z + .05, .4 * eye, .56 * eye, "#070b16", .14)
        spot(x - .34, z + .5 * eye, .28 * eye, .33 * eye, "#ffffff", .17, glow=1.)
        lid = [on(x + u * 1.18 * eye, z + eye * (1.28 * math.sqrt(max(0, 1 - u * u)) + .02) + k * u * 1.18 * eye, .15) for u in np.linspace(-.98, .98, 9)]
        p.add(tube(lid, [.06, .16, .19, .16, .08], I(30), I(12)), "#1c1620", "plain")
        p.add(tube([on(x - .95 * s, z + 1.75 * eye - .12 * brow, .12), on(x + .1 * s, z + 1.98 * eye, .16), on(x + 1.15 * s, z + 1.72 * eye + slant, .12)],
                   [.1 * brow, .24 * brow, .06], I(22), I(14)), DARK, "hair")
    m = [on(x, 25.95 + .14 * x * x, .07) for x in np.linspace(-1.1, 1.1, 7)]
    p.add(tube(m, [.05, .12, .15, .12, .05], I(30), I(14)), "#a34b45", "plain")
    p.add(ball(on(0, 25.45, -.02), (.62 * lip, .14, .19), p.q * .7), "#ffa79a")
    if tusks:
        for s in (-1, 1):
            c = on(1.25 * s, 25.75, .05)
            p.add(tube([c + [0, .2, -.3], c + [.12 * s, -.22, .4], c + [.3 * s, -.1, 1.25]], [.36, .3, .04], I(20), I(16)), "#f4ead0", "plain")
    return on


def dragon(p):
    """Dragonborn: a muzzle, scales, a heavy brow and slit eyes."""
    I = p.n
    p.part = "head"
    p.add(ball(HEAD + [0, .3, .2], (4.7, 4.7, 4.7), p.q * 1.8))
    p.add(tube([(0, -2.2, 27.6), (0, -5.4, 27.3), (0, -8.2, 26.9), (0, -9.3, 26.7)], [3.5, 2.75, 2.1, 1.3], I(34), I(34), (1.08, .74)))
    p.add(tube([(0, -2.0, 25.6), (0, -5.2, 25.5), (0, -8.3, 25.6)], [2.7, 2.2, 1.2], I(28), I(30), (1.05, .5)), "#e9e3cf")
    p.add(tube([(-2.6, -4.6, 26.3), (-1.9, -7.9, 26.2), (0, -9.5, 26.2), (1.9, -7.9, 26.2), (2.6, -4.6, 26.3)], .14, I(40), I(12)), DEEP)
    for s in (-1, 1):
        p.add(ball((.75 * s, -9.35, 27.6), (.34, .3, .24), p.q * .7), "#3a3a3a")
        p.add(tube([(1.2 * s, -8.6, 26.3), (1.28 * s, -8.75, 25.5)], [.3, .04], I(8), I(12)), "#f4ead0", "plain")
        c = np.array([2.75 * s, -3.75, 30.0])
        way = along([0, 0, 0], [.75 * s, -1, .1])
        p.add(ball(c, (1.25, 1.3, .55), p.q * 1.2, way), "#1b1d22", "plain")
        p.add(ball(c + norm(np.array([.75 * s, -1, .1])) * .24, (1.02, 1.08, .42), p.q * 1.2, way), LIGHT, "eye")
        p.add(ball(c + norm(np.array([.75 * s, -1, .1])) * .56, (.2, .8, .14), p.q, way), "#07090c", "plain")
        p.add(ball(c + norm(np.array([.75 * s, -1, .1])) * .62 + [-.3, 0, .42], (.2, .2, .1), p.q * .6, way), "#ffffff", "plain", glow=1.)
        p.add(tube([(1.1 * s, -4.9, 30.6), (2.9 * s, -4.5, 31.8), (4.7 * s, -1.6, 31.6)], [.5, .85, .3], I(24), I(18), (1, .7)), MID)
        for i in range(12):
            a, z = p.rnd.uniform(.5, 2.4), p.rnd.uniform(26.8, 32)
            r = math.sqrt(max(.05, 1 - ((z - 29.8) / 4.7) ** 2)) * 4.72
            c = np.array([s * r * math.sin(a), .1 - r * math.cos(a), z])
            p.add(ball(c, (.62, .62, .16), p.q * .8, along([0, 0, 0], c - [0, .1, 29.8])), p.shade(.7, .95))
    for i in range(7):
        p.add(ball((0, -3.6 - .85 * i, 29.9 - .32 * i), (.75 - .05 * i, .5, .22), p.q * .7), MID)


def ears(p, length, up=.5, flop=0.):
    p.part = "ear"
    for s in (-1, 1):
        if length < .3:
            p.add(ball((5.05 * s, .2, 28.7), (.55, .95, 1.35), p.q, turn(0, 8 * s, 0)))
            p.add(ball((5.32 * s, -.15, 28.7), (.35, .55, .85), p.q * .8, turn(0, 8 * s, 0)), "#ffc4b4")
            continue
        path = [(4.7 * s, .2, 28.5), (6.2 * s, .5, 29.2), (5.1 * s + length * s, 1.2, 29.4 + length * up)]
        p.add(tube(path, [1.25, .95, .06], p.n(28), p.n(26), (1, .42), (0, 0, 1)))
        p.add(tube([np.array(c) + [0, -.32, .02] for c in path], [.75, .55, .03], p.n(24), p.n(18), (1, .3), (0, 0, 1)), "#ffbfb0")


def frills(p):
    p.part = "ear"
    for s in (-1, 1):
        root = np.array([4.3 * s, 1.0, 29.0])
        tips = [root + [s * 3.4 * math.cos(a), 1.6, 3.6 * math.sin(a)] for a in np.linspace(1.15, -.75, 5)]
        for t in tips:
            p.add(tube([root, (root + t) / 2 + [0, -.1, .1], t], [.4, .28, .05], p.n(14), p.n(14)), MID)
        rows = np.array([[root] * 5, [(root * .3 + t * .7) for t in tips], [t * .92 + root * .08 for t in tips]])
        p.add(both(grid(rows)), "#ffb9a4")


def nose(p, kind):
    p.part = "head"
    if kind == "round":
        p.add(ball((0, -5.25, 27.6), (1.05, 1.0, .95), p.q)), p.add(ball((0, -5.75, 27.45), (.6, .55, .5), p.q * .8), "#ffd0c4")
    elif kind == "small":
        p.add(ball((0, -5.0, 27.75), (.55, .55, .5), p.q)), p.add(ball((0, -5.1, 27.65), (.32, .4, .26), p.q * .7), "#ffd0c4")
    elif kind == "fine":
        p.add(tube([(0, -4.8, 29.0), (0, -5.3, 28.1), (0, -5.55, 27.55)], [.26, .38, .42], p.n(20), p.n(20)))
    elif kind == "long":
        p.add(tube([(0, -4.7, 28.9), (0, -5.9, 28.1), (0, -6.9, 27.3)], [.55, .8, .72], p.n(24), p.n(24))), p.add(ball((0, -7.0, 27.2), (.62, .5, .5), p.q * .8), "#ffc2b2")
    elif kind == "broad":
        p.add(ball((0, -5.15, 27.6), (1.25, .75, .65), p.q)), p.add(tube([(0, -4.7, 29.2), (0, -5.2, 28.1)], [.45, .6], p.n(12), p.n(18)))
        for s in (-1, 1):
            p.add(ball((.62 * s, -5.55, 27.2), (.26, .3, .18), p.q * .6), "#7c5a52")


def horns(p, kind):
    p.part = "horn"
    for s in (-1, 1):
        path = {"swept": [(2.6 * s, -2.6, 33.2), (3.9 * s, -2.4, 35.2), (5.2 * s, .6, 36.4), (5.4 * s, 3.8, 36.0)],
                "curled": [(3.4 * s, -1.6, 32.8), (6.2 * s, -.6, 33.6), (7.4 * s, 1.6, 31.4), (6.8 * s, 1.0, 28.8), (6.4 * s, -1.2, 28.6)],
                "short": [(2.4 * s, -3.2, 33.2), (2.9 * s, -4.0, 34.8), (3.0 * s, -4.0, 36.2)]}[kind]
        at = smooth(path, p.n(60))
        p.add(tube(at, np.linspace(1.05, .1, len(at)) * (1 + .07 * np.sin(np.linspace(0, 40, len(at)))), len(at), p.n(26)), "#6b5a50", "plain")


# ---- hair. The cap covers the skull, the locks give the style
def scalp(p, back=True, low=30.6):
    p.part = "hair"
    p.add(lathe([(5.3, low), (5.42, 32), (4.75, 33.9), (2.6, 35)], (0, .35, 0), sy=.95, n=p.n(60), rows=p.n(26), a0=-28, a1=208), MID)
    p.add(ball((0, .75, 30.6), (5.32, 4.95, 4.75), p.q * 1.4), MID)


def lock(p, pts, r, flat=(1, .6)):
    p.add(tube(pts, r, p.n(26), p.n(17, 6), flat, (0, 0, 1) if abs(pts[-1][2] - pts[0][2]) < 2 else (0, 1, 0)), p.shade(.74, 1.))


def fringe(p, n=8, drop=1.6, part=0.):
    for i, x in enumerate(np.linspace(-3.9, 3.9, n)):
        s = 1 if x > part else -1
        lock(p, [(x * .7, -3.9 + .1 * abs(x), 34.2), (x * .95, -5.0 + .12 * abs(x), 32.8), (x + .7 * s, -5.05 + .2 * abs(x), 32.8 - drop)], [.75, .8, .1])


def hang(p, length, n=22, flare=1.06, r=.95, wave=0., a0=-42, a1=222):
    for i, a in enumerate(np.linspace(a0, a1, n)):
        a = math.radians(a + p.rnd.uniform(-3, 3))
        L = length * p.rnd.uniform(.92, 1.06)
        w = [np.array([5.2 * f * math.cos(a) + wave * math.sin(3 * k + i), 5.0 * f * math.sin(a) + .5, z]) for k, (f, z) in
             enumerate(((.75, 34.2), (1.02, 32), (1.08, 32 - L * .5), (flare, 32 - L)))]
        lock(p, w, [.7, r, r, .16])


def nape(p, n=15, low=27.2):
    for row in range(3):
        for a in np.linspace(-24, 204, n - row):
            a, z = math.radians(a), 32.6 - 1.7 * row
            lock(p, [(5.15 * math.cos(a), 5.0 * math.sin(a) + .5, z), (5.5 * math.cos(a), 5.35 * math.sin(a) + .5, z - 1.4), (5.0 * math.cos(a), 4.95 * math.sin(a) + .45, max(low, z - 3.4))], [.8, .85, .08], (1, .5))


def cropped(p): scalp(p); nape(p); fringe(p, 9, .5)


def tousled(p):
    scalp(p)
    nape(p)
    for i in range(46):
        a, e = p.rnd.uniform(0, 6.28), p.rnd.uniform(.25, 1.35)
        d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)])
        if d[1] < -.55 and d[2] < .45:
            continue
        c = np.array([0, .5, 30.4]) + d * [5.2, 4.9, 4.6]
        lock(p, [c - d * .6, c + d * .9 + [.3, 0, .1], c + d * 1.3 + [p.rnd.uniform(-1.4, 1.4), p.rnd.uniform(-.8, 1.2), -.3]], [.9, .75, .06], (1, .8))
    fringe(p, 8, 1.7)


def bob(p): scalp(p); hang(p, 6.6, 24, 1.0); fringe(p, 9, 1.3)


def long_(p): scalp(p); hang(p, 13.5, 26, 1.12, 1.0, .25); fringe(p, 8, 2.0, 1.2)


def curls(p):
    scalp(p)
    for i in range(38):
        a = math.radians(-46 + 272 * ((i * .618) % 1))
        L, R0, N = p.rnd.uniform(6, 9), 5.3 + .4 * (i % 3), p.n(70)
        t = np.linspace(0, 1, N)
        c = smooth([(R0 * math.cos(a), R0 * .93 * math.sin(a) + .3, 33 - i % 3 * .8), (R0 * 1.15 * math.cos(a), R0 * 1.1 * math.sin(a) + .5, 33 - L)], N)
        w = .75 * np.minimum(1, t * 3 + .25)
        p.add(tube(c + np.stack([w * np.cos(i + t * L * 1.7), w * np.sin(i + t * L * 1.7), 0 * t], 1), .48 * (1 - .7 * t ** 2) + .03, N, p.n(13, 5)), p.shade())
    fringe(p, 9, 1.5)


def ponytail(p):
    scalp(p)
    p.add(ring((0, 5.6, 32.2), .95, .32, rot=turn(70, 0, 0), n=p.n(30), s=p.n(14)), DEEP)
    for i in range(9):
        x, y = .8 * math.cos(i * .7), .7 * math.sin(i * .7)
        lock(p, [(x * .5, 5.2 + y * .4, 32.2), (x * 1.6, 7.6 + y, 32.0), (x * 1.9, 8.3 + y, 27.6), (x * .8, 7.4 + y, 22.6)], [.5, .9, .85, .08], (1, .8))
    fringe(p, 8, .9)


def braid(p, a, b, r=.85, turns=6):
    a, b = np.array(a, float), np.array(b, float)
    for i in range(turns):
        f, g = i / turns, (i + 1.25) / turns
        for s in (-1, 1):
            c, d = a + (b - a) * f, a + (b - a) * min(1, g)
            p.add(tube([c + [r * .55 * s, 0, 0], (c + d) / 2 + [r * .6 * s, -.25, 0], d + [-r * .3 * s, 0, 0]], [r * .3, r * .72 * (1 - .35 * f), r * .2], p.n(16), p.n(15)), p.shade())
    p.add(ring(b, r * .5, .2, n=p.n(22), s=p.n(12)), DEEP)
    p.add(tube([b, b + [0, 0, -1.3]], [r * .5, .06], p.n(10), p.n(14)), MID)


def braids(p): scalp(p); fringe(p, 8, .9); braid(p, (-4.7, -.6, 29.6), (-4.9, -2.2, 20.6), .95, 7); braid(p, (4.7, -.6, 29.6), (4.9, -2.2, 20.6), .95, 7)


def topknot(p):
    scalp(p); fringe(p, 9, .3)
    p.add(ball((0, 1.6, 36.4), (2.0, 1.9, 1.7), p.q)), p.add(ring((0, 1.4, 35.1), 1.3, .3, n=p.n(28), s=p.n(12)), DEEP)
    for i in range(7):
        a = i * .9
        p.add(tube([(1.7 * math.cos(a), 1.6 + 1.6 * math.sin(a), 35.4), (1.9 * math.cos(a + .7), 1.6 + 1.8 * math.sin(a + .7), 36.6), (.3, 1.6, 38.0)], [.4, .5, .2], p.n(18), p.n(14)), p.shade())


def under(p): scalp(p); nape(p, 13, 28.4); fringe(p, 9, .4)            # what still shows below a hat, whatever the style


def mohawk(p):
    p.part = "hair"
    for i, t in enumerate(np.linspace(-.9, 2.3, 17)):
        c = np.array([0, -4.75 * math.cos(t + .95), 29.7 + 5.0 * math.sin(t + .95)])
        d = norm(c - [0, 0, 29.4])
        lock(p, [c - d * .4, c + d * 1.9 + [0, .3, 0], c + d * 3.6 + [0, 1.1, 0]], [.95, .85, .08], (.7, 1))


def spikes(p):                                          # dragonborn crests
    p.part = "horn"
    for row, h in ((0, 3.4), (-1, 2.5), (1, 2.5)):
        for i, t in enumerate(np.linspace(1.15, 2.75, 6)):
            c = np.array([row * 2.3, -4.6 * math.cos(t) + .3, 29.8 + 4.6 * math.sin(t) * (1 if not row else .9)])
            p.add(tube([c, c + norm(c - [0, 0, 29]) * h * .5 + [0, .5, 0], c + norm(c - [0, 0, 29]) * h + [0, 2.0, 0]], [.75, .5, .04], p.n(16), p.n(18)), p.shade())


def crown(p):
    p.part = "horn"
    for s in (-1, 1):
        for x, z, L in ((1.5, 34, 4.6), (3.2, 32.8, 4.0), (4.3, 30.9, 3.0)):
            p.add(tube([(x * s, 1.2, z), (x * 1.25 * s, 3.8, z + 1.4), (x * 1.35 * s, 3.4 + L, z + 1.7)], [.9, .65, .05], p.n(26), p.n(20)), p.shade())


def fin(p):
    p.part = "horn"
    t = np.linspace(.95, 3.1, p.n(34, 12))
    a = np.stack([0 * t, -4.6 * np.cos(t) + .3, 29.9 + 4.6 * np.sin(t)], 1)
    b = a + norm(a - [0, 0, 29]) * (3.3 * np.sin(np.linspace(.35, 2.9, len(t))) * (1 + .12 * np.sin(t * 16)))[:, None] + [0, .8, 0]
    for o in (-.18, .18):
        p.add(both(grid(np.stack([a + [o, 0, 0], (a + b) / 2 + [o, 0, 0], b]))), MID)
    for i in range(0, len(t), 3):
        p.add(tube([a[i], b[i]], [.36, .1], p.n(10), p.n(12)), LIGHT)


# ---- beards
def moustache(p):
    p.part = "head"
    for s in (-1, 1):
        lock(p, [(0, -5.35, 26.9), (1.5 * s, -5.3, 26.7), (3.1 * s, -4.3, 25.9), (3.9 * s, -3.9, 26.5)], [.35, .55, .4, .06], (1, .8))


def beard(p, length, wide=1., tied=False):
    p.part = "head"
    p.add(ball((0, -2.2, 26.1), (4.35, 3.3, 2.0), p.q * 1.3), MID)
    for row in range(3):
        for a in np.linspace(-72, 72, 13 - 2 * row):
            r = math.radians(a)
            x, L = math.sin(r), length * (math.cos(r) ** .7 * .8 + .25) * p.rnd.uniform(.9, 1.08)
            top = np.array([4.5 * x, -1.0 - 4.1 * math.cos(r) - .25 * row, 26.9 - .5 * row - .8 * math.cos(r)])
            lock(p, [top, top + [.2 * x, -.7, -L * .4], [4.0 * x * wide * (.35 if tied else .75), -4.6 - .4 * row, top[2] - L]], [.62, .8, .08], (1, .75))
    moustache(p)


# ---- clothes
def sleeves(p, how="long", grow=0., shade=LIGHT):
    for s, L in ((-1, "R"), (1, "L")):
        full = smooth(ARMS[L], p.n(48))
        cut = full[:int(len(full) * {"long": 1., "rolled": .6, "short": .42}[how])]
        r = np.interp(np.linspace(0, len(cut) / len(full), len(cut)), [0, .3, .7, 1], [1.95, 2.0, 1.95, 1.25]) + grow
        p.add(tube(cut, r, len(cut), p.n(36)), shade, part="sleeve" + L)
        d = norm(cut[-1] - cut[-3])
        p.add(ring(cut[-1], r[-1] * .97, .24 if how == "long" else .42, rot=along([0, 0, 0], d), n=p.n(40), s=p.n(14)), MID, part="sleeve" + L)


def trunk(p, o=0., low=16.7, shade=LIGHT, a0=0, a1=360):
    z = [low, *[t[1] for t in TORSO[1:]]]
    p.add(lathe([(waist(v) + o + .05, v) for v in z], sy=.82, n=p.n(70), rows=p.n(44), a0=a0, a1=a1), shade)


def collar(p, shade=MID):
    p.add(ring((0, .0, 24.5), 1.9, .42, sy=.9, rot=turn(8, 0, 0), n=p.n(50), s=p.n(16), flat=(.6, 1.2)), shade)


def laces(p, z0=20.6, z1=23.6):
    for i, z in enumerate(np.linspace(z0, z1, 4)):
        for s in (-1, 1):
            p.add(tube([around(-90 - 7 * s, z, .22), around(-90, z + .4, .34), around(-90 + 7 * s, z + .75, .22)], .09, p.n(10), 4), "#e8dcc0", "plain")


def hem(p, bottom, wide, top=17.4, shade=LIGHT, start=4.95):
    """Cloth that hangs from the waist and swings with the legs."""
    a = np.linspace(0, 2 * math.pi, p.n(110) + 1)
    rows = []
    for f in np.linspace(0, 1, p.n(26)):
        r = start + (wide - start) * f ** .8 + .28 * f * np.sin(9 * a)
        rows.append(np.stack([r * np.cos(a), r * (.82 + .1 * f) * np.sin(a) + .1, np.full(len(a), top + (bottom - top) * f)], 1))
    p.add(both(grid(np.array(rows))), shade, part="skirt")
    p.add(tube(rows[-1], .2, len(a), 5, cap=False), MID, part="skirt")


def shirt(p): trunk(p); sleeves(p); collar(p); laces(p)


def tunic(p):
    trunk(p, .1); sleeves(p, "short", .15); collar(p, DARK)
    p.add(tube([around(a, 24.0 - .0 * a, .0) * [1, 1, 1] + [0, 0, 0] for a in np.linspace(0, 360, 30)], .16, 30, 5, cap=False), DARK)


def vest(p):
    trunk(p); sleeves(p); collar(p)
    for a0, a1 in ((-72, 90), (90, 252)):
        z = np.linspace(16.0, 23.6, p.n(30))
        p.add(lathe([(waist(v) + .32, v) for v in z], sy=.84, n=p.n(50), rows=0, a0=a0, a1=a1), DEEP)
    for s in (-1, 1):
        edge = [around(-90 + 18 * s, z, .42) for z in np.linspace(16.0, 23.4, 9)]
        p.add(tube(edge, .2, p.n(40), 6), "#4c4c4c")
    for z in (17.8, 19.6, 21.4):
        p.add(ball(around(-70, z, .55), (.3, .2, .3), p.q * .6), "#c9a24c", "plain", metal=True)


def smock(p):
    trunk(p, .12); sleeves(p, "rolled", .25)
    for s, o in ((1, .35), (-1, .55)):
        p.add(tube([around(-90 + 62 * s, 23.4, o * .6), around(-90 + 30 * s, 21.8, o), around(-90 - 4 * s, 19.6, o), around(-90 - 38 * s, 17.6, o)], [.5, .75, .7, .4], p.n(40), p.n(16), (1, .3)), DARK if s < 0 else MID)


def patched(p):
    shirt(p)
    for a, z, w, g in ((-115, 19.2, 1.25, "#8f8f8f"), (-58, 21.4, .95, "#b9b9b9"), (100, 20, 1.5, "#8f8f8f")):
        g_ = [[around(a + u * w * 11, z + v * w, .22) for u in np.linspace(-1, 1, 6)] for v in np.linspace(-1, 1, 5)]
        p.add(both(grid(np.array(g_))), g)
        for u, v in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, 1), (0, -1), (-1, 0), (1, 0)):
            p.add(ball(around(a + u * w * 10, z + v * w * .9, .27), (.1, .08, .22), p.q * .4), "#efe6d2", "plain")


def seat(p, shade=LIGHT):
    p.add(lathe([(1.2, 13.3), (3.6, 13.7), (4.9, 14.7), (5.3, 15.9), (waist(17) + .3, 17), (waist(18) + .24, 18)], sy=.84, n=p.n(70), rows=p.n(40)), shade)
    p.add(tube([around(a, 18.0, .24) for a in np.linspace(0, 360, 40)], .22, 40, 6, cap=False), MID)


def legs(p, thigh=1., to=2.6, tight=1., shade=LIGHT):
    for s, L in ((-1, "R"), (1, "L")):
        x = 2.75 * s
        low = max(to, 8.0)
        p.add(lathe([(2.75 * thigh, 16.4), (2.9 * thigh, 14), (2.55 * thigh, 11), (2.15 * thigh, low)], (x * .98, .1, 0), n=p.n(48), rows=p.n(32)), shade, part="thigh" + L)
        if to < 8:
            p.add(lathe([(2.12 * thigh, 9.4), (2.2 * tight, 7.8), (2.05 * tight, 5), (1.85 * tight, to)], (x, .2, 0), n=p.n(44), rows=p.n(28)), shade, part="shin" + L)
        end, w, part = (to, 1.85 * tight, "shin") if to < 8 else (low, 2.15 * thigh, "thigh")
        p.add(ring((x, .15, end), w, .26, n=p.n(44), s=p.n(14), flat=(.8, 1.3)), MID, part=part + L)


def trousers(p): seat(p); legs(p)


def breeches(p):
    seat(p); legs(p, 1.12, 8.0)
    for s, L in ((-1, "R"), (1, "L")):
        p.add(tube([(2.75 * s + 2.5 * s, 0, 8.1), (2.75 * s + 2.9 * s, -.4, 7.2)], [.22, .1], 5, 6), "#efe6d2", "plain", part="thigh" + L)


def mended(p):
    trousers(p)
    for s, z, L in ((-1, 9.8, "thighR"), (1, 5.8, "shinL"), (1, 13, "thighL")):
        r = 2.55 if z > 12 else 2.35 if z > 8 else 2.2
        rows = [[(2.75 * s + (r + .12) * math.sin(u), .1 - (r + .12) * math.cos(u), z + v) for u in np.linspace(-.5, .5, 6)] for v in np.linspace(-1.1, 1.1, 5)]
        p.add(both(grid(np.array(rows))), DEEP if z < 8 else "#8f8f8f", part=L)


def skirt(p): seat(p); hem(p, 7.6, 7.4, 17.8)


def gown(p):
    seat(p); hem(p, 3.4, 8.4, 17.8)
    a = np.linspace(0, 2 * math.pi, 60)
    for f in (.86, .93):
        r = 4.95 + (8.4 - 4.95) * f ** .8 + .28 * f * np.sin(9 * a) + .1
        p.add(tube(np.stack([r * np.cos(a), r * (.82 + .1 * f) * np.sin(a) + .1, np.full(60, 17.8 - 14.4 * f)], 1), .13, 60, 5, cap=False), DARK, part="skirt")


def each_foot(p, f):
    for s, L in ((-1, "R"), (1, "L")):
        f(s, 2.75 * s, "foot" + L, "shin" + L)


def sole(p, s, x, foot, shade="#4a3a2c"):
    p.add(ball((x * 1.06, -1.35, .3), (2.08, 3.45, .4), p.q, turn(0, 0, 8 * s), .6), shade, "plain", part=foot)


def shoes(p):
    def one(s, x, foot, shin):
        sole(p, s, x, foot)
        p.add(ball((x * 1.06, -1.35, 1.15), (1.98, 3.3, 1.35), p.q * 1.3, turn(0, 0, 8 * s), .85), part=foot)
        p.add(lathe([(1.5, 1.4), (1.5, 2.2), (1.62, 2.7)], (x, .2, 0), n=p.n(40), rows=p.n(14)), part=foot)
        p.add(tube([(x - 1.2, -1.6, 2.0), (x, -2.1, 2.35), (x + 1.2, -1.6, 2.0)], .22, p.n(20), 6), DEEP, part=foot)
    each_foot(p, one)


def boots(p):
    def one(s, x, foot, shin):
        sole(p, s, x, foot)
        p.add(ball((x * 1.06, -1.4, 1.2), (2.02, 3.35, 1.45), p.q * 1.3, turn(0, 0, 8 * s), .85), part=foot)
        p.add(lathe([(1.75, 1), (1.72, 3), (1.95, 5), (2.3, 6.8), (2.1, 6.9)], (x, .2, 0), n=p.n(46), rows=p.n(26)), part=shin)
        p.add(ring((x, .2, 6.6), 2.3, .28, n=p.n(46), s=p.n(14)), DARK, part=shin)
        p.add(tube([(x - 1.9, .2, 3.1), (x, -1.75, 3.0), (x + 1.9, .2, 3.1)], .24, p.n(24), 6), DEEP, part=shin)
    each_foot(p, one)


def sandals(p):
    def one(s, x, foot, shin):
        sole(p, s, x, foot, "#8a6a48")
        for y, w, h in ((-2.4, 1.7, 1.55), (-.6, 1.6, 2.0)):
            p.add(tube([(x * 1.06 - w, y, .5), (x * 1.06, y - .1, h + .2), (x * 1.06 + w, y, .5)], .26, p.n(26), p.n(14), (1, .5)), part=foot)
        p.add(ring((x, .2, 2.5), 1.3, .2, n=p.n(36), s=p.n(12)), part=shin)
    each_foot(p, one)


def wraps(p):
    def one(s, x, foot, shin):
        for i, z in enumerate(np.linspace(1.9, 6.6, 7)):
            p.add(ring((x, .2, z), np.interp(z, [2, 6.6], [1.3, 1.85]), .34, rot=turn(8 * (-1) ** i, 6, 0), n=p.n(36), s=p.n(14), flat=(.6, 1.3)), p.shade(.8), part=shin)
        for i, y in enumerate((-2.6, -1.6, -.6, .3)):
            p.add(ring((x * 1.05, y, 1.0), 1.45 - .1 * (i == 0), .26, sy=.72, rot=turn(90, 0, 6), n=p.n(32), s=p.n(12), flat=(.7, 1.4)), p.shade(.8), part=foot)
    each_foot(p, one)


def belt(p):
    p.add(tube([around(a, 17.4, .62) for a in np.linspace(0, 360, 44)], .62, 44, p.n(18), (1, .3), cap=False))
    b = around(-90, 17.4, .85)
    for u, v in (((-.8, -.7), (.8, -.7)), ((.8, -.7), (.8, .7)), ((.8, .7), (-.8, .7)), ((-.8, .7), (-.8, -.7))):
        p.add(tube([b + [u[0], -.1, u[1]], b + [v[0], -.1, v[1]]], .17, 3, 6), "#c79a45", "plain", metal=True)


def rope(p):
    a = np.linspace(0, 360, p.n(200))
    for o in (0, math.pi):
        p.add(tube([around(v, 17.4 + .2 * math.sin(math.radians(v) * 16 + o), .62 + .2 * math.cos(math.radians(v) * 16 + o)) for v in a], .24, len(a), 5, cap=False), MID if o else LIGHT)
    k = around(-100, 17.3, 1.0)
    p.add(ball(k, .55, p.q))
    for s in (-1, 1):
        p.add(tube([k, k + [.5 * s, -.3, -1.8], k + [.8 * s, .1, -3.8 - .5 * s]], [.26, .24, .34], p.n(20), 6))


def sash(p):
    for i, z in enumerate((16.7, 17.4, 18.1)):
        p.add(tube([around(a, z + .2 * math.sin(math.radians(a) + i), .55) for a in np.linspace(0, 360, 44)], .55, 44, p.n(16), (1, .5), cap=False), (LIGHT, MID, LIGHT)[i])
    k = around(-50, 17.2, .9)
    p.add(ball(k, (.8, .6, .8), p.q))
    p.add(tube([k, k + [.7, -.5, -2.5], k + [.9, -.2, -5.8]], [.5, .9, 1.1], p.n(24), p.n(16), (1, .25)), MID)


def cap(p):
    p.part = "hat"
    p.add(ball((.5, .4, 34.4), (6.3, 6.0, 2.6), p.q * 1.4, turn(-6, 8, 0)))
    p.add(ring((0, .2, 32.9), 5.55, .5, sy=.95, rot=turn(-6, 2, 0), n=p.n(80), s=p.n(16), flat=(.7, 1.3)), DARK)


def straw(p):
    p.part = "hat"
    for i, (r, z) in enumerate(zip([5.6, 5.55, 5.3, 4.7, 3.6, 2.2, .8], [33.3, 34.2, 35.1, 35.9, 36.5, 36.9, 37.0])):
        p.add(ring((0, .3, z), r, .5, sy=.96, n=p.n(70), s=p.n(14), flat=(.8, 1.1)), (LIGHT, MID)[i % 2])
    for i, r in enumerate(np.arange(6.1, 10.2, .72)):
        a = np.linspace(0, 2 * math.pi, 60)
        p.add(tube(np.stack([r * np.cos(a), r * .97 * np.sin(a) + .3, 33.1 - .05 * (r - 6) ** 2 + .3 * np.sin(2 * a + 1)], 1), .5, 60, p.n(14), (1, .5), cap=False), (MID, LIGHT)[i % 2])
    p.add(ring((0, .3, 34.0), 5.85, .5, sy=.96, n=p.n(70), s=p.n(14), flat=(.4, 1.4)), "#7a3b34", "plain")


def hood(p):
    p.part = "hat"
    u, w = np.linspace(-.12, 1.02, p.n(40))[:, None], np.linspace(-42, 222, p.n(64))[None]
    e, a = u * math.pi / 2, np.radians(w)
    P = np.stack([6.3 * np.cos(e) * np.cos(a), 6.2 * np.cos(e) * np.sin(a) + .9 + 1.6 * np.sin(e) ** 3, 30.2 + 6.1 * np.sin(e) + 0 * a], -1)
    p.add(both(grid(P)))
    p.add(tube(np.concatenate([P[:, 0], P[::-1, -1]]), .38, p.n(80), 6), MID)
    p.add(lathe([(6.2, 21.6), (5.6, 23.2), (3.4, 25.0), (2.6, 25.8)], (0, .4, 0), sy=.82, n=p.n(70), rows=p.n(26)), part="body")
    p.add(tube([(-2.2, 6.0, 33.0), (0, 8.0, 32.4), (.5, 9.4, 29.6)], [2.0, 1.3, .1], p.n(24), p.n(24)))
    p.add(lathe([(6.2, 25.2), (6.3, 27.5), (6.3, 30.4)], (0, .9, 0), n=p.n(64), rows=p.n(14), a0=-42, a1=222))


def scarf(p):
    p.part = "hat"
    p.add(lathe([(5.62, 31.4), (5.78, 32.8), (5.0, 34.9), (2.6, 36.0), (.1, 36.2)], (0, .3, 0), sy=.96, n=p.n(70), rows=p.n(28)))
    p.add(ring((0, .3, 31.7), 5.72, .4, sy=.96, rot=turn(-5, 0, 0), n=p.n(70), s=p.n(14)), MID)
    p.add(ball((0, 6.0, 30.8), (.9, .7, .8), p.q))
    for s in (-1, 1):
        p.add(tube([(0, 6.0, 30.8), (1.3 * s, 6.9, 29.2), (1.9 * s, 6.8, 27)], [.5, .9, .3], p.n(20), p.n(16), (1, .35)), MID)


# ---- the list. slot: {name: (words on the button, what it is dyed with, how it is made)}
HAIR = {"cropped": ("Cropped", cropped), "tousled": ("Tousled", tousled), "bob": ("Bob", bob), "long": ("Long", long_), "curls": ("Curls", curls),
        "ponytail": ("Ponytail", ponytail), "braids": ("Braids", braids), "topknot": ("Topknot", topknot), "mohawk": ("Mohawk", mohawk),
        "spikes": ("Spikes", spikes), "crown": ("Horn crown", crown), "fin": ("Fin", fin)}
BEARDS = {"moustache": ("Moustache", moustache), "short": ("Short beard", lambda p: beard(p, 2.2)), "full": ("Full beard", lambda p: beard(p, 6.5)),
          "forked": ("Tied beard", lambda p: (beard(p, 6.0, tied=True), braid(p, (0, -5.2, 21.6), (0, -5.0, 16.8), 1.1, 5)))}
TOPS = {"shirt": ("Laced shirt", shirt), "tunic": ("Tunic", tunic), "vest": ("Vest", vest), "smock": ("Wrapped smock", smock), "patched": ("Patched shirt", patched)}
BOTTOMS = {"trousers": ("Trousers", trousers), "breeches": ("Knee breeches", breeches), "mended": ("Mended trousers", mended), "skirt": ("Skirt", skirt), "gown": ("Long skirt", gown)}
SHOES = {"shoes": ("Shoes", shoes), "boots": ("Boots", boots), "sandals": ("Sandals", sandals), "wraps": ("Foot wraps", wraps)}
BELTS = {"belt": ("Leather belt", belt), "rope": ("Rope", rope), "sash": ("Sash", sash)}
HATS = {"cap": ("Soft cap", cap), "straw": ("Straw hat", straw), "hood": ("Hood", hood), "scarf": ("Headscarf", scarf)}
SLOTS = {"hair": ("hair", HAIR), "beard": ("hair", BEARDS), "top": ("top", TOPS), "bottom": ("bottom", BOTTOMS), "shoes": ("shoes", SHOES), "belt": ("belt", BELTS), "hat": ("hat", HATS)}

FACES = {"human": dict(jaw=.3, chin=.6), "elf": dict(wide=.93, long=1.02, slant=.16, eye=1.08, brow=.8), "half-elf": dict(wide=.96, slant=.09, eye=1.02, chin=.4),
         "dwarf": dict(wide=1.04, jaw=.7, brow=1.7, eye=.86, cheeks=.7), "halfling": dict(cheeks=1., eye=1.06), "gnome": dict(wide=1.02, cheeks=.6, eye=1.15, brow=1.2),
         "half-orc": dict(wide=1.02, jaw=1.25, brow=1.9, eye=.84, slant=.1, chin=.8, tusks=True, lip=1.4), "tiefling": dict(wide=.96, slant=.2, eye=1., brow=1.1, chin=.7),
         "orc": dict(wide=1.16, jaw=1.6, brow=2.3, eye=.8, slant=.1, chin=1., tusks=True, lip=1.6),
         "goblin": dict(wide=1.08, eye=1.35, slant=.24, brow=.9, chin=.35, jaw=.2)}
EXTRA = {"ears-round": lambda p: ears(p, 0), "ears-elf": lambda p: ears(p, 5.2, .55), "ears-half": lambda p: ears(p, 2.6, .5), "ears-gnome": lambda p: ears(p, 3.4, .25), "ears-goblin": lambda p: ears(p, 7.5, .2),
         "ears-frill": frills, "nose-small": lambda p: nose(p, "small"), "nose-fine": lambda p: nose(p, "fine"), "nose-round": lambda p: nose(p, "round"),
         "nose-long": lambda p: nose(p, "long"), "nose-broad": lambda p: nose(p, "broad"), "horns-swept": lambda p: horns(p, "swept"), "horns-curled": lambda p: horns(p, "curled"),
         "hair-under": under, "hem-tunic": lambda p: hem(p, 11.6, 6.3), "hem-smock": lambda p: hem(p, 13.6, 5.9), "horns-short": lambda p: horns(p, "short"), "tail": tail}


def pieces():
    """name: (mesh maker, detail). The body comes first: it brings the movements."""
    out = {"body": (body, "skin"), "fur": (fur, "hair"), **{"head-" + n: ((lambda p, k=k: face(p, **k)), "skin") for n, k in FACES.items()},
           "head-dragonborn": (dragon, "skin"), "feet": (feet, "skin"), **{n: (f, "hair" if n.startswith("hair") else "top" if n.startswith("hem") else "skin") for n, f in EXTRA.items()}}
    for slot, (dye, list_) in SLOTS.items():
        out.update({f"{slot}-{n}": (f, dye) for n, (_, f) in list_.items()})
    from . import classes, weapons                           # they are drawn with the shapes above
    return {**out, **classes.pieces(), **weapons.pieces()}


def make(name, detail=.42):
    f, dye = pieces()[name]
    p = Piece(dye, q=detail, seed=sum(map(ord, name)))
    f(p)
    return p.mesh(name)


def listing():
    from . import classes
    every = {**{slot: list_ for slot, (_, list_) in SLOTS.items()}, "style": classes.STYLES}
    every["hat"] = {**HATS, **classes.HATS}
    return {"slots": {slot: [[n, words] for n, (words, _) in list_.items()] for slot, list_ in every.items()}}
