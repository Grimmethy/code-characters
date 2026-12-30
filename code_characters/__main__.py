"""python -m code_characters [names ...] [--detail 0.35] [--out viewer/models]"""
import argparse
import json
import os
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from . import build, glb, names, people, places, recipe, rig, weapons
from .stats import stats

p = argparse.ArgumentParser(description="Build characters into .glb files")
p.add_argument("names", nargs="*", help="recipes to build (default: all of them)")
p.add_argument("--goblins", type=int, default=12, metavar="N", help="how many random goblins to build for the hovel")
p.add_argument("--detail", type=float, default=.35, help="1 = close-up, 0.35 = game")
p.add_argument("--jobs", type=int, default=1, help="how many to build at the same time")
p.add_argument("--out", default="viewer/models")


def one(job):
    name, r, path, detail = job
    return name, build(r, path, detail)


def piece(job):
    name, path = job
    mesh = people.make(name)
    clips = {}
    if name == "body":                             # it brings the movements for all of them; the feet say where the floor is
        both = [mesh, people.make("feet")]
        clips = rig.clips(rig.GNOME, np.concatenate([m["T"] for m in both]).reshape(-1, 3), np.concatenate([m["B"] for m in both]).repeat(3), armed=True)
    return "people/" + name, glb.write(mesh, path, clips)


def told(name, r):
    print(f"{name}: {r['triangles']:,} triangles, {r['bytes'] / 1000:,.0f} kB", flush=True)


def main(a):
    os.makedirs(a.out, exist_ok=True)
    todo = {os.path.basename(n).replace(".json", ""): recipe(n) for n in a.names or names()}
    wild = {} if a.names else {f"goblin-{i}": dict(kind="goblin", name=f"Goblin {i}", seed=i) for i in range(1, a.goblins + 1)}
    if wild:
        wild.update({f"archer-{i}": dict(kind="goblin", name=f"Archer {i}", seed=100 + i, holds="bow") for i in range(1, 5)})
    todo.update(wild)
    jobs = [(n, r, os.path.join(a.out, n + ".glb"), a.detail * (.75 if n in wild else 1)) for n, r in todo.items()]
    # whoever carries a tulip can put it away and hold something from the shop
    jobs += [(n + ".bare", dict(r, weapon="none"), os.path.join(a.out, n + ".bare.glb"), a.detail) for n, r in todo.items() if r.get("weapon") == "tulip"]
    with ProcessPoolExecutor(a.jobs) as pool:
        for done in pool.map(one, jobs):
            told(*done)
    if not a.names:
        os.makedirs(os.path.join(a.out, "places"), exist_ok=True)
        for n in places.PLACES:
            told("places/" + n, glb.write(places.make(n), os.path.join(a.out, "places", n + ".glb"), None))
        with open(os.path.join(a.out, "index.json"), "w") as f:
            json.dump([dict(file=n, recipe=r, stats=stats(r), **(dict(wild=True) if n in wild else {})) for n, r in todo.items()], f)
        os.makedirs(os.path.join(a.out, "people"), exist_ok=True)
        with ProcessPoolExecutor(a.jobs) as pool:
            for done in pool.map(piece, [(n, os.path.join(a.out, "people", n + ".glb")) for n in people.pieces()]):
                told(*done)
        with open(os.path.join(a.out, "people", "index.json"), "w") as f:
            json.dump(people.listing(), f)
        for n in weapons.SHOTS:
            told("people/shot-" + n, glb.write(weapons.shot(n), os.path.join(a.out, "people", "shot-" + n + ".glb"), None))


if __name__ == "__main__":
    main(p.parse_args())
