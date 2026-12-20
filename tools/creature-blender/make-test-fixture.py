"""Test-only skinned mesh and actions, not a game asset. Run in a fresh Blender process."""
import bpy, sys, pathlib, json
from mathutils import Quaternion
out = pathlib.Path(sys.argv[sys.argv.index("--")+1]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1
collection = bpy.data.collections.new("CreatureTest")
scene.collection.children.link(collection)
arm = bpy.data.armatures.new("FixtureArmature")
rig = bpy.data.objects.new("FixtureRig", arm)
collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
base = arm.edit_bones.new("root")
base.head = (0, 0, 0)
base.tail = (0, 0, 1)
end = arm.edit_bones.new("seat")
end.head = (0, 0, 1)
end.tail = (0, 0, 1.5)
end.parent = base
bpy.ops.object.mode_set(mode="OBJECT")
mesh = bpy.data.meshes.new("FixtureSkin")
mesh.from_pydata([(-.2,0,0),(.2,0,0),(.2,0,1.5),(-.2,0,1.5)],[],[(0,1,2,3)])
mesh.update()
obj = bpy.data.objects.new("FixtureMesh",mesh)
collection.objects.link(obj)
obj.parent=rig
mod=obj.modifiers.new("FixtureSkin","ARMATURE")
mod.object=rig
obj.vertex_groups.new(name="root").add([0,1],1,"REPLACE")
obj.vertex_groups.new(name="seat").add([2,3],1,"REPLACE")
pose=rig.pose.bones["seat"]
pose.rotation_mode="QUATERNION"
for name in ["idle","walk","trot","gallop","jump","land"]:
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    rig.animation_data_create().action=action
    for frame,angle in [(1,0),(15,.25),(30,0)]:
        pose.rotation_quaternion=Quaternion((1,0,0),angle)
        pose.keyframe_insert("rotation_quaternion",frame=frame)
manifest={
 "version":1,"id":"fixture","name":"Test fixture (not game artwork)",
 "capabilities":{"ground":True,"flight":False,"swim":False,"mount":False},
 "config":{"walkSpeed":2,"runSpeed":8,"flightSpeed":30,"swimSpeed":5,"acceleration":10,"turnSpeed":1.8,"radius":.4,"maxRiderMass":150,"stallSpeed":5,"takeoffSpeed":8,"hover":False},
 "sockets":{"seat":{"node":"seat","offset":[0,0,0],"rotation":[0,0,0,1]}},
 "clips":{name:{"name":name,"loop":name not in ["jump","land"]} for name in ["idle","walk","trot","gallop","jump","land"]},
 "license":{"author":"Generated test fixture","license":"CC0-1.0","source":"make-test-fixture.py"}}
(out/"manifest.json").write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(out/"fixture.blend"))
