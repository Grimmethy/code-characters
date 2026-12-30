"""Twelve ways to dress, one for each class of the open rules (SRD 5.1). Only looks: anybody can wear any of them and do anything.

An outfit is worn instead of a top and a belt. "style" is its own dye; "plain" colours stay as they are.
What hangs below the waist is a piece of its own ("hem-..."), so it can be left out over a skirt.
"""
import math

import numpy as np

from .people import ARMS, DARK, DEEP, LIGHT, MID, around, collar, hem, sleeves, trunk
from .shapes import along, ball, both, grid, lathe, norm, ring, smooth, tube, turn

GOLD, IRON, HIDE, OAK, BONE, CREAM = "#d9a93c", "#aeb6bd", "#7a5233", "#553823", "#e9e0c8", "#f2ead6"
#         how low the hem goes and how wide it is there
HEMS = {"barbarian": (11.4, 6.5), "bard": (13.4, 6.5), "cleric": (3.4, 7.0), "druid": (10.6, 6.5), "fighter": (12.2, 6.4), "monk": (9.4, 6.4),
        "paladin": (7.0, 6.7), "ranger": (12.0, 6.4), "rogue": (12.8, 6.2), "sorcerer": (3.6, 7.2), "warlock": (3.2, 6.9), "wizard": (2.8, 7.3)}

WAIST = 5.6                                                 # outside the trousers


def on(a, z, o, dims):
    """A point on the outfit: on the chest above the waist, on the hanging cloth below it."""
    if z >= 17.4:
        return around(a, z, o)
    (low, wide), v = dims, math.radians(a)
    f = min(1, (17.4 - z) / (17.4 - low))
    r = WAIST + (wide - WAIST) * f ** .8 + .28 * f * math.sin(9 * v) + o
    return np.array([r * math.cos(v), r * (.82 + .1 * f) * math.sin(v) + .1, z])


def strip(p, a, w, z0, z1, o, dims, shade=LIGHT, dye=None):
    """A band of cloth laid on the outfit, from height z0 down to z1, w degrees to each side of a."""
    part = "body" if min(z0, z1) >= 17.3 else "skirt"
    P = [[on(a + w * u, z, o, dims) for u in np.linspace(-1, 1, 7)] for z in np.linspace(z0, z1, p.n(26))]
    p.add(both(grid(np.array(P))), shade, dye, part=part)


def girdle(p, z=17.4, h=.62, shade=HIDE, dye="plain", buckle=GOLD):
    p.add(tube([around(a, z, .8) for a in np.linspace(0, 360, 40)], h, 40, p.n(16), (1, .4), cap=False), shade, dye)
    if buckle:
        p.add(ball(around(-90, z, 1.05), (.85, .22, .75), p.q, None, .4), buckle, "plain", metal=True)


def pouch(p, a, z=16.3, size=1.):
    c = around(a, z, 1.3)
    p.add(ball(c, (.95 * size, .7 * size, 1.05 * size), p.q, turn(0, 0, a + 90), .7), HIDE, "plain")
    p.add(ball(c + norm(c * [1, 1, 0]) * .2 + [0, 0, .5 * size], (1.0 * size, .68 * size, .5 * size), p.q, turn(0, 0, a + 90), .7), OAK, "plain")


def sling(p, side=1, shade=HIDE, dye="plain", r=.5, o=.62):
    """A strap from one shoulder to the other hip, front and back."""
    for f in (-1, 1):
        p.add(tube([around(f * 90 + side * d, z, w) for d, z, w in ((46, 23.6, .35), (22, 21.6, o), (-8, 19.6, o), (-36, 17.7, o))], r, p.n(30), 6, (1, .35)), shade, dye)


