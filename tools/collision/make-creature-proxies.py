"""Create collision-only decimated skinned proxies in a NEW Blender file.
blender -b dragon.blend --python make-creature-proxies.py -- dragon-proxy.blend 0.22
Review animation/coverage before exporting. Do not replace source GLB.
"""
import bpy, sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:]
out=Path(args[0])
ratio=float(args[1]) if len(args)>1 else .22
if out.exists() or not .05<=ratio<=.8:
    raise ValueError("Fresh output and ratio .05-.8 required")
collection=bpy.data.collections.new("MAZAT_CollisionProxy")
bpy.context.scene.collection.children.link(collection)
meshes=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" for m in o.modifiers)]
if not meshes:
    raise ValueError("No skinned creature meshes")
before=after=0
for source in meshes:
    if source.data.shape_keys:
        raise ValueError(f"{source.name}: shape keys require artist-authored proxy")
    obj=source.copy()
    obj.data=source.data.copy()
    obj.name="COL_"+source.name
    collection.objects.link(obj)
    # Decimate bind geometry only: armature, parenting, bone groups remain.
    armatures=[m for m in obj.modifiers if m.type=="ARMATURE"]
    if len(armatures)!=1:
        raise ValueError(f"{source.name}: exactly one Armature required")
    for m in list(obj.modifiers):
        if m.type!="ARMATURE":
            obj.modifiers.remove(m)
    before+=len(obj.data.polygons)
    mod=obj.modifiers.new("MAZAT_ProxySimplify","DECIMATE")
    mod.ratio=ratio
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.modifier_move_up(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    # Refuse vertices with no deform weight — missing weights must be repaired.
    bone_names={b.name for b in armatures[0].object.data.bones if b.use_deform}
    for v in obj.data.vertices:
        if not any(obj.vertex_groups[g.group].name in bone_names and g.weight>1e-5 for g in v.groups):
            raise ValueError(f"{obj.name}: vertex {v.index} has no deform weight")
    after+=len(obj.data.polygons)
    obj["mazatCollision"]={"role":"body","colliderOnly":True}
    obj.display_type="WIRE"
    obj.hide_render=True
bpy.ops.wm.save_as_mainfile(filepath=str(out.resolve()))
print(f"MAZAT collision proxy: {len(meshes)} meshes; polygons {before} -> {after}; original unaffected.")
