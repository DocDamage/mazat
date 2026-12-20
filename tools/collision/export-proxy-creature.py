"""Export an authored rig and named actions as a self-contained, validated creature GLB.
Run inside Blender; reads source .blend and never saves changes back to it.
"""
import argparse, json, pathlib, struct, sys
import bpy

def glb_json(path):
    with open(path, "rb") as f:
        magic, version, length, size, kind = struct.unpack("<5I", f.read(20))
        if magic != 0x46546C67 or version != 2 or kind != 0x4E4F534A:
            raise ValueError("Not a glTF 2.0 GLB")
        return json.loads(f.read(size))

def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("--collection", required=True)
    parser.add_argument("--armature", required=True)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    data = json.loads(pathlib.Path(args.manifest).read_text(encoding="utf8"))
    if data.get("version") != 1:
        raise ValueError("Unsupported manifest version")
    collection = bpy.data.collections.get(args.collection)
    rig = bpy.data.objects.get(args.armature)
    if not collection or not rig or rig.type != "ARMATURE":
        raise ValueError("Missing collection or armature")
    proxy = bpy.data.collections.get("MAZAT_CollisionProxy")
    if not proxy or not len(proxy.objects):
        raise ValueError("Run make-creature-proxies.py first")
    if proxy.name not in collection.children:
        collection.children.link(proxy)
    objects = list(collection.all_objects)
    if rig not in objects:
        raise ValueError("Armature outside export collection")
    if bpy.context.scene.unit_settings.scale_length != 1:
        raise ValueError("Use one scene unit = one meter")
    skin_meshes = [o for o in objects if o.type == "MESH" and
                   any(mod.type == "ARMATURE" and mod.object == rig for mod in o.modifiers)]
    if not skin_meshes:
        raise ValueError("No skinned creature meshes")
    bone_names = set(rig.data.bones.keys())
    objects_by_name = {o.name: o for o in objects}
    for key, socket in data["sockets"].items():
        name = socket["node"]
        if name not in bone_names and name not in objects_by_name:
            raise ValueError(f"Missing socket {key}: {name}")
        if name in bone_names and name in objects_by_name:
            raise ValueError(f"Ambiguous bone/object name {name}")
    clips = list(dict.fromkeys(c["name"] for c in data["clips"].values()))
    if not clips:
        raise ValueError("No actions listed")
    actions = []
    for name in clips:
        action = bpy.data.actions.get(name)
        if not action or action.frame_range[1] <= action.frame_range[0]:
            raise ValueError(f"Missing or empty action {name}")
        actions.append(action)
    # Copy not required: Blender background process is ephemeral; never save source.
    for o in objects:
        if o.animation_data:
            o.animation_data.action = None
            for track in list(o.animation_data.nla_tracks):
                o.animation_data.nla_tracks.remove(track)
    ad = rig.animation_data_create()
    for action in actions:
        track = ad.nla_tracks.new()
        track.name = action.name
        start = int(action.frame_range[0])
        strip = track.strips.new(action.name, start, action)
        strip.extrapolation = "NOTHING"
        strip.blend_type = "REPLACE"
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        if o.type in {"ARMATURE", "MESH", "EMPTY"}:
            o.hide_set(False)
            o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    out = pathlib.Path(args.out).resolve()
    if out.exists(): raise FileExistsError("Use a fresh output GLB")
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = out.with_name(out.stem + ".partial.glb")
    try:
        result = bpy.ops.export_scene.gltf(
            filepath=str(temp), export_format="GLB", use_selection=True,
            export_yup=True, export_skins=True, export_animations=True,
            export_animation_mode="NLA_TRACKS", export_force_sampling=True,
            export_cameras=False, export_lights=False, export_apply=False, export_extras=True)
        if "FINISHED" not in result:
            raise RuntimeError(f"glTF export failed: {result}")
        doc = glb_json(temp)
        names = [a.get("name") for a in doc.get("animations", [])]
        missing = set(clips) - set(names)
        if missing or not doc.get("skins"):
            raise ValueError(f"Missing clips/skin: {missing}")
        if not any(n.get("extras",{}).get("mazatCollision",{}).get("colliderOnly") for n in doc["nodes"]):
            raise ValueError("Missing collision-only extras")
        node_names = [n.get("name") for n in doc["nodes"]]
        for s in data["sockets"].values():
            if node_names.count(s["node"]) != 1:
                raise ValueError("Exported socket missing/duplicated: " + s["node"])
        temp.replace(out)
        print(f"CREATURE_EXPORT_OK meshes={len(skin_meshes)} bones={len(bone_names)} animations={len(names)} bytes={out.stat().st_size}")
    finally:
        temp.unlink(missing_ok=True)

if __name__ == "__main__":
    run()
