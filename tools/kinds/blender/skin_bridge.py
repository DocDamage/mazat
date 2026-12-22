"""Blender 4.3+ • read a source collection or stage reviewed GLBs in a new scene."""
import bpy
import json
import math
import sys
from mathutils import Vector
from pathlib import Path


def export_collection(name, target):
    group = bpy.data.collections[name]
    target = Path(target).resolve()
    if target.exists() or target.suffix.lower() != ".glb":
        raise ValueError("Use a fresh .glb file")
    if bpy.context.mode != "OBJECT":
        raise ValueError("Use Object mode")
    layer = bpy.context.view_layer
    selected = list(bpy.context.selected_objects)
    active = layer.objects.active
    source = list(group.all_objects)
    if not any(o.type == "MESH" for o in source):
        raise ValueError("Empty building collection")
    for obj in source:
        if obj.type not in {"MESH", "EMPTY"} or obj.instance_type != "NONE":
            raise ValueError("Bake the collection on a copy first: " + obj.name)
        if obj.name not in layer.objects or not obj.visible_get() or obj.hide_select:
            raise ValueError("Source is hidden or excluded: " + obj.name)
        if obj.animation_data or getattr(obj.data, "shape_keys", None):
            raise ValueError("Supply static building geometry: " + obj.name)
    try:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in source:
            obj.select_set(True)
        result = bpy.ops.export_scene.gltf(
            filepath=str(target), export_format="GLB", use_selection=True,
            export_yup=True, export_apply=True, export_animations=False,
            export_extras=True, export_materials="EXPORT")
        if "FINISHED" not in result or not target.is_file():
            raise RuntimeError("GLB export failed")
    finally:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in selected:
            obj.select_set(True)
        layer.objects.active = active


def stage(folder, scene):
    folder = Path(folder).resolve()
    audit = json.loads((folder / "skin.json").read_text(encoding="utf8"))
    review = audit["review"]
    group = bpy.data.collections.new("MAZAT_" + review["uid"] + "_" + review["region"])
    scene.collection.children.link(group)
    group["revision"] = audit["revision"]
    group["source_hash"] = review["sourceHash"]
    before = set(bpy.data.objects)
    if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(folder / "preview.glb")):
        raise RuntimeError("Preview import failed")
    objects = set(bpy.data.objects) - before
    if not objects:
        raise RuntimeError("Preview was empty")
    for obj in objects:
        if group not in obj.users_collection:
            group.objects.link(obj)
        for old in list(obj.users_collection):
            if old != group:
                old.objects.unlink(obj)
    return group


def compare(target, folders):
    target = Path(target).resolve()
    if target.exists() or target.suffix.lower() != ".blend" or not folders:
        raise ValueError("Fresh .blend output and at least one reviewed kit required")
    if bpy.data.filepath:
        raise ValueError("Run compare with Blender --factory-startup in a fresh process")
    scene = bpy.data.scenes.new("MAZAT Review")
    bpy.context.window.scene = scene
    scene.unit_settings.system = "METRIC"
    groups = []
    for i, folder in enumerate(folders):
        group = stage(folder, scene)
        groups.append(group)
        for obj in group.objects:
            if not obj.parent:
                obj.location.x += i * 18.0
    cam = bpy.data.objects.new("Review camera", bpy.data.cameras.new("Review lens"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 17
    cam.rotation_euler = Vector((-9, 15, -7)).to_track_quat("-Z", "Y").to_euler()
    for i in range(len(groups)):
        cam.location = (9 + i * 18, -15, 10)
        cam.keyframe_insert(data_path="location", frame=i+1)
    sun = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "SUN"))
    sun.data.energy = 2.5
    sun.rotation_euler = (math.radians(32), math.radians(-24), math.radians(-18))
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.35, 0.42, 0.55)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = 720
    scene.frame_start = 1
    scene.frame_end = len(groups)
    scene.frame_set(1)
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(target), copy=True):
        raise RuntimeError("Could not save review")
    print("MAZAT review groups", len(groups))


if __name__ == "__main__":
    mode, *args = sys.argv[sys.argv.index("--")+1:]
    if mode == "export":
        export_collection(*args)
    elif mode == "compare":
        compare(args[0], args[1:])
    else:
        raise ValueError("Use export or compare")
