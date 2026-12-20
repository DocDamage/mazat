"""Build a Bullet rigid-body authoring copy from an exported MAZAT rig profile.
blender -b horse.blend --python author-rigidbody-rig.py -- horse.json output.blend
Never overwrite source. Optional --bake builds keys on copied skeleton only.
"""
import bpy, json, sys, math
from pathlib import Path
from mathutils import Vector, Quaternion, Matrix
C=Matrix(((1,0,0),(0,0,-1),(0,1,0)))  # glTF +Y up/+Z forward -> Blender
def v(a):return C@Vector(a)
def q(a):return Quaternion((a[3],a[0],a[1],a[2]))
def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj

def capsule_mesh(name,r,h):
    # local capsule axis +Z; separate equator rings create the cylinder.
    verts=[];faces=[];n=12
    for theta,center in [(i*math.pi/12,h) for i in range(7)]+[(i*math.pi/12,-h) for i in range(6,13)]:
        radius=max(.000001,r*math.sin(theta));z=center+r*math.cos(theta)
        verts.extend((radius*math.cos(j*2*math.pi/n),radius*math.sin(j*2*math.pi/n),z) for j in range(n))
    for i in range(len(verts)//n-1):
        for j in range(n):
            k=(j+1)%n;faces.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();return mesh

def copy_visual(rig,collection):
    duplicate=rig.copy();duplicate.data=rig.data.copy();duplicate.name="MAZAT_Ragdoll_VisualRig";duplicate.animation_data_clear();collection.objects.link(duplicate)
    duplicate.matrix_world=rig.matrix_world.copy()
    source=[o for o in bpy.context.scene.objects if o.type=="MESH" and any(m.type=="ARMATURE" and m.object==rig for m in o.modifiers)]
    for o in source:
        copy=o.copy();copy.data=o.data.copy();copy.name="Ragdoll_"+o.name;collection.objects.link(copy)
        world=o.matrix_world.copy()
        if copy.parent==rig:copy.parent=duplicate
        copy.matrix_world=world
        for m in copy.modifiers:
            if m.type=="ARMATURE" and m.object==rig:m.object=duplicate
        o.hide_set(True);o.hide_render=True
    rig.hide_set(True);rig.hide_render=True
    return duplicate

def build(data,collection,rig,lift):
    bodies={};anchors={}
    for row in data["bodies"]:
        obj=bpy.data.objects.new("RB_"+row["name"],capsule_mesh("RB_"+row["name"],row["radius"],row["half"]));collection.objects.link(obj)
        axis=v(q(row["rotation"])@Vector(row["axis"])).normalized()
        obj.rotation_mode="QUATERNION";obj.rotation_quaternion=Vector((0,0,1)).rotation_difference(axis)
        obj.location=v(row["center"])+Vector((0,0,lift));active(obj);bpy.ops.rigidbody.object_add()
        rb=obj.rigid_body;rb.type="ACTIVE";rb.collision_shape="CAPSULE";rb.mass=row["mass"];rb.friction=.68;rb.restitution=.08;rb.linear_damping=.12;rb.angular_damping=.35;rb.use_margin=True;rb.collision_margin=.002
        obj.display_type="WIRE";obj.hide_render=True;bodies[row["id"]]=obj
        if rig and row["name"] in rig.pose.bones:
            # Child empty maintains the actual bone rest matrix, including
            # Blender bone roll; copy WORLD rotation to avoid axis guesses.
            bone=rig.pose.bones[row["name"]];world=rig.matrix_world@bone.matrix;world.translation.z+=lift
            target=bpy.data.objects.new("RB_Target_"+row["name"],None);collection.objects.link(target);target.parent=obj;target.matrix_world=world
            target.hide_render=True;target.empty_display_size=.035
            rot=bone.constraints.new("COPY_ROTATION");rot.name="MAZAT_Ragdoll_Rotation";rot.target=target;rot.owner_space="WORLD";rot.target_space="WORLD"
            anchors[row["id"]]=target
            if row==data["bodies"][0]:
                loc=bone.constraints.new("COPY_LOCATION");loc.name="MAZAT_Ragdoll_Root";loc.target=target;loc.owner_space="WORLD";loc.target_space="WORLD"
    for row in data["joints"]:
        obj=bpy.data.objects.new("J_"+row["child"].split(":")[-1],None);collection.objects.link(obj);obj.location=v(row["anchor"])+Vector((0,0,lift))
        obj.rotation_mode="QUATERNION";obj.rotation_quaternion=bodies[row["child"]].rotation_quaternion.copy();obj.empty_display_size=.06;active(obj);bpy.ops.rigidbody.constraint_add()
        c=obj.rigid_body_constraint;c.type="GENERIC";c.object1=bodies[row["parent"]];c.object2=bodies[row["child"]];c.disable_collisions=True
        for axis in "xyz":
            setattr(c,"use_limit_lin_"+axis,True);setattr(c,"limit_lin_"+axis+"_lower",0);setattr(c,"limit_lin_"+axis+"_upper",0)
            value=math.radians(row["twist"] if axis=="z" else row["swing"])
            setattr(c,"use_limit_ang_"+axis,True);setattr(c,"limit_ang_"+axis+"_lower",-value);setattr(c,"limit_ang_"+axis+"_upper",value)
    return bodies

def main():
    args=sys.argv[sys.argv.index("--")+1:];profile,out=map(Path,args[:2]);data=json.loads(profile.read_text());assert data["version"]==1
    if out.exists() or out.resolve()==Path(bpy.data.filepath).resolve():raise FileExistsError("New output required")
    collection=bpy.data.collections.new("MAZAT_RigidBodyAuthoring");bpy.context.scene.collection.children.link(collection)
    original=bpy.data.objects.get(data["rigName"])
    if not original or original.type!="ARMATURE":raise ValueError("Matching source armature required")
    rig=copy_visual(original,collection);bpy.context.view_layer.update()
    bodies=build(data,collection,rig,1.4)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,-.10));floor=bpy.context.object;floor.name="MAZAT_Ragdoll_TestFloor";floor.dimensions=(30,30,.20);active(floor);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);bpy.ops.rigidbody.object_add();floor.rigid_body.type="PASSIVE";floor.rigid_body.collision_shape="BOX"
    scene=bpy.context.scene
    scene.render.fps=60;scene.unit_settings.system="METRIC";scene.frame_start=1;scene.frame_end=180
    scene.rigidbody_world.substeps_per_frame=4;scene.rigidbody_world.solver_iterations=30
    scene.frame_set(1);bpy.context.view_layer.update()
    for frame in range(1,31):
        scene.frame_set(frame);bpy.context.view_layer.update()
        for obj in bodies.values():
            if not all(math.isfinite(x) for col in obj.matrix_world for x in col):raise ValueError("Nonfinite body "+obj.name)
        for bone in rig.pose.bones:
            if not all(math.isfinite(x) for col in bone.matrix for x in col):raise ValueError("Nonfinite bone "+bone.name)
    if "--bake" in args:
        active(rig);bpy.ops.nla.bake(frame_start=1,frame_end=180,step=1,only_selected=False,visual_keying=True,clear_constraints=True,bake_types={"POSE"})
    scene.frame_set(1);bpy.ops.wm.save_as_mainfile(filepath=str(out.resolve()))
    print(f"MAZAT_BULLET_OK bodies={len(bodies)} joints={len(data['joints'])} visual={rig.name} output={out.name}",flush=True)
if __name__=="__main__":main()
