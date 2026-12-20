"""Build a real articulated creature, editable actions, manifest and animated GLB.
blender -b --factory-startup --python create-creature.py -- --species horse --out ./assets
"""
import argparse,json,pathlib,sys,struct,time,os
import bpy
HERE=pathlib.Path(__file__).resolve().parent;sys.path.insert(0,str(HERE))
from creature_factory.species import SPECIES
from creature_factory.rigging import Rig
from creature_factory.geometry import MeshBuilder
from creature_factory.anatomy import palette,skin_body
from creature_factory.limbs import skin_limbs,skin_tail,details,saddle
from creature_factory.wings import skin_wings,fins
from creature_factory.actions import bake_actions
from creature_factory.motion import Motion, GAITS
from creature_factory.validate import validate_rig,validate_glb

def main():
    p=argparse.ArgumentParser();p.add_argument("--species",choices=SPECIES,required=True);p.add_argument("--out",required=True)
    p.add_argument("--detail",choices=["low","medium","high"],default="medium");p.add_argument("--overwrite",action="store_true")
    p.add_argument("--sample-step",type=int,choices=[1,2,3,4],default=2);a=p.parse_args(sys.argv[sys.argv.index("--")+1:])
    s=SPECIES[a.species];out=pathlib.Path(a.out).resolve();out.mkdir(parents=True,exist_ok=True)
    paths={ext:out/(s.id+ext) for ext in [".blend",".glb",".creature.json",".report.json"]}
    if not a.overwrite and any(p.exists() for p in paths.values()):raise FileExistsError("Existing output: use a new directory or --overwrite")
    if bpy.data.collections.get("MAZAT_"+s.id):raise ValueError("Creature collection already exists; start from a fresh Blender process")
    scene=bpy.context.scene;scene.unit_settings.system="METRIC";scene.unit_settings.scale_length=1;scene.render.fps=30
    col=bpy.data.collections.new("MAZAT_"+s.id);scene.collection.children.link(col)
    bpy.ops.object.select_all(action="DESELECT")
    r=Rig(s,col).build();n={"low":12,"medium":18,"high":24}[a.detail]
    b=MeshBuilder(s.id+"_Skin",col,r.obj,palette(s))
    skin_body(b,r,n);skin_limbs(b,r,n);skin_tail(b,r,n);details(b,r);saddle(b,r,n);skin_wings(b,r,n);fins(b,r)
    mesh=b.finish();stats=validate_rig(r,mesh)
    print("BAKING",s.id,flush=True);start=time.monotonic();clips=bake_actions(r,sample_step=a.sample_step)
    manifest={"version":1,"id":s.id,"name":s.name,"capabilities":{"ground":True,"flight":s.wings,"swim":s.swim,"mount":s.mount},
      "config":{"walkSpeed":s.walk,"runSpeed":s.run,"flightSpeed":s.flight,"swimSpeed":s.swim_speed,"acceleration":7.0,
                "turnSpeed":1.65,"radius":s.width*.65,"maxRiderMass":180 if s.mount else 10,"stallSpeed":s.flight*.24,"takeoffSpeed":s.flight*.34,"hover":False},
      "sockets":r.sockets,"legs":[{k:v for k,v in leg.items() if k!="rest"}|{"phase":leg["phase"]%1,"duty":.65} for leg in r.legs],
      "gaits":{name:{"duty":duty,"cycleDistance":abs(stride)*s.height*.52/duty,"phases":{leg["id"]:phases[i] for i,leg in enumerate(r.legs)}} for name,(duty,stride,phases) in GAITS.items()},"clips":clips,"license":{"author":"MAZAT procedural creature factory (original generated geometry and motion)","license":"CC0-1.0","source":"Generated locally by create-creature.py; no third-party meshes or textures"},
      "authoring":{"rig":r.obj.name,"collection":col.name,"units":"meters","up":"+Y","forward":"+Z","detail":a.detail,
                   "height":s.height,"bodyLength":s.length,"width":s.width,"animationSampleStep":a.sample_step}}
    print("ACTIONS",len(clips),"seconds",round(time.monotonic()-start,2),flush=True)
    # Save editable action library with idle selected, no NLA export mutations.
    bpy.context.view_layer.objects.active=r.obj;r.obj.select_set(True);scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(paths[".blend"]))
    # Every action gets an independently named NLA track for export.
    ad=r.obj.animation_data;ad.action=None
    for name in clips:
        action=bpy.data.actions[name];track=ad.nla_tracks.new();track.name=name
        strip=track.strips.new(name,int(action.frame_range[0]),action);strip.extrapolation="NOTHING"
    bpy.ops.object.select_all(action="DESELECT")
    for o in col.all_objects:o.select_set(True)
    temp=paths[".glb"].with_suffix(".partial.glb")
    try:
        result=bpy.ops.export_scene.gltf(filepath=str(temp),export_format="GLB",use_selection=True,
                 export_yup=True,export_skins=True,export_animations=True,export_animation_mode="NLA_TRACKS",
                 export_force_sampling=True,export_cameras=False,export_lights=False,export_apply=False)
        if "FINISHED" not in result:raise RuntimeError(str(result))
        stats.update(validate_glb(temp,manifest))
        os.replace(temp,paths[".glb"])
    finally:temp.unlink(missing_ok=True)
    paths[".creature.json"].write_text(json.dumps(manifest,indent=2),encoding="utf8")
    paths[".report.json"].write_text(json.dumps(stats|{"species":s.id,"elapsedSeconds":round(time.monotonic()-start,2)},indent=2))
    print("CREATURE_BUILD_OK",s.id,json.dumps(stats),flush=True)
if __name__=="__main__":main()
