"""Create an editable 24-style swatch gallery from the actual supplied GLBs.
blender -b --python build_gallery.py -- WALL_LIBRARY NEW_OUTPUT_DIRECTORY
"""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
if len(args)!=2:raise SystemExit('Expected wall library and new output directory')
root,out=map(lambda p:Path(p).resolve(),args);out.mkdir(exist_ok=False)
rows=[r for r in json.loads((root/'index.json').read_text())['assets'] if r['size']=='standard' and r['form']=='solid']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.unit_settings.system='METRIC'
labelmat=bpy.data.materials.new('Gallery labels');labelmat.diffuse_color=(.84,.87,.9,1)
for i,r in enumerate(rows):
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(root/r['id']/'current.glb'))
    objects=set(bpy.data.objects)-before
    group=bpy.data.collections.new(r['id']);scene.collection.children.link(group)
    x=(i%3-1)*4.35;z=(7-i//3)*3.65
    for obj in objects:
        if obj.parent not in objects:obj.location+=Vector((x,0,z))
        for c in list(obj.users_collection):c.objects.unlink(obj)
        group.objects.link(obj)
        if obj.type=='MESH':
            for m in obj.data.materials:
                if m and m.use_nodes:
                    bsdf=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
                    if bsdf:m.diffuse_color=bsdf.inputs['Base Color'].default_value
    font=bpy.data.curves.new(r['id'],'FONT');font.body=r['label'].split(' / ')[0];font.size=.20;font.align_x='CENTER'
    text=bpy.data.objects.new('Label: '+r['id'],font);group.objects.link(text);text.location=(x,-.44,z-.25);text.rotation_euler=(1.57079632679,0,0);font.materials.append(labelmat)
camera_data=bpy.data.cameras.new('Gallery Camera');camera=bpy.data.objects.new('Gallery Camera',camera_data);scene.collection.objects.link(camera)
camera.location=(7,-60,15.75);target=Vector((0,0,14.2));camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
camera_data.type='ORTHO';camera_data.ortho_scale=30.8;scene.camera=camera
scene.render.engine='BLENDER_WORKBENCH';scene.render.resolution_x=1600;scene.render.resolution_y=3200;scene.render.resolution_percentage=100
sh=scene.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.background_type='WORLD'
scene.world=bpy.data.worlds.new('Gallery background');scene.world.color=(.035,.045,.055);scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(out/'Wall_Style_Gallery.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Wall_Style_Gallery.blend'))
bpy.ops.render.render(write_still=True)
print('Gallery assembled',len(rows),'actual wall variants')
