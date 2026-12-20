"""Open the authored GLB geometry as editable Blender collections.
blender -b --python tools/kinds/author-structures.py -- generated-structures/library output.blend
Original sources are never touched; every piece/state is at its own local origin.
"""
import bpy,json,sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:]
root,out=Path(args[0]).resolve(),Path(args[1]).resolve()
if out.exists(): raise RuntimeError(f"Refusing to overwrite {out}")
index=json.loads((root/"index.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1.0
count=0
for kit_id,kit in index["kits"].items():
    parent=bpy.data.collections.new(kit_id)
    scene.collection.children.link(parent)
    for piece,defn in kit["pieces"].items():
        for state,spec in defn["states"].items():
            before=set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(root/spec["file"]))
            objects=set(bpy.data.objects)-before
            coll=bpy.data.collections.new(f"{piece}__{state}")
            parent.children.link(coll)
            for obj in objects:
                for old in list(obj.users_collection): old.objects.unlink(obj)
                coll.objects.link(obj)
                obj["mazat_piece"]=piece
                obj["mazat_state"]=state
            coll["mazat_sha256"]=spec["sha256"]
            coll["mazat_shapes"]=json.dumps({"colliders":spec["colliders"],"chunks":spec["chunks"]})
            coll.hide_viewport=count!=0
            coll.hide_render=count!=0
            count+=1
            if not objects or not any(o.type=="MESH" for o in objects):
                raise RuntimeError(f"No mesh in {piece} {state}")
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
print(f"MAZAT BLENDER STRUCTURES OK {count} editable collections")
