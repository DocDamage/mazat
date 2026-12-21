"""Run in an isolated background Blender session. World origin = piece pivot."""
import struct, argparse, sys, random, math, hashlib, json
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, Matrix

def material(name, color):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.roughness=.91
    return m

def object_for(mesh, name='Solid'):
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob)
    return ob

def demo(arch):
    if not arch:
        bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,1.5))
        ob=bpy.context.object
        ob.scale=(2,.25,3)
    else:
        outline=[(-1,0),(-1,3),(1,3),(1,0),(.65,0)]
        outline.extend((.65*math.cos(i*math.pi/20),1.9+.65*math.sin(i*math.pi/20)) for i in range(21))
        outline.append((-.65,0))
        n=len(outline)
        mesh=bpy.data.meshes.new('Vault')
        faces=[list(range(n)),list(reversed(range(n,2*n)))]
        faces.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
        mesh.from_pydata([(x,y,z) for y in (-.125,.125) for x,z in outline],[],faces)
        ob=object_for(mesh)
    ob.data.materials.append(material('Limestone',(.61,.46,.31)))
    bpy.context.view_layer.update()
    return [ob]

def import_meshes(src):
    if src in ('arch','wall'): return demo(src=='arch')
    path=Path(src).resolve(strict=True)
    if path.suffix.lower()=='.glb': bpy.ops.import_scene.gltf(filepath=str(path))
    elif path.suffix.lower()=='.obj': bpy.ops.wm.obj_import(filepath=str(path))
    else: raise ValueError('Expected static GLB or OBJ')
    if any(o.type=='ARMATURE' for o in bpy.context.scene.objects): raise ValueError('Bake a static pose first')
    return [o for o in bpy.context.scene.objects if o.type=='MESH']

def prepare(ob,cut):
    m=ob.data.copy()
    m.transform(ob.matrix_world)
    bm=bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
    if not bm.faces or any(not v.is_manifold for v in bm.verts) or any(not e.is_manifold for e in bm.edges):
        raise ValueError(f'{ob.name}: open or nonmanifold mesh after seam welding')
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(m)
    bm.free()
    if not m.materials: m.materials.append(material('Outer',(.54,.52,.5)))
    m.materials.append(cut)
    return object_for(m)

def islands(ob):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')
    return list(bpy.context.selected_objects)

def measure(ob):
    bm=bmesh.new()
    bm.from_mesh(ob.data)
    if not bm.faces or any(not e.is_manifold or not e.is_contiguous for e in bm.edges):
        bm.free()
        raise ValueError('Invalid fracture boundary')
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.verts.ensure_lookup_table()
    ref=bm.verts[0].co.copy()
    moment=Vector()
    volume=0.
    for f in bm.faces:
        a,b,c=(v.co-ref for v in f.verts)
        dv=a.dot(b.cross(c))/6
        volume+=dv
        moment+=(a+b+c)*(dv/4)
    bm.free()
    if not math.isfinite(volume) or volume<1e-9: raise ValueError('Degenerate or inverted solid')
    return volume,ref+moment/volume

def remove(ob):
    mesh=ob.data
    bpy.data.objects.remove(ob,do_unlink=True)
    if not mesh.users: bpy.data.meshes.remove(mesh)

def bisect(ob,rng,grain):
    verts=[v.co for v in ob.data.vertices]
    size=ob.dimensions
    axis=max(range(3),key=lambda k:size[k]*rng.uniform(.68,1.32)*(0.14 if k==grain else 1))
    normal=Vector([rng.uniform(-.55,.55) if i!=axis else 1 for i in range(3)])
    if grain is not None: normal[grain]*=.12
    normal.normalize()
    lo,hi=map(lambda f:f(v.dot(normal) for v in verts),(min,max))
    origin=sum(verts,Vector())/len(verts)
    origin+=normal*(lo+(hi-lo)*rng.uniform(.34,.66)-origin.dot(normal))
    span=size.length*4
    bpy.ops.mesh.primitive_cube_add(size=span,location=origin+normal*span/2)
    cutter=bpy.context.object
    cutter.rotation_euler=normal.to_track_quat('Z','Y').to_euler()
    cutter.data.materials.append(ob.data.materials[-1])
    bpy.context.view_layer.update()
    result=[]
    try:
        for op in ('INTERSECT','DIFFERENCE'):
            mod=ob.modifiers.new('Cut','BOOLEAN')
            mod.solver='EXACT'
            mod.operation=op
            mod.object=cutter
            mod.material_mode='TRANSFER'
            try:
                deps=bpy.context.evaluated_depsgraph_get()
                mesh=bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
            finally: ob.modifiers.remove(mod)
            child=object_for(mesh)
            if not mesh.polygons:
                remove(child)
                break
            result.extend(islands(child))
    finally: remove(cutter)
    return result

