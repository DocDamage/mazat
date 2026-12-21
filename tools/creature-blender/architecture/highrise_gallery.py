"""Build editable meter-scale examples. Each storey and lift are separate collections.
blender -b -t 4 --python highrise_gallery.py -- GENERATED_CONSTRUCTION NEW_GALLERY
"""
import bpy,json,sys,math
from mathutils import Vector
from pathlib import Path
root,out=map(lambda p:Path(p).resolve(),sys.argv[sys.argv.index('--')+1:])
out.mkdir()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.world=bpy.data.worlds.new('Charcoal')
scene.world.color=(.046,.053,.068)
examples=[('apartment',10),('hotel',12),('hospital',15),('tower',20)]
offsets=[-30,-10,10,30]
camera=bpy.data.objects.new('Architecture overview',bpy.data.cameras.new('Overview'))
scene.collection.objects.link(camera)
camera.data.type='ORTHO'
camera.data.ortho_scale=101
view=Vector((.36,-1,.31)).normalized()
center=Vector((0,0,27))
camera.location=center+view*150
camera.rotation_euler=(-view).to_track_quat('-Z','Y').to_euler()
scene.camera=camera
labels=bpy.data.collections.new('Captions')
scene.collection.children.link(labels)
ink=bpy.data.materials.new('Ivory')
ink.diffuse_color=(.95,.92,.72,1)
total=0
index=json.loads((root/'index.json').read_text())['assets']
for x,(name,floors) in zip(offsets,examples):
    asset=name+'-modern-standard-'+str(floors)+'f'
    data=root/asset
    collection=bpy.data.collections.new(asset)
    scene.collection.children.link(collection)
    parts=json.loads((data/'regions.json').read_text())['regions']
    assert len(parts)==floors+1
    for i,part in enumerate(parts):
        section=bpy.data.collections.new(('%s %02d'%(name,i+1)) if i<floors else name+' lift')
        collection.children.link(section)
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(data/part['path']/'current.glb'))
        added=set(bpy.data.objects)-before
        assert added
        for obj in added:
            if obj.parent not in added:obj.location+=Vector((x,x*.36,0))
            for prior in list(obj.users_collection):prior.objects.unlink(obj)
            section.objects.link(obj)
            if obj.type!='MESH':continue
            total+=len(obj.data.polygons)
            for m in obj.data.materials:
                if not m or not m.use_nodes:continue
                node=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
                if node:m.diffuse_color=node.inputs['Base Color'].default_value
    letters=bpy.data.curves.new(name,'FONT')
    letters.body=name.title()+'  /  '+str(floors)+'F'
    letters.size=1.22
    letters.align_x='CENTER'
    label=bpy.data.objects.new('Caption '+name,letters)
    labels.objects.link(label)
    label.location=Vector((x,x*.36,-4.8))+view*10
    label.rotation_euler=camera.rotation_euler
    letters.materials.append(ink)
    print('Imported',asset,'sections',len(parts),flush=True)
scene.render.engine='BLENDER_WORKBENCH'
scene.render.resolution_x=2200
scene.render.resolution_y=1600
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='Standard'
scene.view_settings.exposure=.65
s=scene.display.shading
s.light='STUDIO'
s.color_type='MATERIAL'
s.show_shadows=True
s.show_cavity=True
s.cavity_type='BOTH'
s.background_type='WORLD'
scene.render.filepath=str(out/'High_Rise_Gallery.png')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_distance=85
            area.spaces.active.region_3d.view_location=center
            area.spaces.active.shading.color_type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'High_Rise_Gallery.blend'),compress=True)
bpy.ops.render.render(write_still=True)
print('Imported all four towers. Mesh triangles',total)
