"""Everything a new character can buy: the weapons of the open rules (SRD 5.1), a shield, suits of armour, and what flies.

A weapon is one loose piece in the right hand. It is drawn along its own line: z = 0 is the hand, up is the end that hits,
`edge` is the way the blade faces and `side` is across it. The handle always reaches down far enough for the second hand.
"""
import math

import numpy as np

from .people import DARK, DEEP, HL, HR, LIGHT, MID, STAFF, FIST, around, sleeves, trunk, waist
from .shapes import ball, both, grid, lathe, norm, out, ring, tube, turn

WOOD, DARKWOOD, HIDE, STEEL, IRON, BRASS, CORD = "#8a5c34", "#5d3c22", "#6b4428", "#c3c9d0", "#7d848c", "#c9a24a", "#e6dcc2"
SIDE = norm(np.cross(STAFF, [0, -1., 0]))
EDGE = norm(np.cross(SIDE, STAFF))
EDGE = -EDGE if EDGE[1] > 0 else EDGE


class Held:
    """Draws on a piece, in the weapon's own directions: (side, edge, up)."""

    def __init__(self, p, at=HR, axes=(SIDE, EDGE, STAFF), part="handR"):
        self.p, self.at, self.M, self.part = p, np.asarray(at, float), np.array(axes, float).T, part

    def to(self, T):
        return np.asarray(T, float) @ self.M.T + self.at

    def add(self, T, colour, metal=False, hollow=False):
        T = self.to(T)
        self.p.add(T if hollow else out(T), colour, "plain", self.part, metal)

    def rod(self, a, b, r=.45, colour=WOOD, metal=False, n=4, sides=22):
        self.add(tube([(0, 0, a), (0, 0, b)], r, self.p.n(n), self.p.n(sides, 6)), colour, metal)

    def line(self, pts, r, colour, metal=False, n=30, sides=16, flat=(1, 1)):
        self.add(tube(pts, r, self.p.n(n), self.p.n(sides, 5), flat), colour, metal)

    def lump(self, c, r, colour, metal=False, box=1.):
        self.add(ball(c, r, self.p.q * 1.1, box=box), colour, metal)

    def wrap(self, a, b, r=.52, colour=HIDE):
        self.rod(a, b, r, colour)
        for z in np.linspace(a + .3, b - .3, max(2, int((b - a) / .9))):
            self.add(ring((0, 0, z), r, .09, n=self.p.n(26, 8), s=5), DARKWOOD)

    def blade(self, z, front, back, thick=.26, colour=STEEL):
        """A flat blade: for each height z how far it reaches forwards and backwards."""
        t = np.linspace(0, 1, self.p.n(44, 12))
        k = np.linspace(0, 1, len(z))
        z, f, b = (np.interp(t, k, v) for v in (z, front, back))
        rows = [[(0, F, h), (thick * min(1, (F + B) / .5), (F - B) / 2, h), (0, -B, h), (-thick * min(1, (F + B) / .5), (F - B) / 2, h), (0, F, h)] for h, F, B in zip(z, f, b)]
        self.add(grid(np.array(rows, float)), colour, True)

    def plate(self, line, thick, colour=STEEL, metal=True):
        """A flat shape cut out of metal, given as its outline (edge, up). It is thin at the rim and thick in the middle."""
        P = np.array([*line, line[0]], float)
        c = P[:-1].mean(0)
        rim = np.stack([0 * P[:, 0], P[:, 0], P[:, 1]], 1)
        mid = lambda s: np.stack([0 * P[:, 0] + s * thick, c[0] + (P[:, 0] - c[0]) * .55, c[1] + (P[:, 1] - c[1]) * .55], 1)
        top = lambda s: np.broadcast_to([s * thick, *c], rim.shape)
        self.add(grid(np.array([top(-1), mid(-1), rim, mid(1), top(1)])), colour, metal)

    def spike(self, a, b, r, colour=STEEL, metal=True):
        self.line([a, (np.asarray(a, float) + b) / 2, b], [r, r * .55, .02], colour, metal, 6, 14)


# ---- handles and heads that several weapons share
def hilt(h, guard=2.2, low=-4.4, brass=IRON, curve=0.):
    h.wrap(low + .5, .9)
    h.lump((0, 0, low), (.72, .72, .66), brass, True)
    h.line([(0, -guard, 1.2 - curve), (0, 0, 1.15), (0, guard, 1.2 + curve)], [.3, .42, .3], brass, True, 16)


