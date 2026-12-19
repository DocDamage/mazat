"""Render the catalog thumbnails of the scripted garments (public/library/pieces/<id>.webp).

  blender -b --factory-startup --python art/fashion/render_thumbnails.py -- <jobs.json>

make.mjs writes jobs.json: a list of {"id", "vrm", "prefix"}, where vrm is a character wearing the
garment and prefix starts the names of the garment's materials. Each garment is cut out of that
character, shown alone from the front in EEVEE with the VRM add-on's MToon materials, at 220 x 220 on
a transparent background like the other pieces.
"""
import bpy, json, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "public", "library", "pieces")
with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as f:
    jobs = json.load(f)

for job in jobs:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
    bpy.ops.import_scene.vrm(filepath=os.path.abspath(job["vrm"]))
    scene = bpy.context.scene
    for o in scene.objects:
        if o.type == "ARMATURE" and o.animation_data:
            o.animation_data.action = None
            for pb in o.pose.bones:
                pb.matrix_basis.identity()
    body = next(o for o in scene.objects if o.type == "MESH" and o.name == "Body")
    for o in [o for o in scene.objects if o.type == "MESH" and o != body]:
        bpy.data.objects.remove(o)
    # Keep only this garment's faces, posed by the armature.
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    keep = {i for i, m in enumerate(body.data.materials) if m and m.name.startswith(job["prefix"])}
    if not keep:
        raise RuntimeError("No materials start with " + job["prefix"])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for poly in body.data.polygons:
        poly.select = poly.material_index not in keep
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.delete(type="FACE")
    bpy.ops.object.mode_set(mode="OBJECT")

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 220
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.8, 0.8, 0.82)
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(20))
    scene.collection.objects.link(sun)

    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = body.evaluated_get(depsgraph).to_mesh()
    points = [body.matrix_world @ v.co for v in mesh.vertices]
    lo = Vector([min(p[i] for p in points) for i in range(3)])
    hi = Vector([max(p[i] for p in points) for i in range(3)])
    centre = (lo + hi) / 2
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 1.08
    # Glance from slightly to the side so the front reads in depth.
    angle = math.radians(-15)
    cam.location = centre + Vector((math.sin(angle) * 4, -math.cos(angle) * 4, 0.2))
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, job["id"] + ".webp")
    bpy.ops.render.render(write_still=True)
    print("THUMBNAIL", scene.render.filepath)
