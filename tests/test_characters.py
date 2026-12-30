import json, os, struct, sys, tempfile, unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import code_characters as cc
from code_characters import glb, rig
from code_characters.character import character


class Movement(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        m = character(cc.recipe("hooble"), .35)
        cls.P, cls.part = m["T"].reshape(-1, 3), np.repeat(m["B"], 3)
        cls.tie = rig.weights(cls.P, cls.part)
        cls.floor = cls.P[cls.part == "footR"][:, 2].min()             # where the boots stand

    def at(self, move, u):
        return rig.posed(self.P, self.tie, rig.bones_at(*move(u)))

    def boot(self, Q, s):
        return Q[self.part == "foot" + s]

    def test_every_point_is_tied_to_the_part_it_belongs_to(self):
        for part, bone in (("handR", "handR"), ("footL", "footL"), ("lantern", "lantern")):
            self.assertTrue((self.tie[0][self.part == part] == rig.NAMES.index(bone)).all())
        self.assertEqual(set(self.part), {"body", "head", "hair", "hat", "pack", "lantern"} | {p + s for p in ("sleeve", "hand", "thigh", "shin", "foot") for s in "RL"})

    def test_running_feet_never_sink_and_both_leave_the_ground(self):
        low = np.array([[self.boot(self.at(rig.run, i / 16), s)[:, 2].min() for s in "RL"] for i in range(16)]) - self.floor
        self.assertGreater(low.min(), -.15)
        self.assertGreater(low.min(1).max(), .4)
        self.assertLess(low.min(1).min(), .15)

    def test_the_standing_foot_moves_with_the_ground(self):
        a, b = (self.boot(self.at(rig.run, u), "R")[:, 1].mean() for u in (.08, .20))
        self.assertAlmostEqual(b - a, rig.RUN_LENGTH * .12, delta=.6)

    def test_bones_keep_their_length(self):
        for move in (rig.run, rig.idle, rig.jump):
            for u in np.linspace(0, .99, 9):
                M = rig.bones_at(*move(u))
                for n, (parent, p) in rig.BONES.items():
                    if parent and n != "pack":
                        a, b = (M[rig.NAMES.index(k)] for k in (n, parent))
                        spot = lambda A: A[:, :3] @ np.array(p, float) + A[:, 3]
                        self.assertLess(np.linalg.norm(spot(a) - spot(b)), 1e-6)

    def test_idle_keeps_the_boots_still(self):
        self.assertLess(max(np.abs(self.boot(self.at(rig.idle, u), "L") - self.boot(self.P, "L")).max() for u in (.2, .5, .8)), .06)

    def test_jump_goes_up_and_comes_back(self):
        self.assertGreater(self.boot(self.at(rig.jump, .47), "R")[:, 2].min(), 8)
        for u in (0, 1):
            self.assertLess(abs(self.boot(self.at(rig.jump, u), "R")[:, 2].min() - self.floor), .1)


class Files(unittest.TestCase):
    def test_file_has_bones_movements_and_plays_like_the_code(self):
        with tempfile.TemporaryDirectory() as d:
            cc.build("baker", d + "/x.glb", .35)
            with open(d + "/x.glb", "rb") as f:
                raw = f.read()
        magic, version, total = struct.unpack("<4sII", raw[:12])
        size = struct.unpack("<I", raw[12:16])[0]
        doc, body = json.loads(raw[20:20 + size]), raw[28 + size:]
        self.assertEqual((magic, version, total), (b"glTF", 2, len(raw)))
        self.assertEqual([a["name"] for a in doc["animations"]], ["idle", "run", "jump", "attack", "attackL", "attackH", "blockR", "blockL", "blockH", "cast", "hurt", "die", "panic", "kick", "dodge"])
        self.assertEqual(len(doc["skins"][0]["joints"]), len(rig.NAMES))
        run, k = doc["animations"][1], 5

        def value(i):
            a = doc["accessors"][i]
            v, n = doc["bufferViews"][a["bufferView"]], {"VEC3": 3, "VEC4": 4}[a["type"]]
            return np.frombuffer(body, "float32", n * a["count"], v["byteOffset"]).reshape(-1, n)[k]
        turned, moved = {}, {}
        for c in run["channels"]:
            (turned if c["target"]["path"] == "rotation" else moved)[c["target"]["node"]] = value(run["samplers"][c["sampler"]]["output"])
        mesh = character(dict(cc.recipe("baker"), tall=1.), .35)
        R, M = rig.clips(rig.GNOME, mesh["T"].reshape(-1, 3), mesh["B"].repeat(3))["run"][0](k / 16)
        want = rig.bones_at(R, M)
        world = {}
        for i, (n, (parent, p)) in enumerate(rig.BONES.items()):
            x, y, z, w = turned[i]
            r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            t = moved.get(i, np.array(doc["nodes"][i]["translation"]))
            world[n] = (r, t) if not parent else (world[parent][0] @ r, world[parent][0] @ t + world[parent][1])
            spot = glb.AXES @ (want[i][:, :3] @ np.array(p, float) + want[i][:, 3]) * glb.SIZE * .93
            self.assertLess(np.abs(world[n][1] - spot).max(), 1e-4, n)

    def test_same_recipe_gives_the_same_character(self):
        a, b = (character(cc.recipe("bard"), .2)["T"] for _ in range(2))
        self.assertTrue(np.array_equal(a, b))

    def test_a_wrong_setting_is_refused(self):
        with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
            json.dump({"name": "x", "hatt": "#fff"}, f)
            f.flush()
            with self.assertRaisesRegex(ValueError, "hatt"):
                cc.recipe(f.name)


if __name__ == "__main__":
    unittest.main()
