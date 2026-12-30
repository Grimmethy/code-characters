"""Characters made from code: a short recipe in, a moving 3D model out."""
import json
import os

from . import goblin as goblins
from . import rig
from .character import BASE, character

# kind: (standard values, what builds it, how it carries itself)
KINDS = {"gnome": (dict(BASE, kind="gnome"), character, rig.GNOME), "goblin": (goblins.BASE, goblins.goblin, rig.GOBLIN)}

HERE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "characters")


def recipe(name):
    """Read a recipe by name (characters/<name>.json) or by path."""
    path = name if name.endswith(".json") else os.path.join(HERE, name + ".json")
    with open(path) as f:
        r = json.load(f)
    if r.get("kind", "gnome") not in KINDS:
        raise ValueError(f"unknown kind: {r['kind']} (there is {', '.join(KINDS)})")
    unknown = set(r) - set(KINDS[r.get("kind", "gnome")][0])
    if unknown:
        raise ValueError("unknown settings: " + ", ".join(sorted(unknown)))
    return r


def names():
    return sorted(f[:-5] for f in os.listdir(HERE) if f.endswith(".json"))


def build(name, path, detail=.35):
    from . import glb
    r = recipe(name) if isinstance(name, str) else dict(name)
    base, make, way = KINDS[r.get("kind", "gnome")]
    tall = r.pop("tall", base["tall"])             # the bones fit the standard height, so size is set at the end
    mesh = make(dict(r, tall=1.), detail)
    mesh["name"] = r.get("name", "character")
    return glb.write(mesh, path, rig.clips(way, mesh["T"].reshape(-1, 3), mesh["B"].repeat(3), armed=r.get("holds") == "bow"), glb.SIZE * tall)
