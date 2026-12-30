"""The pieces people are made of: tied to the bones, only light and dark, and the same every time."""
import unittest

import numpy as np

from code_characters import people, rig

DYES = {"skin", "hair", "eye", "top", "bottom", "shoes", "belt", "hat", "style", "plain"}


class Pieces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.all = {n: people.make(n, .25) for n in people.pieces()}

    def test_dyes_are_known_and_what_is_dyed_is_grey_or_pale(self):
        for n, m in self.all.items():
            self.assertLessEqual(set(m["D"]), DYES, n)
            cloth = np.isin(m["D"], ["top", "bottom", "shoes", "belt", "hat"])
            self.assertTrue(np.allclose(m["C"][cloth].min(1), m["C"][cloth].max(1)), n)

    def test_each_piece_moves_with_the_right_bones(self):
        for name, bones in {"head-elf": "head", "hat-cap": "head hat", "horns-swept": "head", "shoes-boots": "footR footL shinR shinL", "bottom-gown": "hips chest thighR thighL"}.items():
            m = self.all[name]
            a, b, w = rig.weights(m["T"].reshape(-1, 3), m["B"].repeat(3))
            used = {rig.NAMES[i] for i in np.concatenate([a, b[w > 0]])}
            self.assertLessEqual(used, set(bones.split()) | {"chest"}, name)

    def test_soles_stand_on_the_ground(self):
        for n in ("feet", "shoes-shoes", "shoes-boots", "shoes-sandals"):
            self.assertLess(abs(self.all[n]["T"][:, :, 2].min()), .35, n)

    def test_the_same_piece_twice_is_the_same(self):
        for n in ("hair-tousled", "fur"):
            self.assertTrue(np.array_equal(people.make(n, .25)["T"], self.all[n]["T"]))


if __name__ == "__main__":
    unittest.main()
