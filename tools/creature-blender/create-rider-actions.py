"""Build editable humanoid rider actions from the exact MAZAT runtime keyframe library.
Reference rig is a visible motion mannequin, not a new MAZAT character.
To retarget to an imported, rest-aligned rider, provide --armature and --bone-map.
"""
import argparse,json,math,pathlib,sys,struct
import bpy
from mathutils import Vector,Matrix,Quaternion
HERE=pathlib.Path(__file__).resolve().parent;sys.path.insert(0,str(HERE))
from creature_factory.geometry import MeshBuilder,material

C=Matrix(((1,0,0),(0,0,-1),(0,1,0))) # glTF -> Blender
def p(v):return C@Vector(v)
def a(v):return (v[0],v[2],v[1]) # geometry.py author-space x,forward,up
def make_reference(data):
    coll=bpy.data.collections.new("MAZAT_RiderMotionReference");bpy.context.scene.collection.children.link(coll)
    arm=bpy.data.armatures.new("RiderMotionSkeleton");rig=bpy.data.objects.new("RiderMotionRig",arm);coll.objects.link(rig)
    coords={};parents={}
    for name,parent,offset in data["rig"]:
        coords[name]=Vector(offset)+(coords[parent] if parent else Vector());parents[name]=parent
    bpy.ops.object.select_all(action="DESELECT");rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name,parent,_ in data["rig"]:
        bone=arm.edit_bones.new(name);bone.head=p(coords[name])
        children=[k for k,v in parents.items() if v==name]
        if name.endswith("Hand"):tail=coords[name]+Vector((.12 if name.startswith("left") else -.12,0,0))
        elif name.startswith("weaponSocket"):
            tail=coords[name]+Vector((0,.07,0));bone.use_deform=False
        elif children:
            preferred=next((k for k in children if k in ("spine","chest","upperChest","neck","head")),children[0])
            tail=coords[preferred]
        elif any(j in name for j in ("Metacarpal","Proximal","Intermediate","Distal")):tail=coords[name]+Vector((.026 if name.startswith("left") else -.026,0,0))
        elif name=="head":tail=coords[name]+Vector((0,.18,0))
        else:tail=coords[name]+Vector((0,0,.12))
        bone.tail=p(tail)
        if parent:bone.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    mats={"body":material("ReferenceNavy",(.11,.16,.25)),"joint":material("ReferenceOrange",(.71,.30,.09)),"head":material("ReferenceHead",(.62,.55,.45))}
    b=MeshBuilder("Rider_Motion_Mannequin",coll,rig,mats)
    def ell(v,r,name,mat):b.ellipsoid(a(v),r,name,mat,8,14)
    ell(coords["hips"]+Vector((0,.03,0)),(.18,.105,.13),"hips","body")
    ell(coords["spine"]+Vector((0,.10,0)),(.16,.09,.16),"spine","body")
    ell(coords["chest"]+Vector((0,.06,0)),(.23,.11,.18),"chest","body")
    ell(coords["neck"]+Vector((0,.03,0)),(.06,.06,.07),"neck","joint")
    ell(coords["head"]+Vector((0,.075,0)),(.095,.105,.13),"head","head")
    for side in ("left","right"):
        for name,child,r in [("UpperArm","LowerArm",.058),("LowerArm","Hand",.043),("UpperLeg","LowerLeg",.085),("LowerLeg","Foot",.063)]:
            n=side+name;start,end=coords[n],coords[side+child]
            axis=end-start
            sections=[(a(start+axis*t),rr,rr,{n:1}) for t,rr in [(0,r*.72),(.18,r),(.65,r*.82),(1,r*.53)]]
            b.loft(sections,"body",14)
            ell(end,(r*.66,r*.66,r*.66),side+child,"joint")
        ell(coords[side+"Hand"]+Vector((.026 if side=="left" else -.026,0,0)),(.052,.035,.025),side+"Hand","head")
        for name,parent,_ in data["rig"]:
            if not name.startswith(side) or not any(j in name for j in ("Metacarpal","Proximal","Intermediate","Distal")):continue
            sign=1 if side=="left" else -1
            ell(coords[name]+Vector((sign*.013,0,0)),(.017,.008,.009),name,"head")
        ell(coords[side+"Foot"]+Vector((0,-.015,.07)),(.057,.12,.038),side+"Foot","body")
    b.finish();rig.show_in_front=True
    return rig,coll,{k:k for k in coords}

