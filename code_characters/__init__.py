"""Characters made from code: a short recipe in, a moving 3D model out."""
import json
import os

from .character import BASE, character

HERE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "characters")


def recipe(name):
    """Read a recipe by name (characters/<name>.json) or by path."""
    path = name if name.endswith(".json") else os.path.join(HERE, name + ".json")
    with open(path) as f:
        r = json.load(f)
    unknown = set(r) - set(BASE)
    if unknown:
        raise ValueError("unknown settings: " + ", ".join(sorted(unknown)))
    return r


def names():
    return sorted(f[:-5] for f in os.listdir(HERE) if f.endswith(".json"))


def build(name, path, detail=.35):
    from . import glb
    r = recipe(name)
    tall = r.pop("tall", 1.)                       # the bones fit the standard height, so size is set at the end
    mesh = character(r, detail)
    mesh["name"] = r.get("name", "character")
    return glb.write(mesh, path, size=glb.SIZE * tall)