def sword(h, long, wide=.95, guard=2.2, low=-4.4, brass=IRON):
    hilt(h, guard, low, brass)
    z, w = [1.2, 1.2 + long * .75, 1.2 + long * .92, 1.2 + long], [wide, wide * .8, wide * .55, .01]
    h.blade(z, w, w, .3)
    h.line([(0, 0, 1.4), (0, 0, 1.2 + long * .6)], .12, IRON, True, 6, 8, (2.6, 1))


def curved(h, long, wide, bend, guard=1.6, low=-4.4):
    hilt(h, guard, low, BRASS, .5)
    t = np.linspace(0, 1, 9)
    lean = -bend * t ** 2 * long
    w = wide * np.array([.8, .8, .85, .9, 1, 1.1, 1.1, .8, .02])
    h.blade(1.2 + long * t, lean + w, -lean + w * .55, .26)


def axe_head(h, z, reach, tall, back=0.):
    def bit(s, reach):
        a = np.linspace(-1, 1, 15)
        edge = [(s * (reach - .28 * reach * v * v), z + tall * v) for v in a]
        h.plate([(s * .3, z + tall * .3), (s * reach * .45, z + tall * .42), *edge[::-1], (s * reach * .45, z - tall * .42), (s * .3, z - tall * .3)], .42)
    h.rod(z - tall * .42, z + tall * .42, .72, IRON, True)
    bit(1, reach)
    if back:
        bit(-1, back)


def spear_head(h, z, long, wide):
    h.rod(z - 1.2, z + .3, .62, IRON, True)
    h.blade([z, z + long * .3, z + long * .7, z + long], [.3, wide, wide * .6, .01], [.3, wide, wide * .6, .01], .34)


def pole(h, low, top, r=.45, colour=WOOD, grip=True):
    h.rod(low, top, r, colour, n=8)
    h.rod(low - .1, low + 1.0, r * 1.25, IRON, True)
    if grip:
        h.wrap(-4.4, 1.0, r * 1.12)


def studs(h, z, r, rows, n, long=.8):
    for j, v in enumerate(rows):
        for i in range(n):
            a = 2 * math.pi * (i + j % 2 / 2) / n
            c = np.array([math.cos(a) * math.cos(v), math.sin(a) * math.cos(v), math.sin(v)])
            h.spike(np.array([0, 0, z]) + c * r * .9, np.array([0, 0, z]) + c * (r + long), .34)


# ---- simple weapons
def club(h):
    h.line([(0, 0, -4.4), (0, 0, 0), (0, .1, 6), (.1, .2, 10.5)], [.6, .5, .95, 1.5], WOOD, n=26, sides=24)
    h.wrap(-1.6, 1.4, .62)
    for a, z in ((.4, 7), (2.6, 8.4), (4.4, 6.2)):
        h.lump((math.cos(a) * 1.05, math.sin(a) * 1.05, z), (.45, .45, .6), DARKWOOD)


def greatclub(h):
    h.line([(0, 0, -5.4), (0, 0, 1), (.1, .2, 9), (0, .4, 17.5)], [.75, .62, 1.35, 2.3], WOOD, n=30, sides=26)
    h.wrap(-4.8, 1.6, .8)
    for z in (11.5, 14.8):
        h.add(ring((.05, .3, z), 1.72 + (z - 11.5) * .1, .3, n=h.p.n(40, 10), s=h.p.n(12, 5), flat=(.6, 1.6)), IRON, True)


def dagger(h): sword(h, 6.2, .72, 1.4, -2.6, BRASS)


def handaxe(h):
    h.rod(-4.4, 8.6, .45)
    h.wrap(-4.2, .8)
    axe_head(h, 7.2, 3.1, 2.1)


def javelin(h):
    pole(h, -9, 14, .32, grip=False)
    h.wrap(-1.6, 1.6, .42)
    spear_head(h, 14, 3.4, .62)


def light_hammer(h): hammer(h, 7.4, 1.05, 1.9)


def hammer(h, top, r, long, spike=0.):
    h.rod(-4.4, top + r, .45)
    h.wrap(-4.2, .8)
    h.add(tube([(0, -long * .8, top), (0, long, top)], r, h.p.n(5, 4), h.p.n(8, 8)), IRON, True)
    for s in (-.8, 1):
        h.add(tube([(0, long * s - .22, top), (0, long * s + .22, top)], r * 1.18, 4, h.p.n(8, 8)), STEEL, True)
    if spike:
        h.spike((0, 0, top + r * .8), (0, 0, top + r + spike), .4)


