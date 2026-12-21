"""Import any delivered MAZAT wall variant, preserving actual geometry/materials.
Usage: blender -b --python import_wall.py -- PATH/current.glb OUTPUT.blend
Never bakes fracture. Runtime uses generated closed meshes and support JSON.
"""
import bpy
import sys
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
if len(args)!=2:raise SystemExit('Expected input GLB and a new output BLEND')
source,dest=map(Path,args)
if not source.is_file() or dest.exists():raise SystemExit('Source missing or output exists')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source.resolve()))
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene.unit_settings.scale_length=1.0
triangles=sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')
bpy.ops.wm.save_as_mainfile(filepath=str(dest.resolve()))
print(f'Imported {source.name}: {triangles} triangles')
