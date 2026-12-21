"""Editable Blender gallery from real shipped GLBs. No fracture baking.
blender -b --python build_gallery.py -- GENERATED_CONSTRUCTION NEW_GALLERY
"""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector
root,out=map(lambda p:Path(p).resolve(),sys.argv[sys.argv.index('--')+1:]);out.mkdir()
index=json.loads((root/'index.json').read_text())['assets']
ids=['curved_wall','t_junction_wall','skylight','roof_hatch','rebar_cage','distribution_transformer',
     'revolving_door','automatic_door','kitchen_suite','office_suite','electrical_panel','storage_tank',
     'roller_conveyor','streetlight','traffic_signal','fire_hydrant','hanging_cable','rubble_pile','house','factory']
count=0
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.unit_settings.system='METRIC'
label=bpy.data.materials.new('Labels');label.diffuse_color=(.9,.9,.9,1)
for i,name in enumerate(ids):
    row=next(r for r in index if r['type']==name and r['style']=='modern' and r['size']=='standard')
    before=set(bpy.data.objects)
    directory=root/row['id']
    paths=json.loads((directory/'regions.json').read_text())['regions'] if (directory/'regions.json').exists() else [{'path':'.'}]
    for region in paths:
        bpy.ops.import_scene.gltf(filepath=str(directory/region['path']/'current.glb'))
        count+=1
    objects=set(bpy.data.objects)-before
    group=bpy.data.collections.new(row['id']);scene.collection.children.link(group)
    # All imported objects retain source transforms and scale; move root objects only.
    x=(i%6-2.5)*5.8;y=(1-i//6)*6 if i<18 else 18
    if i>=18:x=(-8,8)[i-18]
    for obj in objects:
        if obj.parent not in objects:obj.location+=Vector((x,y,0))
        for c in list(obj.users_collection):c.objects.unlink(obj)
        group.objects.link(obj)
        if obj.type=='MESH':
            for m in obj.data.materials:
                if m and m.use_nodes:
                    node=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
                    if node:m.diffuse_color=node.inputs['Base Color'].default_value
    font=bpy.data.curves.new(row['id'],'FONT');font.body=name.replace('_',' ').title();font.size=.33 if i<18 else .55;font.align_x='CENTER'
    text=bpy.data.objects.new('Label '+name,font);group.objects.link(text);text.location=(x,y-(2.35 if i<18 else 5.5),.05);font.materials.append(label)
camera_data=bpy.data.cameras.new('Camera');camera=bpy.data.objects.new('Camera',camera_data);scene.collection.objects.link(camera);camera.location=(10,-30,28);camera.rotation_euler=(-camera.location).to_track_quat('-Z','Y').to_euler();camera_data.type='ORTHO';camera_data.ortho_scale=43;scene.camera=camera
scene.view_settings.view_transform='Standard';scene.view_settings.exposure=0.65
scene.render.engine='BLENDER_WORKBENCH';scene.render.resolution_x=2000;scene.render.resolution_y=1200;scene.render.resolution_percentage=100
sh=scene.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.background_type='WORLD'
scene.world=bpy.data.worlds.new('Gallery background');scene.world.color=(.055,.065,.075);scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(out/'Construction_Gallery.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Construction_Gallery.blend'))
building_groups=[c for c in scene.collection.children if c.name.startswith(('house-','factory-'))]
for c in building_groups:c.hide_render=True
bpy.ops.render.render(write_still=True)
for c in scene.collection.children:c.hide_render=c not in building_groups
camera.location=(9,-10,24);target=Vector((0,19,1.8));camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera_data.ortho_scale=38
scene.render.filepath=str(out/'Building_Gallery.png');bpy.ops.render.render(write_still=True)
for c in building_groups:
    for obj in c.objects:
        if obj.type!='MESH':continue
        node=obj;names=''
        while node is not None:
            names+=' '+node.name.lower();node=node.parent
        # Reveal the ground floor through the roof, upper floor and near facade.
        if any(t in names for t in ['roof','rear','fascia','ridge','_deck','_landing','_start','f1_']):obj.hide_render=True
camera.location=(5,1,34);camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(out/'Building_Interior_Cutaway.png');bpy.ops.render.render(write_still=True)
print('Imported',count,'actual GLBs, triangles',sum(len(o.data.polygons) for o in scene.objects if o.type=='MESH'))
