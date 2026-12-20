"""Run with system Python (not bpy): build 5 independent .blend/GLB pairs safely."""
import argparse, concurrent.futures, pathlib, subprocess, sys
SPECIES=("horse","dragon","wolf","griffin","riverdrake")
def main():
    p=argparse.ArgumentParser();p.add_argument("--blender",default="blender");p.add_argument("--out",default="creature-assets");p.add_argument("--species",choices=SPECIES,nargs="+",default=list(SPECIES));p.add_argument("--jobs",type=int,default=1);p.add_argument("--detail",choices=["low","medium","high"],default="medium");p.add_argument("--overwrite",action="store_true");a=p.parse_args()
    if not 1<=a.jobs<=5:raise ValueError("jobs must be 1..5")
    script=pathlib.Path(__file__).resolve().parents[1]/"blender"/"create-creature.py"
    # Also resolve the folder name installed by the kit.
    if not script.exists():script=pathlib.Path(__file__).resolve().parents[1]/"creature-blender"/"create-creature.py"
    def build(s):
        out=pathlib.Path(a.out).resolve()/s;out.mkdir(parents=True,exist_ok=True)
        cmd=[a.blender,"-b","--factory-startup","-t","2","--python-exit-code","1","--python",str(script),"--","--species",s,"--out",str(out),"--detail",a.detail]
        if a.overwrite:cmd.append("--overwrite")
        with (out/"build.log").open("w") as log:subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,check=True)
        print("BUILT",s,flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=a.jobs) as e:list(e.map(build,dict.fromkeys(a.species)))
if __name__=="__main__":main()
