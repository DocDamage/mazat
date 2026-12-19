"""Render a wing style on a Mazat character to check its shape, fit and flight modes.

  blender -b --factory-startup --python art/wings/preview_wings.py -- <character.vrm> <style> <out.png> [mode] [seconds]

The character should be an export of Mazat's female starter before or after Sculpt (both share the
upper-chest joint the wings are authored around). Writes one image with four views side by side:
back, three-quarter back, front and side.
"""
import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index("--") + 1:]
vrm, style, out = args[:3]
mode = args[3] if len(args) > 3 else None
seconds = float(args[4]) if len(args) > 4 else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
bpy.ops.import_scene.vrm(filepath=vrm)
body = next(o for o in bpy.data.objects if o.type == "ARMATURE")
chest = body.matrix_world @ body.data.bones["J_Bip_C_UpperChest"].head_local

with bpy.data.libraries.load(os.path.join(HERE, "wings.blend"), link=False) as (src, dst):
    dst.objects = [n for n in src.objects if n.startswith("Wings ")]
    dst.images = [n for n in src.images if n.startswith(f"wing-{style}")]
    dst.actions = list(src.actions)
arm = next(o for o in dst.objects if o.type == "ARMATURE" and o.get("mazat_style") == style)
mesh = next(o for o in dst.objects if o.type == "MESH" and o.get("mazat_style") == style)
for o in (arm, mesh):
    bpy.context.scene.collection.objects.link(o)
arm.location = chest
# Show the default palette: swap the channel paint for its baked preview.
preview = bpy.data.images[f"wing-{style}-preview"]
for node in mesh.active_material.node_tree.nodes:
    if node.type == "TEX_IMAGE":
        node.image = preview
if mode:
    action = next(a for a in bpy.data.actions if a.get("mazat_style") == style and a.get("mazat_mode") == mode)
    arm.animation_data_create()
    arm.animation_data.action = action
    if action.slots:
        arm.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(1 + int(round(seconds * 30)))

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
shading = scene.display.shading
shading.light = "STUDIO"
shading.color_type = "TEXTURE"
shading.show_object_outline = True
shading.show_backface_culling = False
scene.display.shading.show_shadows = False
scene.render.resolution_x, scene.render.resolution_y = 480, 640
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new("World")
scene.world.color = (0.18, 0.19, 0.23)

cam_data = bpy.data.cameras.new("Camera")
cam_data.type = "ORTHO"
cam_data.ortho_scale = float(os.environ.get("WING_ZOOM", "2.1"))
cam = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
target = Vector((0, 0, float(os.environ.get("WING_TARGET", "0.95"))))
views = {"back": 0, "three-quarter": 35, "front": 180, "side": 90}
frames = []
for name, angle in views.items():
    a = math.radians(angle)
    cam.location = target + Vector((math.sin(a) * 4, math.cos(a) * 4, 0.25))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    path = out.replace(".png", f"-{name}.png")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    frames.append(path)

# Stitch the four views into one image.
images = [bpy.data.images.load(p) for p in frames]
w, h = images[0].size
sheet = bpy.data.images.new("sheet", w * len(images), h)
import numpy as np
canvas = np.zeros((h, w * len(images), 4), dtype=np.float32)
for k, img in enumerate(images):
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    canvas[:, k * w:(k + 1) * w] = px
sheet.pixels.foreach_set(canvas.ravel())
sheet.filepath_raw = out
sheet.file_format = "PNG"
sheet.save()
for p in frames:
    os.remove(p)
print("PREVIEW", out)
