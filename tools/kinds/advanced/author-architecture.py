"""Build editable Blender collections from exact generated GLB states.
blender -b --python tools/kinds/advanced/author-architecture.py -- LIBRARY NEW.blend
Y-up engine coords -> Blender Z-up: (x,y,z) -> (x,-z,y).
"""
import bpy, json, sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:]
root,out=Path(args[0]).resolve(),Path(args[1]).resolve()
if out.exists(): raise RuntimeError("Refusing to overwrite "+str(out))
index=json.loads((root/"index.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1
states=triangles=guides=0
for key,kit in index["kits"].items():
    parent=bpy.data.collections.new(key)
    scene.collection.children.link(parent)
    for name,definition in kit["pieces"].items():
        for state,spec in definition["states"].items():
            before=set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(root/spec["file"]))
            objects=set(bpy.data.objects)-before
            collection=bpy.data.collections.new(name+"__"+state)
            parent.children.link(collection)
            guide=bpy.data.collections.new(name+"__"+state+"__COLLISION_GUIDES")
            collection.children.link(guide)
            for obj in objects:
                for old in list(obj.users_collection):old.objects.unlink(obj)
                collection.objects.link(obj)
                obj["mazat_piece"]=name
                obj["mazat_state"]=state
                if obj.type=="MESH":
                    if not obj.data.uv_layers:raise RuntimeError("Missing UV: "+obj.name)
                    obj.data.calc_loop_triangles()
                    triangles+=len(obj.data.loop_triangles)
            for shape in spec["colliders"]+spec["chunks"]:
                x,y,z=shape["center"]
                sx,sy,sz=shape["size"]
                bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,y))
                obj=bpy.context.object
                obj.name=shape["id"]+"__guide"
                obj.dimensions=(sx,sz,sy)
                bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
                for old in list(obj.users_collection):old.objects.unlink(obj)
                guide.objects.link(obj)
                obj.display_type="WIRE"
                obj.hide_render=True
                obj["mazat_guide"]=True
                guides+=1
            guide.hide_render=True
            guide.hide_viewport=True
            collection.hide_viewport=states!=0
            collection.hide_render=states!=0
            collection["mazat_sha256"]=spec["sha256"]
            collection["mazat_shapes"]=json.dumps({"colliders":spec["colliders"],"chunks":spec["chunks"]})
            states+=1
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
print(f"MAZAT ARCHITECTURE BLENDER OK {states} states {triangles} triangles {guides} collision guides")
