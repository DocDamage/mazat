"""Render demonstration views without changing source blend.
blender -b asset.blend --python render-creature.py -- --out preview.png --action flap --phase .25
"""
import argparse,pathlib,sys,math
import bpy
from mathutils import Vector
p=argparse.ArgumentParser();p.add_argument("--out",required=True);p.add_argument("--action");p.add_argument("--phase",type=float,default=.25);p.add_argument("--size",type=int,default=800)
a=p.parse_args(sys.argv[sys.argv.index("--")+1:])
scene=bpy.context.scene
cols=[c for c in bpy.data.collections if c.name.startswith("MAZAT_")]
if len(cols)!=1:raise ValueError("Select a single generated creature blend")
col=cols[0];rig=next(o for o in col.all_objects if o.type=="ARMATURE")
for o in scene.objects:
    if o.name not in col.all_objects:o.hide_render=True
if a.action:
    action=bpy.data.actions.get(a.action)
    if not action:raise ValueError("Missing action "+a.action)
    rig.animation_data.action=action
    scene.frame_set(round(action.frame_range[0]+(action.frame_range[1]-action.frame_range[0])*a.phase))
else:
    rig.animation_data.action=None
    for b in rig.pose.bones:b.rotation_quaternion=(1,0,0,0);b.location=(0,0,0)
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
coords=[]
for o in col.all_objects:
    if o.type=="MESH":
        ev=o.evaluated_get(deps)
        coords.extend(ev.matrix_world@Vector(v) for v in ev.bound_box)
lo=Vector(tuple(min(v[i] for v in coords) for i in range(3)));hi=Vector(tuple(max(v[i] for v in coords) for i in range(3)))
center=(lo+hi)/2;size=max(hi-lo);scene.world.color=(.15,.15,.15);scene.view_settings.view_transform="AgX";scene.view_settings.exposure=-.35
def aim(o,target):o.rotation_euler=(target-o.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=center+Vector((2.0,-2.3,.95))*size)
camera=bpy.context.object;aim(camera,center);camera.data.type="ORTHO";camera.data.ortho_scale=size*1.36;scene.camera=camera
for xyz,energy,color,sz in [((1,-2,3),420,(1,.85,.68),4),((-2,-1,1),260,(.58,.74,1),3),((0,2,2),550,(.85,.94,1),3)]:
    bpy.ops.object.light_add(type="AREA",location=center+Vector(xyz)*size*.7)
    light=bpy.context.object;light.data.energy=energy*max(1,size*.65)**2;light.data.color=color;light.data.shape="DISK";light.data.size=sz*size*.4;aim(light,center)
bpy.ops.mesh.primitive_plane_add(size=size*20,location=(0,0,min(-.015,lo.z-.02)))
floor=bpy.context.object;mat=bpy.data.materials.new("PreviewFloor");mat.diffuse_color=(.12,.16,.19,1);floor.data.materials.append(mat)
scene.render.engine="CYCLES";scene.cycles.samples=24;scene.cycles.use_denoising=False
scene.render.resolution_x=a.size;scene.render.resolution_y=round(a.size*.72);scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG";scene.render.filepath=str(pathlib.Path(a.out).resolve())
bpy.ops.render.render(write_still=True)
