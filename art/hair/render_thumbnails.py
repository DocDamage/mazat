"""Render hair thumbnails. Called by make_thumbnails.mjs with a list of jobs: the VRM to take the head
from, the hair's triangles, its scalp map and the output file.

Each hairstyle is shown on a blank clay head from the front, a little to the side, in EEVEE with the
VRM add-on's MToon materials, at 220 x 220 on a transparent background like the other hair.
"""
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector

with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as f:
    jobs = json.load(f)


def clay_head(vrm):
    """Import a character and strip it down to a clay head with its scalp and hair."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
    bpy.ops.import_scene.vrm(filepath=vrm)
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    if rig.animation_data:
        rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    neck = (rig.matrix_world @ rig.data.bones["J_Bip_C_Head"].head_local).z - 0.035

    clay = bpy.data.materials.new("Clay")
    clay.use_nodes = True
    nodes = clay.node_tree.nodes
    nodes.clear()
    shade = nodes.new("ShaderNodeBsdfDiffuse")
    shade.inputs["Color"].default_value = (0.78, 0.76, 0.74, 1)
    clay.node_tree.links.new(shade.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    for name in ("Face", "Body"):
        o = scene.objects[name]
        if o.data.shape_keys:
            o.shape_key_clear()
        drop = set()
        for i, m in enumerate(o.data.materials):
            if "_SKIN" in m.name or "EyeWhite" in m.name:
                o.data.materials[i] = clay
            elif "_HairBack_" not in m.name:
                drop.add(i)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in drop], context="FACES")
        if name == "Body":
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, neck),
                                   plane_no=(0, 0, 1), clear_inner=True)
        bm.to_mesh(o.data)
        bm.free()

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 220
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.8, 0.8, 0.82)
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(20))
    scene.collection.objects.link(sun)

    return scene


def wear(scene, job):
    """Replace the hair's triangles and the scalp map, keeping the imported materials."""
    hair = scene.objects["Hair"]
    slots = [m.name for m in hair.data.materials]
    raw = np.fromfile(job["hair"], dtype=np.uint8)
    at, base = 0, 0
    pos, normal, uv, tris, slot = [], [], [], [], []

    def take(count, kind):
        nonlocal at
        block = raw[at:at + count * 4].view(kind)
        at += count * 4
        return block

    for part in job["parts"]:
        n, count = part["n"], part["count"]
        pos.append(take(n * 3, np.float32).reshape(-1, 3))
        normal.append(take(n * 3, np.float32).reshape(-1, 3))
        uv.append(take(n * 2, np.float32).reshape(-1, 2))
        tris.append(take(count, np.uint32).reshape(-1, 3) + base)
        index = next(i for i, name in enumerate(slots) if name.startswith(part["material"]))
        slot.append(np.full(count // 3, index, np.int32))
        base += n
    turn = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    pos, normal, uv = turn(np.concatenate(pos)), turn(np.concatenate(normal)), np.concatenate(uv)
    tris, slot = np.concatenate(tris).astype(np.int32), np.concatenate(slot)
    mesh = bpy.data.meshes.new("Style")
    for m in hair.data.materials:
        mesh.materials.append(m)
    mesh.from_pydata(pos, [], tris)
    mesh.polygons.foreach_set("material_index", slot)
    corners = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", corners)
    layer = mesh.uv_layers.new(name=hair.data.uv_layers[0].name)
    layer.uv.foreach_set("vector", np.stack([uv[corners, 0], 1 - uv[corners, 1]], 1).astype(np.float32).ravel())
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(normal)
    hair.vertex_groups.clear()
    hair.data = mesh
    cap = next(m for m in bpy.data.materials if "_HairBack_" in m.name)
    image = bpy.data.images.load(job["cap"])
    for node in cap.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            node.image = image
    points = [Vector(p) for p in pos]
    for name in ("Face", "Body"):
        o = scene.objects[name]
        points += [o.matrix_world @ o.data.vertices[v].co for poly in o.data.polygons for v in poly.vertices]
    return points


jobs.sort(key=lambda job: job["head"])
head = None
for job in jobs:
    if head != job["head"]:
        head = job["head"]
        scene = clay_head(head)
        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
        cam.data.type = "ORTHO"
        scene.collection.objects.link(cam)
        scene.camera = cam
    points = wear(scene, job)
    angle = math.radians(-24)
    side = Vector((math.cos(angle), math.sin(angle), 0))
    across = [p.dot(side) for p in points]
    up = [p.z for p in points]
    top, bottom = max(up), min(up)
    # Long styles keep the head large and run off the bottom edge.
    size = max(min(top - bottom, 0.44), max(across) - min(across)) * 1.06
    middle = (max(across) + min(across)) / 2
    centre = side * middle + Vector((0, 0, top + size * 0.03 - size / 2))
    cam.data.ortho_scale = size
    cam.location = centre + Vector((math.sin(angle) * 4, -math.cos(angle) * 4, 0))
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = job["out"]
    bpy.ops.render.render(write_still=True)
    print("THUMBNAIL", job["out"])
