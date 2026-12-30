"""A small patch of forest to run around in, made with the same shapes."""
import math

import numpy as np

from .character import pack
from .shapes import ball, lathe, rgb, tube


def forest(seed=11, reach=250):
    r, S = np.random.default_rng(seed), []

    def add(T, colour):
        S.append((T, rgb(colour), False, 0.))

    def spot(near=14):
        a, d = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform((near / reach) ** 2, 1)) * reach
        return d * math.cos(a), d * math.sin(a)

    for i in range(170):                                                                     # grass
        c = np.array([*spot(9), 0.])
        for j in range(5):
            e = r.normal(0, .8, 2)
            add(tube([c + [e[0] * .3, e[1] * .3, -.1], c + [*e, 1.3], c + [*(e * 1.8), r.uniform(1.8, 3.6)]], [.2, .16, .02], 3, 3), ["#6f9a45", "#86ad52", "#567d38"][j % 3])
    for i in range(26):                                                                      # mushrooms
        (x, y), w = spot(18), r.uniform(1.1, 3.4)
        h = w * 1.6
        add(tube([(x, y, -.2), (x + .1, y, h)], [.32 * w, .22 * w], 4, 9), "#efe4cf")
        add(lathe([(w, h - .1 * w), (w * .92, h + .2 * w), (w * .55, h + .55 * w), (.01, h + .72 * w)], (x + .1, y, 0), n=20, rows=8), ["#c8453a", "#c8453a", "#d08a3a"][i % 3])
        for j in range(6):
            b, d = j * 2.4, w * (.25 + .1 * j)
            add(ball((x + .1 + d * math.cos(b), y + d * math.sin(b), h + .72 * w - .56 * w * (d / w) ** 2), (.15 * w, .15 * w, .09 * w), .4), "#f7efe2")
    for i in range(24):                                                                      # flowers
        x, y = spot(10)
        add(tube([(x, y, 0), (x, y, 2.)], .12, 3, 3), "#6f9a45")
        for j in range(5):
            b = j * 1.257
            add(ball((x + .5 * math.cos(b), y + .5 * math.sin(b), 2.1), (.4, .4, .16), .4), ["#f3e9ef", "#f0b0c4", "#ffe08a"][i % 3])
        add(ball((x, y, 2.3), .26, .4), "#f0c04a")
    for i in range(30):                                                                      # trees
        a, d, h = i * 2 * math.pi / 30 + r.uniform(-.09, .09), r.uniform(370, 620), r.uniform(75, 130)     # a ring outside the clearing
        x, y = d * math.cos(a), d * math.sin(a)
        add(tube([(x, y, -1), (x, y, h * .6)], [h * .055, h * .035], 4, 9), "#6b4a2c")
        for e, f, g, k in ((0, 0, .72, .30), (-.14, .12, .58, .22), (.08, -.17, .56, .21)):
            add(ball((x + e * h, y + f * h, g * h), k * h, .8), ["#4f8a45", "#5c9a4d", "#467d3f"][i % 3])
    return dict(pack(S), name="forest")
