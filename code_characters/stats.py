"""Numbers for the dice. The goblin starts from the open fifth-edition rules (SRD 5.1); its parts then change the scores."""
import numpy as np

SCORES = ("str", "dex", "con", "int", "wis", "cha")
GOBLIN = dict(zip(SCORES, (8, 14, 10, 10, 8, 8)))
GNOME = dict(zip(SCORES, (14, 12, 14, 13, 16, 12)))
CHANGE = {("body", "potbelly"): dict(con=2, dex=-2), ("body", "scrawny"): dict(dex=2, str=-2), ("body", "barrel"): dict(str=4),
          ("head", "flat"): dict(int=-2), ("head", "long"): dict(int=2), ("hat", "crown"): dict(cha=4), ("hat", "topper"): dict(cha=2),
          ("eyes", "startled"): dict(wis=2), ("eyes", "patched"): dict(wis=-2), ("eyes", "sly"): dict(int=2)}
ARMOUR = dict(sack=10, overalls=10, vest=11, scrap=13)           # before dexterity
METAL = ("pot", "helm", "bucket")                                # hats that help: +1
#          name, sides of the die, may use dexterity
WEAPONS = dict(club=("club", 4, False), fork=("giant fork", 6, False), spear=("spear", 6, False), torch=("torch", 4, False),
               sword=("chipped scimitar", 6, True), femur=("thigh bone", 4, False), fish=("yesterday's fish", 4, False), bow=("crooked bow", 4, True),
               tulip=("Tulip, a mace", 6, False), staff=("staff", 6, False), spoon=("wooden spoon", 4, False), lute=("lute", 4, False))


def mod(score):
    return (score - 10) // 2


def stats(recipe):
    s, k = None, recipe
    if recipe.get("kind") == "goblin":
        from . import goblin
        k = goblin.Goblin({**goblin.BASE, **recipe}, .1).k
        s = dict(GOBLIN)
        for (slot, name), change in CHANGE.items():
            if k[slot] == name:
                for score, by in change.items():
                    s[score] += by
        dice = np.random.default_rng([k["seed"], 77]).integers(1, 7, 2)                      # 2d6 hit points, like the book's
        hp = max(1, int(dice.sum()) + 2 * mod(s["con"]))
        ac = ARMOUR[k["outfit"]] + mod(s["dex"]) + (k["hat"] in METAL)
    else:
        s = dict(GNOME)
        hp, ac = 8 + mod(s["con"]), 12 + mod(s["dex"])
    name, sides, light = WEAPONS[k.get("holds") or k.get("weapon") or "tulip"]
    best = max(mod(s["str"]), mod(s["dex"])) if light else mod(s["str"])
    return dict(s, hp=hp, ac=ac, weapon=name, sides=sides, bonus=best, hit=best + 2, metal=k.get("hat") in METAL, **(dict(shot="arrow") if k.get("holds") == "bow" else {}))