def cape(p, low=6., wide=2.4, shade=LIGHT, dye=None, a0=18, a1=162):
    P = []
    for v in np.linspace(0, 1, p.n(30)):
        a = np.radians(np.linspace(a0, a1, p.n(56)))
        r = 3.9 + wide * v + .25 * v * np.sin(7 * a)
        P.append(np.stack([r * np.cos(a), .4 + r * .82 * np.sin(a) + 1.1 * v, np.full(len(a), 23.9 - (23.9 - low) * v)], 1))
    p.add(both(grid(np.array(P))), shade, dye)
    p.add(tube([around(a, 23.8, .55) for a in np.linspace(-10, 190, 26)], .42, 26, 6), MID if dye is None else shade, dye)


def pads(p, shade, dye="plain", metal=False, size=1., rows=2):
    for s, L in ((-1, "R"), (1, "L")):
        for i in range(rows):
            p.add(ball((s * (4.3 + .85 * i), 0, 23.1 - .95 * i), (2.0 * size, 2.35 * size, 1.15 * size), p.q, turn(0, s * 34, 0)), shade, dye, part="sleeve" + L, metal=metal)


def wide_sleeves(p, end=2.5, trim=GOLD):
    sleeves(p, "rolled", .15)
    for s, L in ((-1, "R"), (1, "L")):
        full = smooth(ARMS[L], 40)[14:35]
        P = tube(full, np.linspace(1.9, end, len(full)), len(full), p.n(34), cap=False)
        p.add(both(P), part="sleeve" + L)
        p.add(ring(full[-1], end, .2, rot=along([0, 0, 0], norm(full[-1] - full[-3])), n=p.n(44), s=5), trim, "plain", part="sleeve" + L)


def star(p, c, size, colour=GOLD, glow=0.):
    """A small flat star that faces away from the body."""
    n = norm(np.array([c[0], c[1], 0.]))
    side, pts = np.cross([0, 0, 1.], n), []
    for i in range(11):
        a, r = i * math.pi / 5 + math.pi / 2, size * (1 if i % 2 == 0 else .42)
        pts.append(c + n * .1 + side * r * math.cos(a) + np.array([0, 0, r * math.sin(a)]))
    p.add(both(np.array([[c + n * .22, pts[i], pts[i + 1]] for i in range(10)])), colour, "plain", glow=glow)