def mace(h):
    h.rod(-4.4, 9, .45, IRON, True)
    h.wrap(-4.2, 1.0)
    h.lump((0, 0, 9.4), (1.0, 1.0, 1.5), IRON, True)
    for i in range(6):
        a = math.pi * i / 3
        c, s = math.cos(a), math.sin(a)
        rows = [[(c * r - s * w, s * r + c * w, z) for r, w in ((.6, .18), (f, .1), (f, -.1), (.6, -.18), (.6, .18))] for z, f in ((7.6, .7), (8.6, 1.9), (10.2, 2.0), (11.2, .7))]
        h.add(grid(np.array(rows)), STEEL, True)
    h.lump((0, 0, 11.3), .5, STEEL, True)


def quarterstaff(h):
    h.rod(-13, 17, .52, WOOD, n=10)
    h.wrap(-4.6, 1.2, .6)
    for z in (-12.4, 16.4):
        h.rod(z - .7, z + .7, .68, IRON, True)


def sickle(h):
    h.wrap(-4.4, 1.2, .5)
    a = np.linspace(-.5, 3.3, 12)
    P = [(0, 3.0 - 3.0 * math.cos(v) - .1, 4.6 + 3.3 * math.sin(v)) for v in a]
    h.line([(0, 0, 1), *P], [.3, .55, .7, .75, .7, .5, .04], STEEL, True, 40, 12, (.32, 1.2))


def spear(h):
    pole(h, -11, 17, .42)
    spear_head(h, 17, 4.4, .95)


# ---- things that shoot or are thrown
def bow(h, tall, bend, colour):
    a = np.linspace(-1, 1, 17)
    h.line([(0, 1.0 - bend * abs(v) ** 1.7 + (.9 * (abs(v) - .82) / .18 if abs(v) > .82 else 0), tall * v) for v in a], [.16, .4, .52, .56, .52, .4, .16], colour, n=60, sides=16)
    h.add(tube([(0, 1.0, -1.5), (0, 1.0, 1.5)], .72, h.p.n(8, 4), h.p.n(18, 6)), HIDE)
    tip = 1.0 - bend + .9
    h.line([(0, tip, -tall), (0, tip, 0), (0, tip, tall)], .08, CORD, n=6, sides=5)


def shortbow(h): bow(h, 9.5, 3.4, WOOD)
def longbow(h): bow(h, 15, 4.2, DARKWOOD)


def crossbow(h, long, wide, thick):
    """Drawn along the hand's line: it points where the hand points."""
    h.add(tube([(0, -.3, -4.6 * long), (0, 0, -1), (0, .1, 8 * long)], [1.0 * thick, .75 * thick, .6 * thick], h.p.n(20), h.p.n(10, 6), (1, 1.25)), WOOD)
    h.add(tube([(0, -.5, -.6), (0, -2.0, -1.4)], .3, h.p.n(8, 4), h.p.n(12, 5)), IRON, True)
    x = np.linspace(-1, 1, 13)
    h.line([(wide * v, .5, 7.4 * long - 2.2 * thick * abs(v) ** 1.6) for v in x], [.2, .42 * thick, .5 * thick, .42 * thick, .2], IRON, True, 40, 12)
    e = 7.4 * long - 2.2 * thick
    h.line([(-wide, .5, e), (0, .75, 1.6), (wide, .5, e)], .09, CORD, n=14, sides=5)
    h.line([(0, 1.0 * thick, 1.6), (0, 1.0 * thick, 9 * long)], .17, DARKWOOD, n=6, sides=8)
    h.spike((0, 1.0 * thick, 8.6 * long), (0, 1.0 * thick, 10.2 * long), .34)


def dart(h):
    h.line([(0, 0, -3.2), (0, 0, 3.6)], .24, WOOD, n=6, sides=12)
    h.spike((0, 0, 3.4), (0, 0, 6), .42)
    feathers(h, -3.0, 1.0)


def feathers(h, z, size, colour="#d8593f"):
    for i in range(3):
        a = 2 * math.pi * i / 3 + .5
        c = np.array([math.cos(a), math.sin(a), 0])
        q = np.array([[c * .1 + [0, 0, z], c * size + [0, 0, z - .4]], [c * .1 + [0, 0, z + 1.2 * size], c * size * .8 + [0, 0, z + 1.6 * size]], [c * .1 + [0, 0, z + 2.6 * size], c * .12 + [0, 0, z + 2.6 * size]]])
        h.add(both(grid(q)), colour, hollow=True)


