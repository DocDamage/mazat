"""Headless validation of the generated rider source. No file changes."""
import bpy,sys,json,math
from mathutils import Vector
rig=bpy.data.objects.get("RiderMotionRig")
assert rig and rig.type=="ARMATURE"
meshes=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
assert meshes
rest={};weights=0
for mesh in meshes:
    verts=mesh.data.vertices
    for v in verts:
        used=[g.weight for g in v.groups if g.weight>1e-6]
        assert 1<=len(used)<=4 and abs(sum(used)-1)<1e-5,(mesh.name,v.index,used)
        weights+=len(used)
    rest[mesh.name]=[(e.vertices[0],e.vertices[1],(verts[e.vertices[0]].co-verts[e.vertices[1]].co).length) for e in mesh.data.edges]
actions=[a for a in bpy.data.actions if a.name.startswith("Rider_")]
assert len(actions)==86
assert all(rig.data.bones.get(n) and not rig.data.bones[n].use_deform for n in ("weaponSocketL","weaponSocketR"))
max_ratio=1;min_ratio=1;frames=0;vertices=0
for action in actions:
    rig.animation_data.action=action
    l,r=action.frame_range
    for u in (0,.25,.5,.75,1):
        bpy.context.scene.frame_set(round(l+(r-l)*u))
        dg=bpy.context.evaluated_depsgraph_get()
        for mesh in meshes:
            obj=mesh.evaluated_get(dg);m=obj.to_mesh()
            try:
                assert len(m.vertices)==len(mesh.data.vertices)
                assert all(math.isfinite(x) for v in m.vertices for x in v.co)
                vertices+=len(m.vertices)
                for a,b,n in rest[mesh.name]:
                    if n<1e-5:continue
                    ratio=(m.vertices[a].co-m.vertices[b].co).length/n
                    max_ratio=max(max_ratio,ratio);min_ratio=min(min_ratio,ratio)
            finally:obj.to_mesh_clear()
        frames+=1
assert max_ratio<1.1 and min_ratio>.9,(max_ratio,min_ratio)
print("RIDER_SKIN_VALIDATION",json.dumps({"actions":len(actions),"rig_bones":len(rig.data.bones),"deform_bones":sum(b.use_deform for b in rig.data.bones),"weapon_helpers":2,"skinned_meshes":len(meshes),"tested_frames":frames,"evaluated_vertices":vertices,"weight_assignments":weights,"max_edge_ratio":max_ratio,"min_edge_ratio":min_ratio}),flush=True)