def bake(rig,data,mapping):
    required=("hips","spine","chest","head","leftUpperArm","leftLowerArm","leftHand","rightUpperArm","rightLowerArm","rightHand","leftUpperLeg","leftLowerLeg","leftFoot","rightUpperLeg","rightLowerLeg","rightFoot")
    for name in required:
        if not mapping.get(name) or mapping[name] not in rig.pose.bones:raise ValueError("Missing mapping "+name)
    used={k:v for k,v in mapping.items() if k in data["bones"]}
    if len(set(used.values()))!=len(used):raise ValueError("Duplicate mapped bone")
    for name in used.values():
        if name not in rig.pose.bones:raise ValueError("Mapped bone missing "+name)
    ad=rig.animation_data_create();actions=[]
    for name,clip in data["clips"].items():
        actionName="Rider_"+name
        if bpy.data.actions.get(actionName):raise ValueError("Action already exists "+actionName)
        action=bpy.data.actions.new(actionName);action.use_fake_user=True;ad.action=action;previous={}
        for f in clip["frames"]:
            for index,key in enumerate(data["bones"]):
                if key not in used:continue
                bone=rig.pose.bones[used[key]];bone.rotation_mode="QUATERNION"
                x,y,z,w=f["rotations"][index];canonical=Quaternion((w,x,y,z)).to_matrix()
                # canonical normalized axes -> Blender rest bone basis
                rest=bone.bone.matrix_local.to_quaternion().to_matrix()
                q=(rest.inverted()@C@canonical@C.inverted()@rest).to_quaternion().normalized()
                if key in previous and previous[key].dot(q)<0:q.negate()
                previous[key]=q.copy();bone.rotation_quaternion=q
                bone.keyframe_insert("rotation_quaternion",frame=f["frame"],group=bone.name)
            # location/world root remains host/paired trajectory owned
        for fc in action.fcurves:
            for k in fc.keyframe_points:k.interpolation="LINEAR"
        for label,phase in clip["markers"].items():action.pose_markers.new(label).frame=1+round(phase*(len(clip["frames"])-1))
        action["rider_clip"]=name;action["loop"]=clip["loop"];action["canonical_duration"]=clip["duration"];actions.append(action);ad.action=None
    return actions

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--motion",required=True);ap.add_argument("--out",required=True)
    ap.add_argument("--armature");ap.add_argument("--bone-map");ap.add_argument("--overwrite",action="store_true");a=ap.parse_args(sys.argv[sys.argv.index("--")+1:])
    data=json.loads(pathlib.Path(a.motion).read_text());assert data["version"]==1
    out=pathlib.Path(a.out).resolve();out.mkdir(parents=True,exist_ok=True)
    blend=out/"rider-actions.blend";glb=out/"rider-reference.glb"
    if not a.overwrite and (blend.exists() or glb.exists()):raise FileExistsError("Choose fresh output directory")
    if a.armature:
        rig=bpy.data.objects.get(a.armature)
        if not rig or rig.type!="ARMATURE" or not a.bone_map:raise ValueError("Supply existing imported armature and bone map")
        mapping=json.loads(pathlib.Path(a.bone_map).read_text());coll=None
    else:rig,coll,mapping=make_reference(data)
    bpy.context.scene.render.fps=data["fps"]
    actions=bake(rig,data,mapping);rig.animation_data.action=bpy.data.actions["Rider_rideIdle"];bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    if coll:
        ad=rig.animation_data;ad.action=None
        for action in actions:
            track=ad.nla_tracks.new();track.name=action.name
            strip=track.strips.new(action.name,1,action);strip.extrapolation="NOTHING"
        bpy.ops.object.select_all(action="DESELECT")
        for obj in coll.all_objects:obj.select_set(True)
        bpy.context.view_layer.objects.active=rig
        tmp=out/"rider-reference.partial.glb"
        try:
            bpy.ops.export_scene.gltf(filepath=str(tmp),export_format="GLB",use_selection=True,export_yup=True,export_skins=True,export_animations=True,export_animation_mode="NLA_TRACKS",export_force_sampling=True,export_cameras=False,export_lights=False)
            with tmp.open("rb") as f:
                magic,version,size,n,kind=struct.unpack("<5I",f.read(20));doc=json.loads(f.read(n))
            names={x["name"] for x in doc.get("animations",[])}
            assert names=={a.name for a in actions} and doc.get("skins") and magic==0x46546c67
            tmp.replace(glb)
        finally:tmp.unlink(missing_ok=True)
    print("RIDER_ACTIONS_OK",len(actions),str(blend),flush=True)
if __name__=="__main__":main()