def sling(h):
    for s in (-1, 1):
        h.line([(0, 0, .6), (.5 * s, .7, -1.6), (.55 * s, 1.0, -5), (.3 * s, 1.1, -7.6)], .13, CORD, n=26, sides=6)
    h.add(ball((0, 1.1, -8.2), (1.1, .9, .75), h.p.q), HIDE)
    h.lump((0, 1.2, -7.7), .72, "#8d8f90")


def blowgun(h):
    h.rod(-6, 15, .42, "#b9975a", n=8)
    for z in (-5.6, -1.4, 2.6, 8, 14.6):
        h.rod(z - .22, z + .22, .52, DARKWOOD)


def net(h):
    for i in range(9):
        a = 2 * math.pi * i / 9
        h.line([(0, 0, .8), (.7 * math.cos(a), .7 * math.sin(a), -2), (2.0 * math.cos(a + .3), 2.0 * math.sin(a + .3), -8 - (i % 3))], .11, CORD, n=16, sides=5)
        h.lump((2.0 * math.cos(a + .3), 2.0 * math.sin(a + .3), -8.2 - (i % 3)), .34, IRON, True)
    for z, r in ((-2, .72), (-4, 1.1), (-6, 1.55), (-7.8, 1.95)):
        h.add(ring((0, 0, z), r, .1, n=h.p.n(40, 10), s=5), CORD)


# ---- martial weapons
def battleaxe(h):
    h.rod(-5, 11.6, .48)
    h.wrap(-4.6, .9)
    axe_head(h, 10, 4.3, 3.3)


def greataxe(h):
    h.rod(-6.5, 17, .55, DARKWOOD)
    h.wrap(-4.8, 1.2, .62)
    axe_head(h, 14.6, 4.9, 4.3, 4.9)
    h.spike((0, 0, 16.6), (0, 0, 19.4), .45)


def flail(h):
    h.rod(-4.6, 7.4, .5)
    h.wrap(-4.2, .9, .58)
    h.rod(6.8, 7.7, .66, IRON, True)
    for i in range(4):
        h.add(ring((0, .35 + .9 * i, 7.9 - .12 * i * i), .5, .15, rot=turn(90 * (i % 2), 30, 0), n=h.p.n(24, 8), s=5), IRON, True)
    h.lump((0, 4.9, 6.4), 1.35, IRON, True)
    for a in np.linspace(0, 2 * math.pi, 8, endpoint=False):
        for v in (-.6, .6):
            c = np.array([math.cos(a) * math.cos(v), math.sin(a) * math.cos(v), math.sin(v)])
            h.spike(np.array([0, 4.9, 6.4]) + c * 1.2, np.array([0, 4.9, 6.4]) + c * 2.1, .3)


def glaive(h):
    pole(h, -11, 18, .46, DARKWOOD)
    h.rod(16.6, 18.4, .66, IRON, True)
    t = np.linspace(0, 1, 7)
    h.blade(18 + 9 * t, np.array([.7, 1.5, 1.7, 1.6, 1.2, .5, -.85]), np.array([.5, .5, .4, .3, .35, .6, .87]), .3)


def halberd(h):
    pole(h, -11, 19, .46)
    axe_head(h, 18, 3.9, 2.7)
    h.spike((0, -.4, 18.4), (0, -3.4, 17.4), .5)
    spear_head(h, 20.6, 5, .6)


def lance(h):
    h.line([(0, 0, -7), (0, 0, -1.4)], [.95, .6], WOOD, n=10, sides=20)
    h.wrap(-1.2, 1.2, .55)
    h.add(lathe([(2.5, 1.3), (1.9, 2.4), (1.0, 3.6)], n=h.p.n(40, 10), rows=h.p.n(12, 4)), STEEL, True)
    h.line([(0, 0, 2), (0, 0, 24)], [1.0, .38], "#b8423a", n=12, sides=20)
    for z in (8, 14, 20):
        h.add(ring((0, 0, z), 1.0 - (z - 2) * .028, .12, n=h.p.n(24, 8), s=5), CORD)
    h.spike((0, 0, 23.6), (0, 0, 27), .5)


