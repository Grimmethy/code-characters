"""Weapons sit in the hand, armour covers the shirt, both hands reach, and nothing is too heavy for a phone."""
import unittest

import numpy as np

from code_characters import people, rig, weapons


class Gear(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.all = {n: people.make(n, .35) for n in weapons.pieces()}

    def test_weapons_are_held_in_the_right_hand_and_stay_off_the_ground(self):
        for n, m in self.all.items():
            if n.startswith("weapon"):
                self.assertEqual(set(m["B"]), {"handR"}, n)
                P = m["T"].reshape(-1, 3)
                self.assertLess(np.linalg.norm(P - people.HR, axis=1).min(), 1.3, n)
                self.assertGreater(P[:, 2].min(), 2, n)

    def test_the_end_that_hits_is_further_from_the_hand_than_the_butt(self):
        for n in ("club", "greatclub", "mace", "spear", "quarterstaff", "halberd", "greataxe", "longsword", "dagger", "pike"):
            z = (self.all["weapon-" + n]["T"].reshape(-1, 3) - people.HR) @ people.STAFF
            self.assertGreater(z.max(), -z.min(), n)

    def test_armour_covers_the_shirt(self):
        top = people.make("top-shirt", .35)
        shirt = top["T"].reshape(-1, 3)[np.repeat(top["B"] == "body", 3)]
        wide = lambda P, z: np.hypot(*P[np.abs(P[:, 2] - z) < .7][:, :2].T).max()
        front = lambda P: P[(np.abs(P[:, 0]) < 4.4)]
        for n, m in self.all.items():
            if n.startswith("armour"):
                P = m["T"].reshape(-1, 3)[np.repeat(m["B"] == "body", 3)]
                for z in (17, 19, 21):
                    self.assertGreater(wide(front(P), z), wide(front(shirt), z), (n, z))

    def test_light_enough(self):
        for n, m in self.all.items():
            self.assertLess(len(m["T"]), 6500, n)

    def test_two_hands_stay_on_one_handle(self):
        world = lambda R, M: {b: (Rt, p) for b, Rt, p in ((n, x[:, :3], x[:, :3] @ rig.REST[n] + x[:, 3]) for n, x in zip(rig.NAMES, rig.bones_at(R, M)))}
        for clip in ("idle2", "run2", "attack2", "attackL2", "attackH2", "blockR2", "blockL2", "blockH2"):
            move = rig.MORE[clip][0]
            for u in np.linspace(0, 1, 9):
                w = world(*move(u, way=rig.GNOME))
                (Rr, r), (_, l) = w["handR"], w["handL"]
                line = Rr @ people.STAFF
                off = np.linalg.norm(np.cross(l - r, line))
                self.assertLess(off, .8, (clip, u))


if __name__ == "__main__":
    unittest.main()
