"""What stands in the arena: a house, a fence, a scarecrow, a goblin hovel, wall rocks, trees and small plants.

Same measures as the characters: 40 is a metre, up is z, the front looks along -y.
"""
import math

import numpy as np

from .character import pack
from .shapes import ball, lathe, rgb, tube, turn

WOOD, DARK, STRAW, STONE = "#7a5735", "#5b3f27", "#c9a24e", "#8d8a83"


class Place:
    def __init__(self, seed=0):
        self.r, self.S = np.random.default_rng(seed), []

    def add(self, T, colour, glow=0.):
        self.S.append((T, rgb(colour), False, glow))

    def box(self, c, size, colour, rot=None):
        self.add(ball(c, tuple(v / 2 for v in size), .5, rot, .14), colour)

    def beam(self, a, b, r, colour, sides=7):
        self.add(tube([a, tuple((np.array(a) + b) / 2 + self.r.normal(0, r * .15, 3)), b], [r, r * .95, r * .9], 5, sides), colour)


def house(p):
    w, d, h = 27, 23, 52
    p.box((0, 0, 3), (2 * w + 5, 2 * d + 5, 10), STONE)
    p.box((0, 0, h / 2 + 4), (2 * w, 2 * d, h), "#e6d8b8")
    for x in (-w, w):
        for y in (-d, d):
            p.beam((x, y, 0), (x, y, h + 4), 2.6, WOOD)
    for y in (-d - .6, d + .6):
        p.beam((-w, y, h + 2), (w, y, h + 2), 2.2, WOOD)
        p.beam((-w, y, 26), (w, y, 26), 1.6, WOOD) if y > 0 else None
    for x in (-w - .4, w + .4):
        p.beam((x, -d, 27), (x, d, 27), 1.6, WOOD)
        p.beam((x, 0, h), (x * .98, 0, h + 27), 2, WOOD)
        p.add(ball((x * .93, 0, h + 6), (1.6, 19, 19), .6, None, .9), "#e6d8b8")
        p.box((x, 3, 39), (2, 12, 12), "#8fc3d6")                                            # a window with a cross
        p.box((x * 1.03, 3, 39), (1.4, 1.6, 13), WOOD)
        p.box((x * 1.03, 3, 39), (1.4, 13, 1.6), WOOD)
    pitch = math.degrees(math.atan2(31, d + 8))
    for s in (-1, 1):                                                                        # thatch, in overlapping rows
        for k in range(6):
            f = (k + .4) / 6
            p.box((0, s * (d + 8) * (1 - f), h + 1 + 31 * f), (2 * w + 13 - k * .4, 9.5, 5), ["#c9a24e", "#bd9544", "#d2ad5b"][k % 3], turn(-s * pitch, 0, 0))
    p.add(tube([(-w - 7, 0, h + 33), (0, 0, h + 34), (w + 7, 0, h + 33)], 3.4, 7, 8), "#b48c3c")
    p.box((-6, -d - .8, 26), (21, 2.4, 44), DARK)                                            # the door
    p.box((-6, -d - 1.6, 25), (17, 2.4, 41), "#9b6b3d")
    for x in (-11, -6, -1):
        p.box((x, -d - 2.9, 25), (.7, .6, 39), DARK)
    p.add(ball((0, -d - 3.6, 25), 1.4, .5), "#d8b24a")
    p.box((16, -d - .8, 38), (13, 2, 13), "#ffd98a")                                         # somebody is home
    p.box((16, -d - 1.9, 38), (1.6, 1.4, 14), WOOD)
    p.box((16, -d - 1.9, 38), (14, 1.4, 1.6), WOOD)
    p.box((-6, -d - 8, 2), (24, 11, 4), STONE)
    p.box((15, 9, h + 27), (10, 10, 34), "#a39d92")                                          # the chimney
    p.box((15, 9, h + 45), (12.5, 12.5, 4), STONE)


CHUNKS = 8