def longsword(h): sword(h, 16.5, .95, 2.6)
def greatsword(h): sword(h, 22, 1.25, 3.4, -5.6, BRASS)
def shortsword(h): sword(h, 10.6, .95, 1.8, -2.8, BRASS)
def maul(h): hammer(h, 14.5, 2.2, 3.0)
def warhammer(h): hammer(h, 10.5, 1.35, 2.3, 2.2)


def morningstar(h):
    h.rod(-4.6, 8.4, .48)
    h.wrap(-4.2, .9)
    h.lump((0, 0, 9.6), 1.6, IRON, True)
    studs(h, 9.6, 1.6, (-.75, 0, .75), 7, .9)
    h.spike((0, 0, 11), (0, 0, 12.6), .4)


def pike(h):
    pole(h, -12, 25, .4)
    spear_head(h, 25, 3.8, .62)


def rapier(h):
    hilt(h, 2.0, -3.0, BRASS)
    h.add(both(lathe([(.5, 1.0), (1.7, 1.2), (2.0, 2.2)], n=h.p.n(40, 10), rows=h.p.n(10, 4))), BRASS, True, hollow=True)
    h.line([(0, 1.9, 1.7), (0, 2.1, -.6), (0, .6, -2.8)], .2, BRASS, True, 18, 8)
    h.blade([1.2, 13, 17], [.42, .3, .01], [.42, .3, .01], .24)


def scimitar(h): curved(h, 13, 1.0, .022, 1.7, -3.0)


def trident(h):
    pole(h, -11, 15, .44)
    h.line([(0, -2.3, 19.6), (0, -2.2, 17), (0, 0, 15.6), (0, 2.2, 17), (0, 2.3, 19.6)], .34, IRON, True, 30, 12)
    h.rod(15, 20, .36, IRON, True)
    for y, z in ((-2.3, 19.4), (0, 19.8), (2.3, 19.4)):
        h.spike((0, y, z), (0, y, z + 2.8), .55)


def war_pick(h):
    h.rod(-4.6, 10.4, .46)
    h.wrap(-4.2, .9)
    h.rod(8.6, 10.8, .7, IRON, True)
    h.line([(0, 0, 9.7), (0, 2.4, 9.6), (0, 4.9, 8.2)], [.72, .5, .03], STEEL, True, 16, 12)
    h.add(tube([(0, -.4, 9.7), (0, -2.1, 9.7)], [.6, .85], h.p.n(8, 4), h.p.n(8, 8)), IRON, True)


def whip(h):
    h.wrap(-2.8, 1.6, .5, DARKWOOD)
    t = np.linspace(0, 1, 40)
    a = t * 4.6
    h.line([(0, 0, 1.6), *[(.5 * math.sin(3 * v), 4.2 - 4.2 * math.cos(v) * (1 - .1 * v), 6.5 + (4.6 + .5 * v) * math.sin(v)) for v in a[2:]]], [.42, .34, .26, .16, .05], HIDE, n=110, sides=8)


WEAPONS = {"club": club, "dagger": dagger, "greatclub": greatclub, "handaxe": handaxe, "javelin": javelin, "light-hammer": light_hammer, "mace": mace,
           "quarterstaff": quarterstaff, "sickle": sickle, "spear": spear, "light-crossbow": lambda h: crossbow(h, 1., 5.4, 1.), "dart": dart, "shortbow": shortbow, "sling": sling,
           "battleaxe": battleaxe, "flail": flail, "glaive": glaive, "greataxe": greataxe, "greatsword": greatsword, "halberd": halberd, "lance": lance, "longsword": longsword,
           "maul": maul, "morningstar": morningstar, "pike": pike, "rapier": rapier, "scimitar": scimitar, "shortsword": shortsword, "trident": trident, "war-pick": war_pick,
           "warhammer": warhammer, "whip": whip, "blowgun": blowgun, "hand-crossbow": lambda h: crossbow(h, .62, 3.4, .72), "heavy-crossbow": lambda h: crossbow(h, 1.22, 7.2, 1.3),
           "longbow": longbow, "net": net}


