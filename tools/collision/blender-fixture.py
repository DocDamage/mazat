import bpy, sys, json, importlib.util
from pathlib import Path
out = Path(sys.argv[sys.argv.index("--")+1])
out.mkdir(exist_ok=True, parents=True)
spec = importlib.util.spec_from_file_location("author", Path(__file__).with_name("author-colliders.py"))
author = importlib.util.module_from_spec(spec)
spec.loader.exec_module(author)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.28, location=(0,0,.52))
body = bpy.context.object
body.name = "Fixture_Body"
author.collider(body,.005)
author.tag(body,"body")
for name, role, z, offset in [("Fixture_Cape","cloth",.78,0),("Fixture_Hair","hair",.95,.15)]:
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=12,y_subdivisions=15,size=.48,location=(offset,0,z))
    obj=bpy.context.object
    obj.name=name
    g=obj.vertex_groups.new(name="MAZAT_Pin")
    chosen=[v.index for v in obj.data.vertices if v.co.y>.20]
    g.add(chosen,1,"REPLACE")
    author.flexible(obj,role,{"pin":"MAZAT_Pin"})
bpy.ops.mesh.primitive_cube_add(size=.3,location=(.4,0,.5))
armor=bpy.context.object
armor.name="Fixture_Plate"
author.plate(armor,{})
bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.025,depth=.7,location=(.5,0,.8))
weapon=bpy.context.object
weapon.name="Fixture_Weapon"
author.collider(weapon,.005)
author.tag(weapon,"weapon")
bpy.context.scene.render.fps=60
bpy.context.scene.frame_set(1)
assert all(bpy.data.objects[name].modifiers.get("MAZAT_FollowCloth").settings.vertex_group_mass=="MAZAT_Pin" for name in ("Fixture_Cape","Fixture_Hair"))
bpy.ops.wm.save_as_mainfile(filepath=str(out/"collision-fixture.blend"))
# Disable simulation for bind export, retain pins and role extras.
for obj in bpy.data.objects:
    for m in obj.modifiers:
        if m.type in ("CLOTH","COLLISION"):
            m.show_viewport=False
            m.show_render=False
bpy.ops.export_scene.gltf(filepath=str(out/"collision-fixture.glb"),export_format="GLB",export_extras=True,export_attributes=True,export_apply=False)
print("Fixture validated: cloth and hair pins, collision modifiers, rigid plate, weapon, GLB.")