def hovel(p):
    """The whole hut. What is lying in front of it comes after `p.yard`; that stays when the hut is gone."""
    prof = [(41, -2), (39, 7), (35, 20), (27, 34), (16, 45), (7, 50), (.1, 51)]
    T = lathe(prof, (0, 0, 0), n=40, rows=26)
    v = T.reshape(-1, 3)
    a = np.arctan2(v[:, 1], v[:, 0])
    k = 1 + .05 * np.sin(3 * a + 1) + .04 * np.sin(7 * a + v[:, 2] * .2) + .025 * np.sin(13 * a - v[:, 2] * .3)
    v[:, 0] *= k
    v[:, 1] *= k
    v[:, 0] += v[:, 2] ** 2 * .0035                                                          # it leans
    p.add(v.reshape(T.shape), "#6d5539")
    for i in range(30):                                                                      # mud, moss and thatch slapped on
        a, z = p.r.uniform(0, 6.28), p.r.uniform(2, 40)
        rad = np.interp(z, [q[1] for q in prof], [q[0] for q in prof]) * .985
        if math.sin(a) < -.75 and z < 34:
            continue
        p.add(ball((rad * math.cos(a) + z * z * .0035, rad * math.sin(a), z), (p.r.uniform(4, 8), p.r.uniform(4, 8), p.r.uniform(2, 4.5)), .4), ["#5d7a3a", "#7d6344", "#4f6a34", "#8a7048"][i % 4])
    for i in range(15):                                                                      # poles that hold it up, more or less
        a = -1.57 + (i + 1.6) * 6.28 / 17
        b = a + p.r.uniform(-.25, .25)
        p.beam((42 * math.cos(a), 42 * math.sin(a), -2), (15 * math.cos(b) + 7, 15 * math.sin(b), p.r.uniform(50, 60)), p.r.uniform(1.1, 1.9), [WOOD, DARK, "#8a6a44"][i % 3])
    p.add(ball((0, -34, 15), (13.5, 8, 19), .8), "#120d0a")                                  # the way in
    for s in (-1, 1):
        p.beam((s * 14, -41, -1), (s * 12, -39, 35 + s * 2), 2.8, DARK)
    p.beam((-18, -40, 37), (19, -41, 32), 3.2, WOOD)
    p.add(tube([(-13, -42, 35), (-10, -43, 24), (-12, -43, 14)], [5, 6, 1.5], 6, 6, (1, .2)), "#8d6f4a")   # half a hide for a door
    for x, z in ((-5, 20), (4, 17)):                                                         # somebody looks out
        for e in (-1.5, 1.5):
            p.add(ball((x + e, -41.4, z), (.9, .7, .9), .4), "#ffe05a", 1.)
    p.beam((13, 9, 40), (22, 12, 68), 4, "#54504b", 9)                                       # a stovepipe, bent
    p.add(lathe([(7, 0), (4.4, 4), (.1, 6)], (22.5, 12, 69), n=12, rows=4), "#6a655e")
    p.yard = len(p.S)
    for s, x in ((-1, -25), (1, 27)):                                                        # a skull on a stick each side, sheep by the look of it
        p.beam((x, -46, -1), (x + s, -46, 33), 1.3, WOOD)
        p.add(ball((x + s, -46.5, 36), (3.6, 4.4, 3.6), .5), "#e9e0c8")
        p.add(ball((x + s, -50, 34.4), (2.2, 3.4, 2), .5), "#e9e0c8")
        for e in (-1, 1):
            p.add(ball((x + s + e * 1.6, -50, 37), (1, .9, 1.1), .4), "#1a1512")
            p.add(tube([(x + s + e * 3, -45, 38), (x + s + e * 7, -44, 40), (x + s + e * 7.6, -47, 36)], [1.3, 1, .3], 7, 6), "#b9a987")
    for i in range(9):                                                                       # supper, some time ago
        x, y = p.r.uniform(-34, 34), p.r.uniform(-62, -48)
        d = p.r.normal(0, 1, 2)
        d = d / np.hypot(*d) * 4
        p.add(tube([(x - d[0], y - d[1], 1), (x + d[0], y + d[1], 1)], .7, 3, 5), "#e4dabf")