# ---- the other arm, and suits to wear over the clothes
def shield(p):
    """A round one on the left forearm, facing out."""
    face = norm(np.array([.75, -.75, .1]))
    a = norm(np.cross([0, 0, 1.], face))
    h = Held(p, HL + face * 1.5 + np.array([.3, 0, .4]), (a, np.cross(face, a), face), "handL")
    h.add(lathe([(5.3, -.35), (5.1, .1), (3.4, .75), (0, 1.0)], n=p.n(70, 16), rows=p.n(18, 6)), "#9c4436")
    h.add(lathe([(5.2, -.4), (0, -.15)], n=p.n(50, 14), rows=4), WOOD)
    h.add(ring((0, 0, -.1), 5.25, .38, n=p.n(80, 18), s=p.n(14, 6)), IRON, True)
    h.add(ball((0, 0, 1.0), (1.35, 1.35, .9), p.q), STEEL, True)
    for i in range(8):
        v = math.pi * i / 4
        h.add(ball((4.35 * math.cos(v), 4.35 * math.sin(v), .5), .3, p.q * .7), BRASS, True)


def coat(p, colour, o=.55, metal=False, low=15.6):
    n = len(p.shapes)
    trunk(p, o, low, colour)
    p.shapes[n:] = [(T, c, metal, g, b, "plain") for T, c, _, g, b, _ in p.shapes[n:]]


def short_sleeves(p, colour, metal=False, grow=.3):
    n = len(p.shapes)
    sleeves(p, "short", grow, colour)
    p.shapes[n:] = [(T, c, metal, g, b, "plain") for T, c, _, g, b, _ in p.shapes[n:]]


def flaps(p, colour, metal=False, n=11, long=4.2, wide=1.5):
    """Strips that hang from the waist and move with the legs."""
    for i in range(n):
        a = 360 * (i + .5) / n
        u, v = np.array([math.cos(math.radians(a)), .86 * math.sin(math.radians(a)), 0]), np.array([-math.sin(math.radians(a)), math.cos(math.radians(a)), 0])
        P = np.array([[u * (5.35 + .22 * f * long) + v * wide * s + [0, .1, 16.4 - long * f - (.35 * (1 - s * s) if f == 1 else 0)] for s in (-1, 0, 1)] for f in (0, .5, 1)])
        p.add(both(grid(P)), colour, "plain", "skirt", metal)


def belt_line(p, colour, z=17.2, o=.85):
    p.add(ring((0, 0, z), waist(z) + o, .3, sy=.82, n=p.n(70, 16), s=p.n(12, 5), flat=(.6, 1.7)), colour, "plain")


def dots(p, colour, rows, n, r=.2, o=.62, metal=True, shape=None):
    for j, z in enumerate(rows):
        for i in range(n):
            a = 360 * (i + j % 2 / 2) / n
            c = around(a, z, o) * [1, 1.03, 1]
            w, d, h = shape or (r, r, r)
            u = norm(np.array([c[0], c[1], 0]))
            v = np.array([-u[1], u[0], 0])
            rim = [c + v * w, c + [0, 0, h], c - v * w, c - [0, 0, h]]       # a stud or a scale: four small faces, light enough for a phone
            p.add(np.array([[rim[k], rim[(k + 1) % 4], c + u * d] for k in range(4)]), colour, "plain", metal=metal)


def padded(p):
    coat(p, "#d8c9a3")
    short_sleeves(p, "#d8c9a3")
    flaps(p, "#cdbd95", n=9, long=3.4, wide=1.8)
    for i in range(14):
        a = 360 * i / 14
        p.add(tube([around(a, z, .6) * [1, 1.03, 1] for z in (16, 18.4, 20.6, 22.6)], .13, p.n(12, 5), 5), "#a8966c", "plain")
    belt_line(p, HIDE)


def leather(p, colour="#7a4a2a"):
    coat(p, colour)
    short_sleeves(p, colour)
    flaps(p, "#69401f")
    for s in (-1, 1):
        p.add(tube([around(-90 + 38 * s, 23, .7), around(-90 + 14 * s, 20.4, .75), around(-90 - 16 * s, 17.6, .8)], .34, p.n(22), p.n(10, 5), (1, .4)), DARKWOOD, "plain")
    belt_line(p, "#3f2716")
    p.add(ball(around(-90, 17.2, 1.1), (.75, .3, .7), p.q), BRASS, "plain", metal=True)


def studded(p):
    leather(p, "#5a4334")
    dots(p, STEEL, (18.4, 19.8, 21.2, 22.6), 16)


