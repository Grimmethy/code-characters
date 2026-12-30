"""Twelve outfits that cover the trunk, hang above the ground and stay light; and a hovel whose pieces add up to the whole."""
import unittest

import numpy as np

from code_characters import classes, people, places


class Outfits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.all = {n: people.make(n, .35) for n in classes.pieces()}

    def test_twelve_with_a_hem_each_and_in_the_list(self):
        self.assertEqual(len(classes.STYLES), 12)
        self.assertEqual(set(classes.STYLES), set(classes.HEMS))
        self.assertEqual([n for n, _ in people.listing()["slots"]["style"]], list(classes.STYLES))

    def test_they_cover_the_trunk_and_reach_the_hem(self):
        for n in classes.STYLES:
            m = self.all["style-" + n]
            P = m["T"].reshape(-1, 3)[np.repeat(m["B"] == "body", 3)]
            for z in (18, 20, 22):
                ring = P[np.abs(P[:, 2] - z) < 1.2]
                a = np.degrees(np.arctan2(ring[:, 1], ring[:, 0]))
                self.assertGreater(len(set((a // 30).astype(int))), 11, (n, z))
            self.assertLess(P[:, 2].min(), self.all["hem-" + n]["T"].reshape(-1, 3)[:, 2].max(), n)

    def test_nothing_drags_on_the_floor_or_is_too_heavy(self):
        for n, m in self.all.items():
            self.assertGreater(m["T"].reshape(-1, 3)[:, 2].min(), .4, n)
            self.assertLess(len(m["T"]), 8500, n)

    def test_hats_sit_on_the_head(self):
        for n in classes.HATS:
            P = self.all["hat-" + n]["T"].reshape(-1, 3)
            self.assertGreater(P[:, 2].min(), 26, n)
            self.assertLess(P[:, 2].min(), 33, n)


class Hovel(unittest.TestCase):
    @staticmethod
    def shapes(name):
        build, seed = places.PLACES[name]
        p = places.Place(seed)
        build(p)
        return p.S

    def test_the_pieces_are_the_whole_hut(self):
        p = places.Place(4)
        places.hovel(p)
        area = lambda T: np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum()
        whole = sum(area(np.asarray(s[0]).reshape(-1, 3, 3)) for s in p.S[:p.yard])
        parts, walls = 0, 0
        for i in range(places.CHUNKS):
            S = [np.asarray(s[0]).reshape(-1, 3, 3) for s in self.shapes(f"hovel-{i}")]
            self.assertGreater(sum(map(len, S)), 200, i)
            parts += sum(map(area, S))
            walls += area(S[0][len(S[0]) // 2:])                       # the first shape is the wall, its second half the inside
        self.assertAlmostEqual((parts - walls) / whole, 1, delta=.02)

    def test_the_top_comes_off_first_and_the_rubble_is_low(self):
        middle = lambda n: np.concatenate([np.asarray(s[0]).reshape(-1, 3) for s in self.shapes(n)])[:, 2].mean()
        self.assertGreater(middle("hovel-0"), max(middle(f"hovel-{i}") for i in range(1, 4)))
        self.assertGreater(min(middle(f"hovel-{i}") for i in range(1, 4)), max(middle(f"hovel-{i}") for i in range(4, 8)))
        P = np.concatenate([np.asarray(s[0]).reshape(-1, 3) for s in self.shapes("hovel-rubble")])
        self.assertLess(P[np.hypot(P[:, 0], P[:, 1]) < 34][:, 2].max(), 20)


if __name__ == "__main__":
    unittest.main()
