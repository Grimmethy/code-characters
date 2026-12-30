"""Write a character as one .glb file (glTF 2.0) with bones, colours and movements. Browsers, Godot and Blender open it."""
import json
import struct

import numpy as np

from . import rig

SIZE = 1 / 40                                                   # building units to metres: a gnome is a bit over a metre tall, hat included
AXES = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)      # z up, looking along minus y -> y up, looking along z
MATERIALS = (("cloth", 0., .85, None), ("metal", .55, .35, None), ("glow", 0., .6, [1, 1, 1]))


def corner_normals(T, group, crease=.45):
    """Smooth shading inside one shape, sharp where two faces meet at a sharp angle."""
    face = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    P = T.reshape(-1, 3)
    n = np.repeat(face, 3, 0)
    unit = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
    key = np.concatenate([np.repeat(group, 3)[:, None], np.round(P * 500).astype(np.int64)], 1)
    _, k = np.unique(key, axis=0, return_inverse=True)
    k = k.ravel()
    order = np.argsort(k, kind="stable")
    k, n, unit = k[order], n[order], unit[order]
    total = n.copy()
    for shift in range(1, min(len(k), 80)):                       # compare with every other face at the same point
        same = k[shift:] == k[:-shift]
        if not same.any():
            break
        ok = same & ((unit[shift:] * unit[:-shift]).sum(1) > crease)
        total[:-shift][ok] += n[shift:][ok]
        total[shift:][ok] += n[:-shift][ok]
    out = np.empty_like(total)
    out[order] = total / (np.linalg.norm(total, axis=1, keepdims=True) + 1e-12)
    return out


def quaternion(R):
    w = np.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    x, y, z = (np.sqrt(max(0, 1 + 2 * R[i, i] - np.trace(R))) / 2 for i in range(3))
    q = np.array([np.copysign(x, R[2, 1] - R[1, 2]), np.copysign(y, R[0, 2] - R[2, 0]), np.copysign(z, R[1, 0] - R[0, 1]), w])
    return q / np.linalg.norm(q)


class File:
    def __init__(self):
        self.data, self.views, self.accessors = bytearray(), [], []

    def add(self, a, kind, target=None, normalized=False, bounds=False):
        types = {"float32": 5126, "uint32": 5125, "uint16": 5123, "uint8": 5121}
        self.data += b"\0" * (-len(self.data) % 4)
        view = dict(buffer=0, byteOffset=len(self.data), byteLength=a.nbytes)
        if target:
            view["target"] = target
        self.views.append(view)
        self.data += a.tobytes()
        entry = dict(bufferView=len(self.views) - 1, componentType=types[a.dtype.name], count=len(a), type=kind)
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry.update(min=np.atleast_1d(a.min(0)).tolist(), max=np.atleast_1d(a.max(0)).tolist())
        self.accessors.append(entry)
        return len(self.accessors) - 1


