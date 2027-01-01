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

    def test_orc_and_goblin_pieces_exist_and_are_sound(self):
        for n in ("head-orc", "head-goblin", "ears-goblin"):
            self.assertIn(n, people.pieces())
            T = self.all[n]["T"]
            self.assertGreater(T.size, 0, n)
            self.assertTrue(np.isfinite(T).all(), n)

    def test_orc_is_wider_than_half_orc(self):
        width = lambda n: np.ptp(self.all[n]["T"][:, :, 0])
        self.assertGreater(width("head-orc"), width("head-half-orc"))

    def test_older_pieces_are_unchanged(self):
        was = {"head-half-orc": (3216, [-5.072, -5.24, 24.062], [5.072, 4.41, 34.65]),
               "ears-gnome": (264, [-8.524, -.341, 27.365], [8.524, 1.223, 30.305]),
               "head-human": (3136, [-4.972, -5.194, 24.395], [4.972, 4.41, 34.65]),
               "ears-elf": (264, [-10.335, -.34, 27.322], [10.335, 1.225, 32.308]),
               "head-dwarf": (3256, [-5.171, -5.161, 24.255], [5.171, 4.41, 34.65]),
               "head-tiefling": (3016, [-4.773, -5.195, 24.55], [4.773, 4.41, 34.65])}
        for n, (count, lo, hi) in was.items():
            T = self.all[n]["T"]
            self.assertEqual(len(T), count, n)
            np.testing.assert_allclose(T.reshape(-1, 3).min(0), lo, atol=2e-3, err_msg=n)
            np.testing.assert_allclose(T.reshape(-1, 3).max(0), hi, atol=2e-3, err_msg=n)

    def test_the_same_piece_twice_is_the_same(self):
        for n in ("hair-tousled", "fur"):
            self.assertTrue(np.array_equal(people.make(n, .25)["T"], self.all[n]["T"]))


if __name__ == "__main__":
    unittest.main()
