"""Export the wing styles in art/wings/wings.blend to public/library/wings/.

Run from the repository root after build_wings.py:
  blender -b --factory-startup --python art/wings/export_wings.py

For each style this writes:
  <style>.bin        mesh in the wardrobe piece layout: float32 positions, normals and uvs, uint16
                     joints, float32 weights, uint16 indices. Joints index index.json "bones".
  <style>.png        channel paint: red, green and blue weight the primary, secondary and accent
                     colors (already shaded), alpha is coverage.
  <style>-modes.bin  flight modes: float32 quaternions (x, y, z, w), one per animated bone per frame,
                     modes one after another as index.json lists them, 30 frames per second.

All positions are glTF axes (+Y up, the character faces +Z) in metres from the upper-chest joint of
Mazat's female starter.
"""
import bpy, json, math, os, struct, zlib
import numpy as np
from mathutils import Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "public", "library", "wings")
FPS = 30
MODES = ["folded", "open", "flap", "glide"]
SIDES = ["L", "R"]
PARTS = ["Root", "Arm", "Fore", "Hand"] + [f"Finger{n}{s}" for n in (1, 2, 3) for s in ("", "_Flex", "_Tip")]
ANIMATED = ["Root", "Arm", "Fore", "Hand", "Finger1", "Finger2", "Finger3"]
BONES = [f"Wing_{side}_{part}" for side in SIDES for part in PARTS]
MOVING = [f"Wing_{side}_{part}" for side in SIDES for part in ANIMATED]
# Spring joints, each chain from the animated finger bone's child to its tip.
CHAINS = [[f"Wing_{side}_Finger{n}_Flex", f"Wing_{side}_Finger{n}_Tip"] for side in SIDES for n in (1, 2, 3)]
# Placement on each fitted rig: Rimor's back sits further out and its shoulders are broader.
RIGS = {"Astrid": {"scale": 1.0, "offset": [0, 0, 0]}, "Rimor": {"scale": 1.17, "offset": [0.008, 0, -0.006]}}


def gltf(v):
    return [round(v[0], 6), round(v[2], 6), round(-v[1], 6)]


def gltf_quat(q):
    return [q.x, q.z, -q.y, q.w]


def png(path, rgba):
    """Write an 8-bit RGBA PNG, top row first, without any color management."""
    h, w, _ = rgba.shape
    data = np.clip(np.round(rgba * 255), 0, 255).astype(np.uint8)
    raw = b"".join(b"\x00" + data[y].tobytes() for y in range(h))

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 9)))
        f.write(chunk(b"IEND", b""))


def mesh_data(obj):
    """Split vertices at uv seams and return the piece-layout arrays."""
    me = obj.data
    me.calc_loop_triangles()
    groups = {g.index: g.name for g in obj.vertex_groups}
    uv = me.uv_layers.active.data
    normals = me.corner_normals
    keys, pos, nor, tex, joints, weights, index = {}, [], [], [], [], [], []
    for tri in me.loop_triangles:
        for loop in tri.loops:
            v = me.loops[loop].vertex_index
            u = tuple(round(c, 6) for c in uv[loop].uv)
            key = (v, u)
            if key not in keys:
                keys[key] = len(pos)
                vert = me.vertices[v]
                pos.append(gltf(vert.co))
                nor.append(gltf(normals[loop].vector))
                # glTF uvs start at the top of the image.
                tex.append([u[0], 1 - u[1]])
                w = sorted(((g.weight, BONES.index(groups[g.group])) for g in vert.groups if g.weight > 0), reverse=True)[:4]
                total = sum(x for x, _ in w) or 1
                w = [(x / total, j) for x, j in w] + [(0.0, 0)] * (4 - len(w))
                joints.append([j for _, j in w])
                weights.append([x for x, _ in w])
            index.append(keys[key])
    n = len(pos)
    if n >= 65536:
        raise SystemExit(f"{obj.name} has {n} vertices, more than uint16 indices allow")
    # Wind front faces counter-clockwise after the axis change (a proper rotation keeps winding).
    blob = (np.array(pos, np.float32).tobytes() + np.array(nor, np.float32).tobytes()
            + np.array(tex, np.float32).tobytes() + np.array(joints, np.uint16).tobytes()
            + np.array(weights, np.float32).tobytes() + np.array(index, np.uint16).tobytes())
    return blob, n, len(index), np.array(pos)


def heads(arm):
    return {b.name: gltf(arm.data.bones[b.name].head_local) for b in arm.data.bones}


def modes(arm, style):
    """Sample each flight mode as glTF-local rotations of the animated bones."""
    rest = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}
    frames, info = [], {}
    for mode in MODES:
        action = next(a for a in bpy.data.actions if a.get("mazat_style") == style and a.get("mazat_mode") == mode)
        arm.animation_data.action = action
        if action.slots:
            arm.animation_data.action_slot = action.slots[0]
        start, end = (int(x) for x in action.frame_range)
        info[mode] = {"offset": len(frames), "frames": end - start + 1,
                      "duration": round((end - start) / FPS, 4)}
        for f in range(start, end + 1):
            bpy.context.scene.frame_set(f)
            row = []
            for name in MOVING:
                p = arm.pose.bones[name].rotation_quaternion.normalized()
                r = rest[name]
                row.append(gltf_quat(r @ p @ r.inverted()))
            frames.append(row)
    arm.animation_data.action = None
    return np.array(frames, np.float32), info


def main():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "wings.blend"))
    os.makedirs(OUT, exist_ok=True)
    styles = []
    for arm in sorted((o for o in bpy.data.objects if o.type == "ARMATURE"), key=lambda o: o.location.x):
        style = arm["mazat_style"]
        arm.location = (0, 0, 0)
        mesh = next(o for o in bpy.data.objects if o.type == "MESH" and o.get("mazat_style") == style)
        blob, n, count, pos = mesh_data(mesh)
        with open(os.path.join(OUT, style + ".bin"), "wb") as f:
            f.write(blob)
        img = bpy.data.images[f"wing-{style}"]
        w, h = img.size
        rgba = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1]
        png(os.path.join(OUT, style + ".png"), rgba)
        frames, info = modes(arm, style)
        with open(os.path.join(OUT, style + "-modes.bin"), "wb") as f:
            f.write(frames.tobytes())
        mat = mesh.active_material
        styles.append({
            "id": style,
            "label": arm["mazat_label"],
            "colors": list(mat["mazat_colors"]),
            "transparent": bool(mat["mazat_transparent"]),
            "mesh": {"file": style + ".bin", "n": n, "count": count},
            "texture": style + ".png",
            "modes": {"file": style + "-modes.bin", **info},
            "heads": [heads(arm)[b] for b in BONES],
        })
        print("STYLE", style, n, "vertices", count // 3, "triangles", len(frames), "frames",
              "span", round(float(pos[:, 0].max() - pos[:, 0].min()), 3))
    bones = next(o for o in bpy.data.objects if o.type == "ARMATURE").data.bones
    parents = [BONES.index(bones[b].parent.name) if bones[b].parent else -1 for b in BONES]
    index = {
        "fps": FPS,
        "bones": BONES,
        "parents": parents,
        "animated": MOVING,
        "springs": CHAINS,
        "modes": MODES,
        "rigs": RIGS,
        "styles": styles,
    }
    with open(os.path.join(OUT, "index.json"), "w", newline="\n") as f:
        json.dump(index, f, indent=1)
        f.write("\n")
    print("WROTE", OUT)


main()