def chunk_of(c):
    """Which of the eight pieces a point belongs to: 0 the top, 1 to 3 the middle, 4 to 7 the bottom."""
    x, y, z = c
    a = (math.degrees(math.atan2(y, x)) + 90) % 360
    return 0 if z > 37 else 1 + int(a // 120) if z > 17 else 4 + int((a + 45) % 360 // 90)


def chunk(i):
    """One piece of the hut, the way it comes off when it is broken."""
    def f(p):
        hovel(p)
        for T, colour, metal, glow in p.S[:p.yard]:
            T = np.asarray(T).reshape(-1, 3, 3)
            whole = len(T) > 1500                                                            # the wall is cut up, everything else goes with one piece
            mine = np.array([chunk_of(c) == i for c in T.mean(1)]) if whole else np.full(len(T), chunk_of(T.reshape(-1, 3).mean(0)) == i)
            if mine.any():
                p.kept = getattr(p, "kept", []) + [((np.concatenate([T[mine], T[mine][:, ::-1] * .97]) if whole else T[mine]), colour, metal, glow)]      # a wall has an inside
        p.S = p.kept
    return f


def rubble(p):
    """What is left when it is gone, and what always lay in front."""
    hovel(p)
    p.S = p.S[p.yard:]
    for i in range(26):
        a, d = p.r.uniform(0, 6.28), 28 * p.r.uniform(0, 1) ** .5
        p.add(ball((d * math.cos(a), d * math.sin(a), p.r.uniform(0, 5)), (p.r.uniform(4, 9), p.r.uniform(4, 9), p.r.uniform(2, 5)), .4, turn(0, 0, p.r.uniform(0, 90))), ["#6d5539", "#7d6344", "#5b4830", "#8a7048"][i % 4])
    for i in range(6):
        a = p.r.uniform(0, 6.28)
        c = np.array([16 * math.cos(a), 16 * math.sin(a), 5])
        d = np.array([math.cos(a + 1.3), math.sin(a + 1.3), .16]) * 13
        p.beam(tuple(c - d), tuple(c + d), 1.5, [WOOD, DARK][i % 2])


def post(p):
    p.beam((0, 0, -10), (0, 0, 33), 2.7, WOOD)
    p.add(ball((0, 0, 33), (2.9, 2.9, 1.8), .5), "#94704a")


def rail(p):                                                                                 # a metre long, along y
    for z in (13, 25):
        p.box((0, 0, z), (1.9, 40.5, 4.4), "#8a6a44")


def scarecrow(p):
    p.beam((0, 0, -4), (0, 0, 44), 1.8, WOOD)
    p.beam((-21, 0, 32), (21, 0, 33), 1.5, WOOD)
    p.add(ball((0, 0, 27), (7.5, 5.5, 10), .8), "#5f7fa0")
    for s in (-1, 1):
        p.add(tube([(s * 5, 0, 33), (s * 17, 0, 32)], [4.4, 3.6], 5, 9), "#5f7fa0")
        for i in range(6):
            p.add(tube([(s * 17, 0, 32), (s * p.r.uniform(21, 25), p.r.uniform(-3, 3), p.r.uniform(27, 35))], [.7, .3], 3, 4), STRAW)
    for i in range(10):
        p.add(tube([(p.r.uniform(-5, 5), p.r.uniform(-3, 3), 20), (p.r.uniform(-8, 8), p.r.uniform(-5, 5), 9)], [.9, .3], 3, 4), STRAW)
    p.add(ball((0, -.5, 46), (7, 6.6, 7.4), .8), "#dcc38e")
    for x in (-2.6, 2.6):
        p.add(ball((x, -6.6, 47.5), (1.1, .7, 1.1), .4), "#2a2019")
    p.add(tube([(-3, -6.6, 43), (0, -7.2, 42), (3, -6.6, 43.4)], .45, 6, 4), "#2a2019")
    p.add(lathe([(12, 50), (11.6, 51), (6.5, 52), (5.4, 58), (.1, 61)], (0, 0, 0), n=20, rows=10), "#b78f43")


def rock(p):                                                                                 # as wide as a tile, taller than anybody who starts here
    for i in range(6):
        a, d = p.r.uniform(0, 6.28), (0 if i == 0 else p.r.uniform(14, 24))
        size = (32, 30, 72) if i == 0 else (p.r.uniform(13, 21), p.r.uniform(13, 21), p.r.uniform(22, 52))
        T = ball((d * math.cos(a), d * math.sin(a), size[2] * .28), size, .26, turn(p.r.uniform(-9, 9), p.r.uniform(-9, 9), p.r.uniform(0, 90)), .55)
        v = T.reshape(-1, 3)
        n = np.sin(v[:, 0] * .21 + i) * np.sin(v[:, 1] * .19 + 2 * i) * np.sin(v[:, 2] * .13 + i)
        v[:, :2] *= (1 + .10 * n)[:, None]
        p.add(v.reshape(T.shape), ["#8f8c86", "#7f7d79", "#9a968d", "#74736f"][int(p.r.integers(4))])
    for i in range(3):
        a = p.r.uniform(0, 6.28)
        p.add(ball((22 * math.cos(a), 22 * math.sin(a), p.r.uniform(2, 12)), (12, 12, 6), .5), "#5f7f42")


def tree(p):
    h = 118
    p.add(tube([(0, 0, -6), (p.r.uniform(-3, 3), 0, h * .3), (0, 0, h * .62)], [7.4, 5.2, 3.6], 7, 9), "#6b4a2c")
    c = ["#4f8a45", "#5c9a4d", "#467d3f"]
    for i, (e, f, g, k) in enumerate(((0, 0, .78, .27), (-.15, .11, .62, .21), (.13, -.13, .60, .20), (.10, .15, .68, .19))):
        a = p.r.uniform(-.03, .03, 3)
        p.add(ball(((e + a[0]) * h, (f + a[1]) * h, (g + a[2]) * h), k * h, .7), c[(i + int(p.r.integers(3))) % 3])


def pine(p):
    p.add(tube([(0, 0, -6), (0, 0, 44)], [6, 4.4], 4, 8), "#5f4229")
    for i in range(4):
        z = 28 + i * 25
        w = 34 - i * 7
        p.add(lathe([(w, z), (w * .9, z + 3), (w * .35, z + 26), (.1, z + 36)], (p.r.uniform(-1.5, 1.5), 0, 0), n=14, rows=6), ["#3f7048", "#477a4d"][i % 2])


def tuft(p):                                                                                 # there are thousands of these: a few triangles each
    for j in range(5):
        e = p.r.normal(0, 1, 2)
        p.add(tube([(e[0] * .4, e[1] * .4, -.6), (*(e * 1.8), p.r.uniform(3, 5.4))], [.36, .03], 2, 3, cap=False), ["#6f9a45", "#86ad52", "#567d38"][j % 3])


def flower(p):
    p.add(tube([(0, 0, 0), (0, 0, 3)], .2, 3, 3), "#6f9a45")
    for j in range(5):
        b = j * 1.257
        p.add(tube([(0, 0, 3.1), (.8 * math.cos(b), .8 * math.sin(b), 3.3), (1.4 * math.cos(b), 1.4 * math.sin(b), 3.2)], [.15, .55, .2], 3, 5, (1, .4)), "#f0b0c4")
    p.add(lathe([(.45, 3.2), (.35, 3.6), (.01, 3.7)], (0, 0, 0), n=7, rows=3), "#f0c04a")


def mushroom(p):
    w = 3
    p.add(tube([(0, 0, -.4), (.1, 0, w * 1.6)], [.32 * w, .22 * w], 4, 7), "#efe4cf")
    p.add(lathe([(w, 1.5 * w), (w * .92, 1.8 * w), (w * .55, 2.15 * w), (.01, 2.32 * w)], (.1, 0, 0), n=14, rows=5), "#c8453a")


PLACES = {"house": (house, 1), **{f"hovel-{i}": (chunk(i), 4) for i in range(CHUNKS)}, "hovel-rubble": (rubble, 4), "post": (post, 1), "rail": (rail, 1), "scarecrow": (scarecrow, 3),
          "rock-1": (rock, 1), "rock-2": (rock, 2), "rock-3": (rock, 3), "tree-1": (tree, 1), "tree-2": (tree, 5), "pine": (pine, 1),
          "tuft": (tuft, 1), "flower": (flower, 1), "mushroom": (mushroom, 1)}


def make(name):
    build, seed = PLACES[name]
    p = Place(seed)
    build(p)
    return dict(pack(p.S), name=name)