def optimize(ob,ratio=1.):
    before=measure(ob)[0]
    copy=object_for(ob.data.copy())
    bm=bmesh.new()
    bm.from_mesh(copy.data)
    bm.normal_update()
    bmesh.ops.dissolve_limit(bm,angle_limit=.00015,verts=list(bm.verts),edges=list(bm.edges),
        delimit={'MATERIAL','SEAM','SHARP','UV'},use_dissolve_boundaries=False)
    redundant=[]
    for v in bm.verts:
        if len(v.link_edges)!=2 or any(e.seam or not e.smooth for e in v.link_edges): continue
        a,b=[e.other_vert(v).co-v.co for e in v.link_edges]
        if a.normalized().dot(b.normalized())<-.9999999: redundant.append(v)
    if redundant and not bm.loops.layers.uv:
        bmesh.ops.dissolve_verts(bm,verts=redundant,use_face_split=False)
    bm.to_mesh(copy.data)
    bm.free()
    if ratio<1:
        mod=copy.modifiers.new('Detail budget','DECIMATE')
        mod.ratio=ratio
        deps=bpy.context.evaluated_depsgraph_get()
        reduced=bpy.data.meshes.new_from_object(copy.evaluated_get(deps))
        remove(copy)
        copy=object_for(reduced)
    try:
        valid=abs(measure(copy)[0]/before-1)<(.003 if ratio<1 else .00002)
    except ValueError: valid=False
    if valid and triangles(copy)<triangles(ob):
        ob.data=copy.data
        bpy.data.objects.remove(copy,do_unlink=True)
    else: remove(copy)

def triangles(ob):
    return sum(len(f.vertices)-2 for f in ob.data.polygons)

def split(parts,args):
    rng=random.Random(args.seed)
    initial=sum(measure(o)[0] for o in parts)
    if len(parts)>args.count: raise ValueError('Increase count to cover disconnected shells')
    while len(parts)<args.count:
        parts.sort(key=lambda o:measure(o)[0],reverse=True)
        for attempt in range(24):
            ob=parts[(attempt//6)%len(parts)]
            original=measure(ob)[0]
            children=bisect(ob,rng,2 if args.material=='wood' else None)
            try:
                volumes=[measure(c)[0] for c in children]
                if (2<=len(children)<=args.count-len(parts)+1 and min(volumes)>original*.025
                        and abs(sum(volumes)-original)<original*.0002):
                    parts.remove(ob)
                    remove(ob)
                    parts.extend(children)
                    break
            except ValueError: pass
            for c in children: remove(c)
        else: raise ValueError('Unable to make a valid cut. Check topology or reduce count')
    total=sum(measure(o)[0] for o in parts)
    if abs(total-initial)>initial*.0005: raise ValueError('Volume mismatch')
    return initial,total

def xyz(v): return [v.x,v.z,-v.y]
def save_glb(objects,root):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects: ob.select_set(True)
    path=root/'state.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_format='GLB',export_animations=False)
    data=path.read_bytes()
    if not 28<len(data)<=50000000: raise ValueError('GLB size outside runtime limits')
    digest=hashlib.sha256(data).hexdigest()
    name='states/'+digest+'.glb'
    path.rename(root/name)
    n=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+n])
    count=sum(doc['accessors'][p.get('indices',p['attributes']['POSITION'])]['count']//3
              for node in doc['nodes'] if 'mesh' in node for p in doc['meshes'][node['mesh']]['primitives'])
    return dict(triangles=count,path=name,sha256=digest,bytes=len(data),chunks=[],colliders=[])

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output',type=Path)
    parser.add_argument('--count',type=int,default=12)
    parser.add_argument('--seed',type=int,default=42)
    parser.add_argument('--material',choices=['stone','wood','glass','concrete'],default='stone')
    parser.add_argument('--budget',type=int,default=12000)
    parser.add_argument('--ratio',type=float,default=1.)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if not 0<args.ratio<=1 or not 2<=args.count<=64 or not bpy.app.background or args.output.exists():
        raise ValueError('Use background mode, 2–64 chunks and a new directory')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cut=material('FractureCore',{'wood':(.61,.34,.13),'glass':(.55,.81,.93),
        'stone':(.33,.24,.16),'concrete':(.32,.31,.29)}[args.material])
    sources=import_meshes(args.source)
    if not sources: raise ValueError('No mesh')
    parts=[p for o in sources for p in islands(prepare(o,cut))]
    input_tri=sum(map(triangles,parts))
    for ob in parts: optimize(ob,args.ratio)
    root=args.output
    root.mkdir(parents=True)
    (root/'states').mkdir()
    intact=save_glb(parts,root)
    intact['surfaceCollision']=True
    if intact['triangles']>args.budget: raise ValueError('Intact triangle budget exceeded')
    initial,total=split(parts,args)
    raw=sum(map(triangles,parts))
    for ob in parts: optimize(ob)
    total=sum(measure(o)[0] for o in parts)
    if abs(total/initial-1)>.0005: raise ValueError('Optimized volume mismatch')
    chunks=[]
    for i,ob in enumerate(parts):
        volume,center=measure(ob)
        ob.name=f'MazatShard_{i:03}'
        ob.data.transform(Matrix.Translation(-center))
        ob.location=center
        ob.data.update()
        size=[2*max(abs(xyz(v.co)[k]) for v in ob.data.vertices) for k in range(3)]
        chunks.append(dict(id=ob.name,center=xyz(center),size=size,volume=volume,
                           material=args.material,hull=True))
    bpy.context.view_layer.update()
    fractured=save_glb(parts,root)
    if fractured['triangles']>args.budget: raise ValueError('Fractured triangle budget exceeded')
    fractured['chunks']=chunks
    intact['colliders']=[dict(id=c['id'],center=c['center'],size=c['size']) for c in chunks]
    print('Triangles',input_tri,intact['triangles'],raw,fractured['triangles'])
    report=dict(inputTriangles=input_tri,rawFractureTriangles=raw,budget=args.budget,intact=intact,fractured=fractured,sourceVolume=initial,fragmentVolume=total,seed=args.seed)
    (root/'bake.json').write_text(json.dumps(report,indent=2,allow_nan=False))
    print('MAZAT CUT',len(parts),'volume',initial,total)
main()