def write(mesh, path, clips=rig.CLIPS, size=SIZE):
    T, group, colour = mesh["T"], mesh["V"], mesh["C"]
    out = File()
    P, N = T.reshape(-1, 3), corner_normals(T, group)
    if clips is not None:
        first, second, share = rig.weights(P, np.repeat(mesh["B"], 3))
    linear = np.where(colour <= .04045, colour / 12.92, ((colour + .055) / 1.055) ** 2.4)
    kind = np.where(mesh["E"] > 0, 2, np.where(mesh["G"], 1, 0))
    primitives, triangles, corners, used = [], 0, 0, []
    dyes = sorted(set(mesh["D"])) if "D" in mesh else [None]        # what each piece of cloth is dyed with: the material's name
    for m, dye in ((m, d) for d in dyes for m in range(3)):
        pick = np.repeat((kind == m) & (True if dye is None else mesh["D"] == dye), 3)
        if not pick.any():
            continue
        cols = [(P[pick] @ AXES.T * size).round(5), (N[pick] @ AXES.T).round(2), np.repeat(linear, 3, 0)[pick]]
        if clips is not None:
            cols += [np.stack([first, second, share], 1)[pick].round(2)]
        rows, index = np.unique(np.concatenate(cols, 1), axis=0, return_inverse=True)
        normal = rows[:, 3:6] / (np.linalg.norm(rows[:, 3:6], axis=1, keepdims=True) + 1e-9)
        rgba = np.concatenate([rows[:, 6:9], np.ones((len(rows), 1))], 1)
        att = dict(POSITION=out.add(rows[:, :3].astype("float32"), "VEC3", 34962, bounds=True),
                   NORMAL=out.add(normal.astype("float32"), "VEC3", 34962),
                   COLOR_0=out.add((rgba * 65535 + .5).astype("uint16"), "VEC4", 34962, True))
        if clips is not None:
            a, b, w = rows[:, 9], rows[:, 10], (rows[:, 11] * 255 + .5).astype(int)
            b = np.where(w > 0, b, 0)
            zero = np.zeros(len(rows))
            att["JOINTS_0"] = out.add(np.stack([a, b, zero, zero], 1).astype("uint8"), "VEC4", 34962)
            att["WEIGHTS_0"] = out.add(np.stack([255 - w, w, zero, zero], 1).astype("uint8"), "VEC4", 34962, True)
        whole = "uint16" if len(rows) < 65535 else "uint32"
        primitives.append(dict(attributes=att, indices=out.add(index.ravel().astype(whole), "SCALAR", 34963), material=m if dye is None else len(used)))
        used.append((dye, *MATERIALS[m][1:]))
        triangles += len(index.ravel()) // 3
        corners += len(rows)
    materials = [dict(name=n, pbrMetallicRoughness=dict(metallicFactor=a, roughnessFactor=b), **(dict(emissiveFactor=e) if e else {})) for n, a, b, e in (used if "D" in mesh else MATERIALS)]
    doc = dict(asset=dict(version="2.0", generator="code-characters"), scene=0, materials=materials, meshes=[dict(name=mesh.get("name", "character"), primitives=primitives)])
    if clips is not None:
        nodes = []
        for n, (parent, p) in rig.BONES.items():
            step = np.asarray(p, float) - (rig.REST[parent] if parent else 0)
            nodes.append(dict(name=n, translation=(AXES @ step * size).round(6).tolist()))
            if parent:
                nodes[rig.NAMES.index(parent)].setdefault("children", []).append(len(nodes) - 1)
        inverse = np.tile(np.eye(4, dtype="float32"), (len(nodes), 1, 1))
        for i, n in enumerate(rig.NAMES):
            inverse[i, 3, :3] = -(AXES @ rig.REST[n]) * size       # stored column by column
        doc["skins"] = [dict(joints=list(range(len(nodes))), inverseBindMatrices=out.add(inverse, "MAT4"), skeleton=0)]
        nodes.append(dict(name=mesh.get("name", "character"), mesh=0, skin=0))
        doc.update(nodes=nodes, scenes=[dict(nodes=[0, len(nodes) - 1])], animations=[])
        for name, (move, seconds, steps) in clips.items():
            time = out.add(np.linspace(0, seconds, steps + 1).astype("float32"), "SCALAR", bounds=True)
            poses = [move(i / steps if name not in ("run", "panic") else (i / steps) % 1) for i in range(steps + 1)]
            channels, samplers = [], []

            def channel(node, what, values, form):
                samplers.append(dict(input=time, output=out.add(np.array(values, "float32"), form), interpolation="LINEAR"))
                channels.append(dict(sampler=len(samplers) - 1, target=dict(node=node, path=what)))

            for i, (n, (parent, p)) in enumerate(rig.BONES.items()):
                q, last = [], None
                for R, _ in poses:
                    v = quaternion(AXES @ ((R[parent].T if parent else np.eye(3)) @ R[n]) @ AXES.T)
                    v = -v if last is not None and v @ last < 0 else v
                    q.append(v)
                    last = v
                channel(i, "rotation", q, "VEC4")
                if any(n in M for _, M in poses):
                    base = np.asarray(p, float) - (rig.REST[parent] if parent else 0)
                    channel(i, "translation", [AXES @ (base + (R[parent].T if parent else np.eye(3)) @ M.get(n, np.zeros(3))) * size for R, M in poses], "VEC3")
            doc["animations"].append(dict(name=name, channels=channels, samplers=samplers))
    else:
        doc.update(nodes=[dict(name=mesh.get("name", "scenery"), mesh=0)], scenes=[dict(nodes=[0])])
    doc.update(bufferViews=out.views, accessors=out.accessors, buffers=[dict(byteLength=len(out.data))])
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    out.data += b"\0" * (-len(out.data) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(out.data)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(out.data), b"BIN\0") + out.data)
    return dict(triangles=triangles, points=corners, bytes=28 + len(text) + len(out.data))
