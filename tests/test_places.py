"""What stands in the arena: right size, on the ground, facing the right way, and light enough for a phone."""
import unittest

import numpy as np

from code_characters import places


class Places(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.made = {n: places.make(n) for n in places.PLACES}
        cls.points = {n: np.concatenate([np.asarray(t[0]).reshape(-1, 3) for t in cls.shapes(n)]) for n in places.PLACES}

    @staticmethod
    def shapes(name):
        build, seed = places.PLACES[name]
        p = places.Place(seed)
        build(p)
        return p.S

    def test_everything_reaches_the_ground(self):
        for n, v in self.points.items():
            if n != "rail" and not n.startswith("hovel"):
                self.assertLess(v[:, 2].min(), .5, n)

    def test_the_wall_is_taller_than_anybody_and_the_fence_is_not(self):
        for n in ("rock-1", "rock-2", "rock-3"):
            self.assertGreater(self.points[n][:, 2].max(), 85, n)                             # 2.1 metres
            self.assertGreater(np.ptp(self.points[n][:, 0]), 60, n)                           # no gaps you could see through
        self.assertLess(self.points["post"][:, 2].max(), 40)

    def test_the_rail_is_a_metre_long_so_it_can_be_stretched(self):
        self.assertAlmostEqual(np.ptp(self.points["rail"][:, 1]) / 40, 1, delta=.05)

    def test_house_and_hovel_fit_their_tile(self):
        hut = np.concatenate([self.points[f"hovel-{i}"] for i in range(places.CHUNKS)])
        self.assertLess(hut[:, 2].min(), .5)
        self.assertLess(self.points["hovel-rubble"][:, 2].min(), .5)
        for n, v in (("house", self.points["house"]), ("hovel", hut)):
            body = v[(v[:, 2] > 6) & (v[:, 2] < 30) & (v[:, 1] > -44)]                       # what stands beside the door is outside on purpose
            self.assertLess(np.hypot(body[:, 0], body[:, 1]).max() / 40, 1.3, n)

    def test_light_enough_to_repeat(self):
        most = {"rock-1": 1600, "rock-2": 1600, "rock-3": 1600, "tree-1": 1500, "tree-2": 1500, "pine": 1000, "tuft": 150, "flower": 300, "mushroom": 300, "post": 300, "rail": 500}
        for n, limit in most.items():
            self.assertLessEqual(sum(len(np.asarray(t[0]).reshape(-1, 3, 3)) for t in self.shapes(n)), limit, n)

    def test_same_every_time(self):
        np.testing.assert_array_equal(np.asarray(self.shapes("rock-2")[0][0]), np.asarray(self.shapes("rock-2")[0][0]))


if __name__ == "__main__":
    unittest.main()