def hide(p):
    coat(p, "#8a6a48")
    short_sleeves(p, "#8a6a48", grow=.45)
    flaps(p, "#7c5d3e", n=8, long=4.6, wide=2.1)
    for i in range(p.n(150)):                               # shaggy at the neck, the arms and the hem
        a, z = p.rnd.uniform(0, 360), p.rnd.choice([16.0, 22.9, 23.5], p=[.3, .3, .4])
        c = around(a, z, .7)
        p.add(tube([c, c * [1.1, 1.1, 1] - [0, 0, .5], c * [1.16, 1.16, 1] - [0, 0, 1.4]], [.32, .24, .03], p.n(10, 4), 4), ("#a98a62", "#6f5236", "#957550")[i % 3], "plain")
    belt_line(p, DARKWOOD)


def rings(p, colour, dark, long, o=.55):
    """Mail: rows of links on a darker coat."""
    coat(p, dark, o, True)
    short_sleeves(p, colour, True, .34)
    for z in np.linspace(16.0, 23.4, p.n(24, 9)):
        p.add(ring((0, 0, z), waist(z) + o + .1, .17, sy=.82, n=p.n(70, 16), s=5), colour, "plain", metal=True)
    if long:
        flaps(p, colour, True, 13, long, 1.45)


def chain_shirt(p): rings(p, "#b4bbc3", IRON, 0); belt_line(p, HIDE)
def chain_mail(p): rings(p, "#aab1ba", "#6d747c", 6.0); belt_line(p, HIDE); p.add(ring((0, 0, 24.4), 2.3, .62, sy=.9, n=p.n(50, 12), s=p.n(14, 6), flat=(.7, 1.3)), IRON, "plain", metal=True)


def ring_mail(p):
    leather(p, "#6b4a33")
    for j, z in enumerate((18.6, 20.4, 22.2)):
        for i in range(12):
            a = 30 * (i + j % 2 / 2)
            c = around(a, z, .66) * [1, 1.03, 1]
            u = norm(np.array([c[0], c[1], 0]))
            side = np.array([-u[1], u[0], 0])
            p.add(ring(c, .62, .15, rot=np.stack([side, np.array([0, 0, 1.]), u], 1), n=p.n(24, 8), s=5), STEEL, "plain", metal=True)


def scale_mail(p):
    coat(p, "#6b5a48")
    short_sleeves(p, "#8f97a0", True, .4)
    flaps(p, "#98a0a8", True, 12, 4.4)
    for j, z in enumerate(np.linspace(16.4, 23.4, 7)):
        dots(p, "#a9b1b9" if j % 2 else "#8f979f", (z,), 18, shape=(.72, .5, .82), o=.5)
    belt_line(p, HIDE)


ARMOUR = {"padded": padded, "leather": leather, "studded-leather": studded, "hide": hide, "chain-shirt": chain_shirt, "scale-mail": scale_mail, "ring-mail": ring_mail, "chain-mail": chain_mail}


def pieces():
    """name: (maker, dye), the way people.pieces() has them."""
    return {**{"weapon-" + n: ((lambda p, f=f: f(Held(p))), "plain") for n, f in WEAPONS.items()}, "shield": (shield, "plain"), **{"armour-" + n: (f, "plain") for n, f in ARMOUR.items()}}


# ---- what flies: a small model of its own that points along z (page: forwards)
def shot(name):
    from .people import Piece
    p = Piece("plain", "head", .4)
    h = Held(p, (0, 0, 0), ((1, 0, 0), (0, 0, 1), (0, -1, 0)), "head")
    if name == "stone":
        h.lump((0, 0, 0), 1.0, "#8d8f90")
    elif name == "net":
        for i in range(8):
            a = math.pi * i / 4
            h.line([(0, 0, 0), (3 * math.cos(a), 3 * math.sin(a), -.6), (6 * math.cos(a), 6 * math.sin(a), -1.8)], .16, CORD, n=8, sides=5)
            h.lump((6 * math.cos(a), 6 * math.sin(a), -1.8), .5, IRON, True)
        for r, z in ((2, -.3), (4, -.95), (6, -1.8)):
            h.add(ring((0, 0, z), r, .14, n=16, s=5), CORD)
    elif name == "dart":
        dart(h)
    else:
        n = {"arrow": 7.5, "bolt": 4.5}[name]
        h.line([(0, 0, -n), (0, 0, n)], .2, WOOD, n=4, sides=8)
        h.spike((0, 0, n - .2), (0, 0, n + 2), .5)
        feathers(h, -n, 1.0, "#e8e2d0")
    return p.mesh("shot-" + name)


SHOTS = ("arrow", "bolt", "dart", "stone", "net")
