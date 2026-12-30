"""python -m code_characters [names ...] [--detail 0.35] [--out viewer/models]"""
import argparse
import json
import os
import shutil

from . import build, glb, names, recipe
from .scenery import forest

p = argparse.ArgumentParser(description="Build characters into .glb files")
p.add_argument("names", nargs="*", help="recipes to build (default: all of them)")
p.add_argument("--detail", type=float, default=.35, help="1 = close-up, 0.35 = game")
p.add_argument("--out", default="viewer/models")
a = p.parse_args()
os.makedirs(a.out, exist_ok=True)
for n in a.names or names():
    r = build(n, os.path.join(a.out, os.path.basename(n).replace(".json", "") + ".glb"), a.detail)
    print(f"{n}: {r['triangles']:,} triangles, {r['bytes'] / 1000:,.0f} kB")
if not a.names:
    r = glb.write(forest(), os.path.join(a.out, "forest.glb"), None)
    print(f"forest: {r['triangles']:,} triangles, {r['bytes'] / 1000:,.0f} kB")
    with open(os.path.join(a.out, "index.json"), "w") as f:
        json.dump([dict(file=n, recipe=recipe(n)) for n in names()], f)
    code = os.path.join(os.path.dirname(os.path.abspath(a.out)), "code")                     # the viewer shows the code beside the model
    os.makedirs(code, exist_ok=True)
    for f in ("shapes.py", "character.py", "rig.py"):
        shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), f), code)
