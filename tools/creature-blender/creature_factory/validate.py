"""Build-time geometry, rig, skin and glTF contract gates."""
import json,struct,math
def validate_rig(r,mesh):
    assert len(r.obj.data.bones)==len(r.defs)
    mesh.data.calc_loop_triangles()
    for v in mesh.data.vertices:
        w=[g.weight for g in v.groups]
        if not w or len(w)>4 or abs(sum(w)-1)>1e-4 or any(not math.isfinite(x) for x in v.co):raise ValueError("Invalid skin vertex "+str(v.index))
    assert mesh.data.uv_layers
    for leg in r.legs:
        for child,parent in [(leg["lower"],leg["upper"]),(leg["end"],leg["lower"])]:
            if r.obj.data.bones[child].parent.name!=parent:raise ValueError("Broken leg chain")
    return {"vertices":len(mesh.data.vertices),"triangles":len(mesh.data.loop_triangles),"bones":len(r.defs),"materials":len(mesh.data.materials),"sockets":len(r.sockets)}
def validate_glb(path,manifest):
    with open(path,"rb") as f:
        magic,version,length,n,kind=struct.unpack("<5I",f.read(20));doc=json.loads(f.read(n))
    if magic!=0x46546c67 or version!=2 or kind!=0x4e4f534a or length!=path.stat().st_size:raise ValueError("Invalid GLB")
    if not doc.get("skins"):raise ValueError("Missing skin")
    nodes=[n.get("name") for n in doc["nodes"]]
    for s in manifest["sockets"].values():
        if nodes.count(s["node"])!=1:raise ValueError("Missing socket "+s["node"])
    for leg in manifest["legs"]:
        for k in ["upper","lower","end"]:
            if nodes.count(leg[k])!=1:raise ValueError("Missing leg bone "+leg[k])
    animations=[a["name"] for a in doc.get("animations",[])]
    for name,clip in manifest["clips"].items():
        if animations.count(clip["name"])!=1:raise ValueError("Missing/duplicate animation "+name)
    for a in doc["animations"]:
        if not a["channels"]:raise ValueError("Empty clip "+a["name"])
        if not any(c["target"]["path"]=="rotation" for c in a["channels"]):raise ValueError("Missing rotation "+a["name"])
    if any(b.get("uri") for b in doc.get("buffers",[])+doc.get("images",[])):raise ValueError("External files")
    return {"glbBytes":length,"animations":len(animations),"skins":len(doc["skins"]),"nodes":len(nodes)}
