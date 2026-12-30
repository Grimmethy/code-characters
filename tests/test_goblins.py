import os, sys, unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import code_characters as cc
from code_characters import goblin as G, rig


class Goblins(unittest.TestCase):
    def test_every_part_builds_and_fits_the_bones(self):
        most = max(map(len, G.PARTS.values()))
        used = set()
        for i in range(most):
            slots = {s: list(p)[i % len(p)] for s, p in G.PARTS.items()}
            m = G.goblin(dict(kind="goblin", seed=i, **slots), .3)
            used |= set(slots.items())
            self.assertTrue(np.isfinite(m["T"]).all() and np.isfinite(m["C"]).all(), slots)
            self.assertTrue(0 <= m["C"].min() and m["C"].max() <= 1, slots)
            self.assertEqual(len(m["B"]), len(m["T"]))
            first, second, share = rig.weights(m["T"].reshape(-1, 3), np.repeat(m["B"], 3))
            for part in set(m["B"]) - {"body"}:                              # only the body hangs on the hips
                self.assertFalse((first[np.repeat(m["B"], 3) == part] == rig.NAMES.index("hips")).any(), part)
        self.assertEqual(used, {(s, n) for s, p in G.PARTS.items() for n in p})

    def test_one_part_can_be_swapped_and_the_rest_stays(self):
        a, b = (G.goblin(dict(kind="goblin", seed=3, hat=h), .3) for h in ("pot", "crown"))
        for part in ("body", "footR", "shinL", "handL", "sleeveR"):
            self.assertTrue(np.array_equal(a["T"][a["B"] == part], b["T"][b["B"] == part]), part)
        self.assertEqual({s for s in G.PARTS if a["parts"][s] != b["parts"][s]}, {"hat"})

    def test_a_seed_is_always_the_same_goblin_and_another_seed_is_not(self):
        a, b, c = (G.goblin(dict(seed=s), .25)["parts"] for s in (7, 7, 8))
        self.assertEqual(a, b)
        self.assertNotEqual(a, c)

    def test_noses_and_ears_are_much_larger_than_a_gnomes(self):
        for name in ("grubb", "nubbin", "mogwort", "pockle", "twitch"):
            r = cc.recipe(name)
            m = G.goblin(dict(r, tall=1., crooked=.01), .3)
            head, ear = (m["T"][m["B"] == p].reshape(-1, 3) for p in ("head", "ear"))
            self.assertGreater(np.ptp(ear[:, 0]), 22, name)
            near = head[(np.abs(head[:, 0]) < 3) & (head[:, 2] < 31) & (head[:, 2] > 25)]
            self.assertLess(near[:, 1].min(), -10, name)

    def test_only_a_goblin_that_asks_gets_a_bow(self):
        from code_characters.stats import stats
        self.assertFalse(any(stats(dict(kind="goblin", seed=i)).get("shot") for i in range(80)))
        s = stats(dict(kind="goblin", seed=101, holds="bow"))
        self.assertEqual((s["shot"], s["weapon"], s["sides"]), ("arrow", "crooked bow", 4))

    def test_unknown_part_is_refused(self):
        with self.assertRaisesRegex(ValueError, "unknown hat: fez"):
            G.goblin(dict(hat="fez"), .2)

    def test_stats_start_from_the_book_and_follow_the_parts(self):
        from code_characters.stats import stats
        base = dict(kind="goblin", seed=4, body="potbelly", head="round", hat="cap", eyes="goggle", outfit="vest", holds="club")
        a, b = stats(base), stats(dict(base, body="barrel", hat="pot"))
        self.assertEqual((a["str"], a["dex"], a["con"], a["int"], a["wis"], a["cha"]), (8, 12, 12, 10, 8, 8))
        self.assertEqual((a["ac"], b["ac"], b["str"]), (12, 14, 12))                     # vest 11 + dex; a pot on the head: +1
        self.assertEqual((a["hit"], b["hit"]), (1, 3))
        for i in range(60):
            s = stats(dict(kind="goblin", seed=i))
            self.assertTrue(1 <= s["hp"] <= 14 and 9 <= s["ac"] <= 17, s)

    def test_dying_ends_flat_on_the_floor_and_panic_has_both_arms_up(self):
        m = G.goblin(dict(cc.recipe("grubb"), tall=1.), .3)
        P, part = m["T"].reshape(-1, 3), np.repeat(m["B"], 3)
        tie, c = rig.weights(P, part), rig.clips(rig.GOBLIN, P, part)
        at = lambda name, u: rig.posed(P, tie, rig.bones_at(*c[name][0](u)))
        floor = P[np.isin(part, ["footR", "footL"])][:, 2].min()
        end = at("die", 1.)
        self.assertLess(abs(end[part == "head"][:, 2].mean() - end[part == "body"][:, 2].mean()), 4)
        self.assertAlmostEqual(end[np.isin(part, ["body", "pack", "head", "footR", "footL"])][:, 2].min(), floor, delta=.4)
        for u in np.linspace(0, .9, 8):
            Q = at("panic", u)
            for s in "RL":
                self.assertGreater(np.median(Q[part == "hand" + s][:, 2]), Q[part == "body"][:, 2].max(), (u, s))

    def test_hands_stay_on_the_arms_in_every_movement(self):
        one = lambda A: np.unique(A.round(3), axis=0)
        near = lambda A, B: np.linalg.norm(one(A)[:, None] - one(B)[None], axis=2).min()
        for who in ("grubb", 2, 3):
            m = G.goblin(dict(cc.recipe(who) if isinstance(who, str) else dict(kind="goblin", seed=who), tall=1.), .3)
            P, part = m["T"].reshape(-1, 3), np.repeat(m["B"], 3)
            tie, some = rig.weights(P, part), {s: np.where(part == "hand" + s)[0] for s in "RL"}
            for name, (move, _, _) in rig.clips(rig.GOBLIN, P, part).items():
                for u in (.1, .3, .46, .6, .8):
                    Q = rig.posed(P, tie, rig.bones_at(*move(u)))
                    for s in "RL":
                        self.assertLess(near(Q[some[s]], Q[part == "sleeve" + s]), .6, (who, name, u, s))

    def test_feet_stay_on_the_ground_when_a_goblin_moves(self):
        m = G.goblin(dict(cc.recipe("grubb"), tall=1.), .3)
        P, part = m["T"].reshape(-1, 3), np.repeat(m["B"], 3)
        tie = rig.weights(P, part)
        floor = P[np.isin(part, ["footR", "footL"])][:, 2].min()
        for move, soft in ((rig.idle, .15), (rig.run, .8)):
            for u in np.linspace(0, .95, 12):
                Q = rig.posed(P, tie, rig.bones_at(*move(u, rig.GOBLIN)))
                self.assertGreater(Q[np.isin(part, ["footR", "footL"])][:, 2].min(), floor - soft, (move.__name__, u))


if __name__ == "__main__":
    unittest.main()