def barbarian(p):
    trunk(p, .02, shade=LIGHT)
    p.shapes[-1] = (*p.shapes[-1][:5], "skin")                                               # bare chested
    for s in (-1, 1):
        p.add(ball((s * 1.75, -2.75, 21.4), (1.75, .75, 1.35), p.q), "#fff4ee", "skin")
    for i in range(34):                                                                      # a fur over the shoulders
        a = i * 360 / 17 + 10 * (i // 17)
        z = 24.1 - 1.2 * (i // 17)
        c = around(a, z, .9 + .5 * (i // 17)) * [1.16, 1.1, 1]
        d = norm(c * [1, 1, 0])
        p.add(tube([c - d * .5 + [0, 0, .5], c + d * .5, c + d * .8 - [0, 0, 1.5]], [.9, .95, .05], 6, 6), ["#8b7355", "#6f5a41", "#9c8465"][i % 3], "plain")
    sling(p)
    p.add(ball(around(-94, 20.5, 1.0), (.8, .3, .8), p.q), IRON, "plain", metal=True)
    girdle(p, 17.3, .85)
    for i in range(3):                                                                       # teeth on the belt
        c = around(-60 + 14 * i, 16.6, 1.05)
        p.add(tube([c, c + [0, -.1, -1.3]], [.26, .04], 4, 5), BONE, "plain")


def bard(p):
    trunk(p, .1); collar(p, CREAM); sleeves(p)
    for s, L in ((-1, "R"), (1, "L")):                                                       # puffed, slashed shoulders
        for i in range(7):
            a = i * 2 * math.pi / 7
            p.add(ball((s * (4.9 + .3 * math.cos(a)), .1 + 1.25 * math.sin(a), 21.9 + 1.25 * math.cos(a)), (1.75, .8, .8), p.q * .8, turn(0, s * 42, 0)), CREAM if i % 2 else LIGHT, "plain" if i % 2 else None, part="sleeve" + L)
    for i in range(5):
        p.add(ball(around(-90, 18.6 + 1.05 * i, .5), .27, p.q * .6), GOLD, "plain", metal=True)
    for s in (-1, 1):
        p.add(tube([around(-90 + 26 * s, z, .3) for z in np.linspace(17.6, 23.4, 7)], .13, p.n(20), 5), GOLD, "plain")
    girdle(p, h=.5)
    p.add(ball((0, -2.4, 24.3), (1.5, .8, 1.0), p.q), CREAM, "plain")                        # ruffles
    p.add(ball((0, -3.0, 23.2), (1.1, .6, .9), p.q), CREAM, "plain")
    cape(p, 11.5, 1.9, MID, a0=30, a1=150)


def cleric(p):
    trunk(p, .1); wide_sleeves(p, 2.1); collar(p, MID)
    strip(p, -90, 25, 23.6, 17.4, .3, HEMS["cleric"], CREAM, "plain")
    strip(p, 90, 25, 23.6, 17.4, .3, HEMS["cleric"], CREAM, "plain")
    c = around(-90, 20.9, .55)                                                               # the sun
    p.add(ball(c, (.95, .22, .95), p.q), GOLD, "plain", metal=True)
    for i in range(8):
        a = i * math.pi / 4
        d = np.array([math.cos(a), 0, math.sin(a)])
        p.add(tube([c + d * 1.05, c + d * (1.95 if i % 2 == 0 else 1.6)], [.24, .04], 3, 5), GOLD, "plain")
    girdle(p, h=.4, shade=GOLD, buckle=None)
    p.add(ring((0, -.1, 23.9), 3.0, .28, sy=.86, rot=turn(10), n=p.n(50), s=6), GOLD, "plain")


def druid(p):
    trunk(p, .05); sleeves(p, "short", .1, MID)
    for row in range(5):                                                                     # leaves, one over the other
        z, n = 23.9 - 1.45 * row, 15 + row
        for i in range(n):
            a = (i + .5 * (row % 2)) * 360 / n
            c, d = around(a, z, .35), norm(around(a, z) * [1, 1, 0])
            side = np.cross([0, 0, 1.], d)
            tip = c + d * .35 - [0, 0, 2.3]
            mid = c + d * .45 - [0, 0, 1.0]
            p.add(both(np.array([[c, mid - side * .85, mid + d * .12], [c, mid + d * .12, mid + side * .85], [mid - side * .85, tip, mid + d * .12], [mid + d * .12, tip, mid + side * .85]])), p.shade(.62, 1.))
    girdle(p, h=.4, shade="#a98e5c", buckle=None)
    pouch(p, -40); pouch(p, -132, size=.8)
    for i in range(5):                                                                       # acorns on a string
        c = around(-126 + 18 * i, 23.0 - .7 * math.sin(math.pi * i / 4), .8)
        p.add(ball(c, (.34, .3, .46), p.q * .6), "#a5713a", "plain")


def fighter(p):
    trunk(p, .28); sleeves(p, "long", .12); collar(p, MID)
    for a in range(0, 360, 20):                                                              # quilted
        p.add(tube([around(a, z, .38) for z in np.linspace(17.2, 23.2, 6)], .15, p.n(16), 4, cap=False), MID)
    pads(p, HIDE, size=.95)
    for s, L in ((-1, "R"), (1, "L")):
        p.add(ball((s * 5.0, -1.2, 22.7), .3, p.q * .6), IRON, "plain", metal=True, part="sleeve" + L)
    girdle(p, 17.4, .85, buckle=IRON)
    sling(p, -1, r=.42, o=.8)
    pouch(p, -35)


def monk(p):
    trunk(p, .1); sleeves(p, "rolled", .2)
    for s, o, c in ((1, .34, MID), (-1, .5, LIGHT)):                                         # folded over, left on top
        p.add(tube([around(-90 + 58 * s, 23.6, .3), around(-90 + 26 * s, 21.6, o), around(-90 - 6 * s, 19.6, o), around(-90 - 34 * s, 17.8, o)], [.5, .62, .62, .5], p.n(36), p.n(14), (1, .3)), c)
    p.add(tube([around(a, 17.5, .62) for a in np.linspace(0, 360, 44)], 1.0, 44, p.n(16), (1, .34), cap=False), "#3b3a40", "plain")
    k = around(-62, 17.4, 1.1)
    p.add(ball(k, (.8, .6, .8), p.q), "#3b3a40", "plain")
    for s in (-1, 1):
        p.add(tube([k, k + [.5 * s, -.4, -2.4], k + [.9 * s, -.2, -5.0 + .6 * s]], [.5, .7, .8], p.n(18), p.n(14), (1, .25)), "#3b3a40", "plain")
    for i in range(15):                                                                      # beads
        a = math.pi * i / 14
        c = around(-90 + 62 * math.cos(a), 23.7 - 2.9 * math.sin(a), .75)
        p.add(ball(c, .4, p.q * .55), "#8a4b2a" if i != 7 else GOLD, "plain")


def paladin(p):
    trunk(p, .2); sleeves(p, "long", .05, "#b9bfc5")
    collar(p, "#b9bfc5")
    pads(p, IRON, metal=True, size=1.12, rows=3)
    for s, L in ((-1, "R"), (1, "L")):
        p.add(ring((s * 4.5, 0, 23.2), 1.95, .2, rot=turn(0, s * 34, 0), n=p.n(40), s=5), GOLD, "plain", metal=True, part="sleeve" + L)
    strip(p, -90, 7, 23.2, 17.5, .62, HEMS["paladin"], CREAM, "plain")                       # a cross on the chest
    strip(p, -90, 26, 21.9, 20.5, .66, HEMS["paladin"], CREAM, "plain")
    p.add(ball(around(-90, 21.2, .95), (.75, .3, .75), p.q), GOLD, "plain", metal=True)
    girdle(p, 17.4, .7, OAK)
    cape(p, 5.5, 2.6, MID)


def ranger(p):
    trunk(p, .05, shade="#d8cba6"); p.shapes[-1] = (*p.shapes[-1][:5], "plain"); sleeves(p, "long"); collar(p, DARK)
    for a0, a1 in ((-76, 90), (90, 256)):                                                    # a leather jerkin
        z = np.linspace(16.4, 23.4, p.n(26))
        p.add(lathe([(np.interp(v, [14.6, 16.3, 18.4, 20.6, 22.6, 24.2], [4.6, 5.0, 4.5, 4.0, 3.7, 2.6]) + .34, v) for v in z], sy=.84, n=p.n(44), rows=0, a0=a0, a1=a1), HIDE, "plain")
    for i in range(4):
        p.add(tube([around(-104, 18.2 + 1.3 * i, .5), around(-76, 18.9 + 1.3 * i, .5)], .1, 3, 4), BONE, "plain")
    girdle(p); sling(p, 1, OAK, r=.42); pouch(p, -140)
    cape(p, 9.5, 1.9)
    q, d = np.array([-1.6, 6.6, 17.2]), norm(np.array([-.34, .02, 1.]))                       # the quiver, outside the cloak
    p.add(tube([q, q + d * 7.6], [1.15, 1.35], 6, p.n(26)), HIDE, "plain")
    p.add(ring(q + d * 7.6, 1.35, .24, rot=along([0, 0, 0], d), n=p.n(30), s=5), GOLD, "plain")
    for i in range(5):
        c = q + d * 7.4 + [.55 * math.cos(i * 1.26), .55 * math.sin(i * 1.26), 0]
        p.add(tube([c, c + d * (2.2 + .3 * (i % 2))], .12, 3, 4), "#b99b6b", "plain")
        p.add(ball(c + d * (2.3 + .3 * (i % 2)), (.12, .42, .8), p.q * .5, along([0, 0, 0], d)), ["#c94b3a", CREAM][i % 2], "plain")


def rogue(p):
    trunk(p, .08); sleeves(p, "long", -.05); collar(p, DARK)
    for i in range(5):
        p.add(tube([around(-99, 18.3 + 1.1 * i, .3), around(-81, 18.6 + 1.1 * i, .3)], .11, 3, 4), IRON, "plain", metal=True)
    sling(p, 1, OAK, r=.55, o=.55)
    for i, (a, z) in enumerate(((-128, 18.5), (-112, 19.5), (-94, 20.6), (-78, 21.7))):      # throwing knives in the strap
        c = around(a, z, 1.05)
        p.add(tube([c + [0, 0, 1.0], c + [0, 0, .1]], .2, 3, 5), "#2a2526", "plain")
        p.add(tube([c + [0, 0, .1], c - [0, 0, 1.1]], [.32, .03], 4, 5, (1, .4)), IRON, "plain", metal=True)
    girdle(p, h=.55, buckle=IRON); pouch(p, -32, size=.9); pouch(p, -150, size=.8)
    for s, L in ((-1, "R"), (1, "L")):
        p.add(ball((s * 4.7, .1, 22.7), (1.7, 2.1, .9), p.q, turn(0, s * 38, 0)), OAK, "plain", part="sleeve" + L)


def sorcerer(p):
    trunk(p, .1); wide_sleeves(p, 2.6)
    strip(p, -90, 17, 23.4, 17.4, .4, HEMS["sorcerer"], "#2b2030", "plain")
    for s in (-1, 1):                                                                        # flames up the front
        p.add(tube([around(-90 + 19 * s, z, .36) for z in np.linspace(17.4, 23.4, 7)], .2, p.n(24), 5), GOLD, "plain")
        for i in range(4):
            c = around(-90 + 24 * s, 18.0 + 1.35 * i, .34)
            p.add(tube([c, c + [1.0 * s, -.02, .5], c + [1.25 * s, .1, 1.35]], [.34, .3, .03], 6, 5, (1, .5)), ["#f08a2a", GOLD][i % 2], "plain")
    P = []                                                                                   # the collar stands up
    for v in np.linspace(0, 1, 6):
        a = np.radians(np.linspace(-32, 212, p.n(60)))
        r = 2.4 + 2.3 * v ** .8
        P.append(np.stack([r * np.cos(a), .3 + r * .95 * np.sin(a), 24.0 + 2.3 * v * (.75 + .25 * np.sin(a)) + .22 * v * np.cos(10 * a)], 1))
    p.add(both(grid(np.array(P))), MID)
    p.add(ball(around(-90, 22.9, .75), (.62, .4, .8), p.q), "#ff7a2a", "plain", glow=1.)
    girdle(p, h=.5, shade=GOLD, buckle=None)


def warlock(p):
    trunk(p, .12); sleeves(p, "long", .25, MID); collar(p, DEEP)
    strip(p, -90, 14, 23.2, 17.4, .3, HEMS["warlock"], "#1d1822", "plain")
    c = around(-90, 20.8, .75)                                                               # an eye that looks back
    p.add(ball(c, (1.15, .4, .75), p.q), "#e9f0d8", "plain")
    p.add(ball(c - [0, .3, 0], (.5, .22, .62), p.q * .8), "#7dff6a", "plain", glow=1.)
    p.add(ball(c - [0, .48, 0], (.14, .1, .5), p.q * .6), "#10200c", "plain")
    p.add(tube([around(-122, 24.0, .4), around(-110, 22.2, .6), c, around(-70, 22.2, .6), around(-58, 24.0, .4)], .13, p.n(40), 5), IRON, "plain", metal=True)
    girdle(p, h=.6, shade="#2a2230", buckle=IRON)
    b = around(-24, 15.4, 1.7)                                                               # the book, on a chain
    p.add(ball(b, (.6, 1.4, 1.7), p.q, turn(0, 0, -24), .25), "#5a2340", "plain")
    p.add(ball(b, (.45, 1.46, 1.5), p.q, turn(0, 0, -24), .25), CREAM, "plain")
    p.add(tube([around(-24, 17.4, 1.), b + [0, 0, 1.6]], .12, 3, 4), IRON, "plain")
    for s, L in ((-1, "R"), (1, "L")):
        for i in range(3):                                                                   # thorns on the shoulders
            c = np.array([s * (3.6 + .8 * i), 0, 23.9 - .55 * i])
            p.add(tube([c, c + [s * .5, .1, 1.5]], [.5, .03], 4, 6), DEEP, part="sleeve" + L)


def wizard(p):
    trunk(p, .1); wide_sleeves(p, 3.0); collar(p, GOLD)
    p.add(lathe([(2.1, 24.7), (3.4, 24.2), (4.5, 23.2), (5.2, 21.9)], (0, 0, 0), sy=.9, n=p.n(70), rows=p.n(18)), MID)      # a short cape all round
    p.add(ring((0, 0, 21.9), 5.2, .2, sy=.9, n=p.n(60), s=5), GOLD, "plain")
    for a, z, s in ((-118, 22.6, .5), (-62, 22.6, .5), (-90, 19.6, .75), (-128, 19.2, .45), (-52, 19.4, .5), (60, 20, .6), (120, 19.2, .6), (90, 18.4, .5)):
        star(p, around(a, z, .75 if z > 22 else .25) * [1.12, 1.1, 1] if z > 22 else around(a, z, .25), s)
    girdle(p, h=.5)
    c = around(-146, 16.2, 1.5)                                                              # a scroll and a bottle
    p.add(tube([c - [1.4, 0, 0], c + [1.4, 0, 0]], .6, 4, p.n(22)), CREAM, "plain")
    p.add(tube([c - [.22, 0, 0], c + [.22, 0, 0]], .68, 3, p.n(22)), "#b03a2e", "plain")
    c = around(-34, 16.0, 1.3)
    p.add(ball(c, (.75, .75, .85), p.q), "#5fd0e8", "plain", glow=.6)
    p.add(tube([c + [0, 0, .7], c + [0, 0, 1.5]], .28, 3, 7), OAK, "plain")


# ---- what hangs below the waist
def hang(name):
    def f(p):
        d = HEMS[name]
        hem(p, *d, start=WAIST)
        if name == "barbarian":                                                              # a ragged fur
            for i in range(26):
                a = i * 360 / 26
                c = on(a, d[0] + 1.6, .25, d)
                n = norm(c * [1, 1, 0])
                p.add(tube([c + [0, 0, .8], c + n * .35, c + n * .4 - [0, 0, 2.2]], [.85, .8, .04], 5, 5), ["#8b7355", "#6f5a41", "#9c8465"][i % 3], "plain", part="skirt")
        elif name == "druid":
            for i in range(22):
                a = i * 360 / 22
                c, n = on(a, 12.6, .1, d), norm(on(a, 12.6, 0, d) * [1, 1, 0])
                s = np.cross([0, 0, 1.], n)
                m, t = c - [0, 0, 1.3] + n * .3, c - [0, 0, 3.4] + n * .3
                p.add(both(np.array([[c, m - s * .9, m + n * .1], [c, m + n * .1, m + s * .9], [m - s * .9, t, m + n * .1], [m + n * .1, t, m + s * .9]])), p.shade(.6, 1.), part="skirt")
        elif name == "cleric":
            for a in (-90, 90):
                strip(p, a, 25, 17.4, 4.6, .22, d, CREAM, "plain")
                strip(p, a, 25, 5.6, 4.9, .3, d, GOLD, "plain")
        elif name == "paladin":
            strip(p, -90, 7, 17.4, d[0] + .3, .22, d, CREAM, "plain")
        elif name == "sorcerer":
            strip(p, -90, 17, 17.4, d[0] + .2, .16, d, "#2b2030", "plain")
            for i in range(20):
                c = on(i * 18, 3.9, .15, d)
                n = norm(c * [1, 1, 0])
                p.add(tube([c, c + n * .2 + [.3, 0, 1.4], c + n * .1 + [-.1, 0, 3.0 + .7 * (i % 2)]], [.75, .6, .03], 6, 5, (1, .3)), ["#f08a2a", GOLD, "#d9482a"][i % 3], "plain", part="skirt")
        elif name == "warlock":
            strip(p, -90, 14, 17.4, d[0] + .2, .2, d, "#1d1822", "plain")
            for i in range(18):                                                              # torn at the edge
                c = on(i * 20 + 6, 3.4, .1, d)
                p.add(tube([c + [0, 0, .8], c, c - [0, 0, 1.6 + .5 * (i % 3)]], [.8, .6, .03], 4, 5, (1, .3)), DARK, part="skirt")
        elif name == "wizard":
            p.add(tube([on(a, d[0] + .5, .15, d) for a in np.linspace(0, 360, 60)], .3, 60, 5, cap=False), GOLD, "plain", part="skirt")
            for i in range(14):
                star(p, on(i * 360 / 7 + 25 * (i // 7) - 90, 13.4 - 5 * (i // 7) + .8 * (i % 2), .16, d), .75 if i % 2 else .55)
                p.shapes[-1] = (*p.shapes[-1][:4], "skirt", "plain")
        elif name == "bard":
            for s in (-1, 1):
                strip(p, -90 + 40 * s, 5, 17.3, d[0] + .2, .14, d, CREAM, "plain")
    return f


# ---- hats
def pointed(p):
    p.part = "hat"
    p.add(lathe([(5.5, 32.6), (5.35, 33.6), (4.4, 36.0)], (0, .3, 0), n=p.n(70), rows=p.n(14)))
    P = [(0, .3, 35.4), (.2, .8, 38.6), (.9, 1.9, 41.6), (2.4, 2.9, 43.6), (4.0, 2.8, 43.9)]
    p.add(tube(P, [4.7, 3.3, 2.1, 1.1, .1], p.n(50), p.n(50)))
    p.add(ball((0, .3, 32.7), (9.4, 9.0, .5), p.q * 1.6), MID)
    p.add(ring((0, .3, 33.5), 5.45, .5, n=p.n(70), s=6, flat=(.4, 1.3)), "#4a3324", "plain")
    p.add(ball((0, -5.4, 33.6), (.9, .25, .8), p.q, None, .4), GOLD, "plain", metal=True)
    for c, s in (((-2.3, -2.4, 36.6), .8), ((2.0, -2.0, 37.6), .6), ((-.1, -1.5, 39.6), .5)):
        star(p, np.array(c) * [1.12, 1.25, 1], s)
        p.shapes[-1] = (*p.shapes[-1][:4], "hat", "plain")


def feathered(p):
    p.part = "hat"
    p.add(ball((.4, .5, 34.2), (6.2, 6.0, 2.5), p.q * 1.4, turn(-6, 10, 0)))
    p.add(ball((0, -1.6, 32.9), (6.5, 6.9, .45), p.q * 1.4, turn(4, 6, 0)), DARK)
    p.add(ring((0, .3, 33.3), 5.7, .35, sy=.97, rot=turn(-3, 6, 0), n=p.n(60), s=6), GOLD, "plain")
    f = np.array([(4.6, -.6, 34.4), (6.4, 1.6, 38.2), (6.6, 5.4, 40.6), (5.6, 9.2, 40.2)])
    p.add(tube(f, [.3, 1.3, 1.5, .1], p.n(50), p.n(16), (.16, 1)), "#c8382c", "plain")
    p.add(tube(f, .14, p.n(40), 4), CREAM, "plain")


def leaves(p):
    p.part = "head"
    for i in range(26):
        a = i * 2 * math.pi / 26
        c = np.array([5.5 * math.cos(a), 5.3 * math.sin(a), 32.4 + .3 * (i % 2)])
        n = norm(c * [1, 1, 0])
        p.add(ball(c + n * .15, (.55, 1.25, .28), p.q * .6, along([0, 0, 0], n * .7 + [0, 0, .8]) @ turn(0, 0, 40 * (i % 3 - 1))), ["#5f8a3c", "#7aa34c", "#4a7034"][i % 3], "plain")
    for s in (-1, 1):                                                                        # small antlers
        p.add(tube([(3.4 * s, -.6, 33.6), (5.0 * s, 0, 36.4), (5.4 * s, .4, 39.6)], [.55, .42, .08], p.n(26), 7), "#b79a6b", "plain")
        p.add(tube([(4.8 * s, 0, 36.0), (6.8 * s, -.6, 37.8)], [.36, .05], 5, 6), "#b79a6b", "plain")
        p.add(tube([(5.2 * s, .2, 38.0), (4.0 * s, -.6, 39.8)], [.3, .05], 5, 6), "#b79a6b", "plain")


def circlet(p):
    p.part = "head"
    p.add(ring((0, -.1, 32.2), 5.45, .3, sy=.97, rot=turn(7), n=p.n(80), s=6, flat=(.6, 1.2)), GOLD, "plain", metal=True)
    p.add(ball((0, -5.45, 31.8), (.7, .35, .95), p.q), LIGHT, glow=.5)
    for s in (-1, 1):
        p.add(tube([(1.2 * s, -5.3, 32.1), (2.2 * s, -5.0, 33.4)], [.26, .04], 4, 5), GOLD, "plain", metal=True)


def headband(p):
    p.part = "head"
    p.add(ring((0, -.1, 32.0), 5.4, .5, sy=.97, rot=turn(5), n=p.n(70), s=6, flat=(.45, 1.25)))
    p.add(ball((0, 5.3, 32.4), (.8, .6, .7), p.q))
    for s in (-1, 1):
        p.add(tube([(0, 5.5, 32.3), (1.0 * s, 7.0, 30.6), (1.7 * s, 7.4, 27.8 + s)], [.4, .75, .6], p.n(24), p.n(12), (1, .22)), MID)


def fur(p):
    p.part = "hat"
    p.add(ball((0, .9, 32.9), (6.2, 6.2, 4.0), p.q * 1.6), "#7d6850", "plain")
    p.add(ball((0, -4.6, 34.6), (2.3, 3.0, 1.5), p.q), "#8d775c", "plain")                    # the wolf's muzzle rests on the brow
    p.add(ball((0, -7.3, 34.7), (.75, .5, .55), p.q * .8), "#1d1816", "plain")
    for s in (-1, 1):
        p.add(tube([(3.0 * s, -.2, 35.6), (3.9 * s, .2, 37.8), (4.1 * s, .3, 39.4)], [1.4, 1.0, .05], 8, p.n(20), (1, .5)), "#6b5842", "plain")
        p.add(ball((1.5 * s, -4.9, 35.7), (.42, .3, .3), p.q * .6), GOLD, "plain", glow=.4)
        p.add(tube([(.9 * s, -6.6, 33.8), (.9 * s, -6.8, 32.5)], [.28, .03], 3, 5), BONE, "plain")
    for i in range(26):
        a = math.radians(-30 + 240 * i / 25)
        c = np.array([6.0 * math.cos(a), .9 + 6.0 * math.sin(a), 32.0 - 1.4 * (i % 2)])
        n = norm(c * [1, 1, 0])
        p.add(tube([c + [0, 0, .8], c + n * .5, c + n * .7 - [0, 0, 2.4]], [1.1, 1.0, .04], 6, 6), ["#8b7355", "#6f5a41", "#9c8465"][i % 3], "plain")


STYLES = {n: (n.capitalize(), f) for n, f in (("barbarian", barbarian), ("bard", bard), ("cleric", cleric), ("druid", druid), ("fighter", fighter), ("monk", monk), ("paladin", paladin), ("ranger", ranger), ("rogue", rogue), ("sorcerer", sorcerer), ("warlock", warlock), ("wizard", wizard))}
HATS = {"pointed": ("Pointed hat", pointed), "feathered": ("Feathered cap", feathered), "leaves": ("Leaf crown", leaves), "circlet": ("Circlet", circlet), "headband": ("Headband", headband), "fur": ("Wolf hood", fur)}


def pieces():
    return {**{"style-" + n: (f, "style") for n, (_, f) in STYLES.items()}, **{"hem-" + n: (hang(n), "style") for n in STYLES}, **{"hat-" + n: (f, "hat") for n, (_, f) in HATS.items()}}
