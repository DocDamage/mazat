"""Render the wing trait thumbnails (public/library/pieces/wings-<style>.webp).

  node art/wings/compose_previews.mjs exports/wing-previews
  blender -b --factory-startup --python art/wings/render_thumbnails.py -- exports/wing-previews

Each VRM is rendered from behind in EEVEE with the VRM add-on's MToon materials, at 288 x 288 on a
transparent background like the other trait thumbnails.
"""
import bpy, glob, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "public", "library", "pieces")
folder = sys.argv[sys.argv.index("--") + 1]

for path in sorted(glob.glob(os.path.join(folder, "wings-*.vrm"))):
    name = os.path.splitext(os.path.basename(path))[0]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
    bpy.ops.import_scene.vrm(filepath=os.path.abspath(path))
    scene = bpy.context.scene
    # The importer applies the first glTF clip. Show the bound rest pose.
    for o in scene.objects:
        if o.type == "ARMATURE" and o.animation_data:
            o.animation_data.action = None
            for pb in o.pose.bones:
                pb.matrix_basis.identity()
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 288
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.8, 0.8, 0.82)
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(200))
    scene.collection.objects.link(sun)
    wings = next(o for o in scene.objects if o.type == "MESH" and "Wings" in o.name)
    corners = [wings.matrix_world @ Vector(c) for c in wings.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    centre = (lo + hi) / 2
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 1.08
    angle = math.radians(20)
    cam.location = centre + Vector((math.sin(angle) * 4, math.cos(angle) * 4, 0.3))
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, name + ".webp")
    bpy.ops.render.render(write_still=True)
    print("THUMBNAIL", scene.render.filepath)
