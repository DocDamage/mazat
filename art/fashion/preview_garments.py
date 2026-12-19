"""Render a Mazat character to check garment shape and fit.

  blender -b --factory-startup --python art/fashion/preview_garments.py -- <character.vrm> <out.png> [pose]

Writes one image with four views side by side: front, three-quarter, side and back.
pose is "rest" (default), "relaxed" (arms down) or "stride" (arms down, one leg forward).
"""
import bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
vrm, out = args[:2]
pose = args[2] if len(args) > 2 else "rest"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
bpy.ops.import_scene.vrm(filepath=vrm)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
height = max((rig.matrix_world @ b.head_local).z for b in rig.data.bones)


def turn(name, axis, degrees):
    """Rotate a bone about a world axis through its head."""
    pb = rig.pose.bones.get(name)
    if not pb:
        return
    bpy.context.view_layer.update()
    head = rig.matrix_world @ pb.head
    world = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-head)
    pb.matrix = rig.matrix_world.inverted() @ world @ rig.matrix_world @ pb.matrix
    bpy.context.view_layer.update()


if pose in ("relaxed", "stride"):
    # VRM faces -Y in Blender: the character's left arm points to +X.
    turn("J_Bip_L_UpperArm", "Y", 68)
    turn("J_Bip_R_UpperArm", "Y", -68)
    turn("J_Bip_L_LowerArm", "Z", 12)
    turn("J_Bip_R_LowerArm", "Z", -12)
if pose == "stride":
    turn("J_Bip_L_UpperLeg", "X", 28)
    turn("J_Bip_L_LowerLeg", "X", -24)
    turn("J_Bip_R_UpperLeg", "X", -18)

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
shading = scene.display.shading
shading.light = "STUDIO"
shading.color_type = "TEXTURE"
shading.show_object_outline = True
shading.show_backface_culling = False
scene.render.resolution_x, scene.render.resolution_y = 420, 720
scene.world = bpy.data.worlds.new("World")
scene.world.color = (0.18, 0.19, 0.23)
cam_data = bpy.data.cameras.new("Camera")
cam_data.type = "ORTHO"
cam_data.ortho_scale = height * 1.12
cam = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
target = Vector((0, 0, height * 0.52))
views = {"front": 0, "three-quarter": 35, "side": 90, "back": 180}
frames = []
for name, angle in views.items():
    a = math.radians(angle)
    cam.location = target + Vector((math.sin(a) * 4, -math.cos(a) * 4, 0.2))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    path = out.replace(".png", f"-{name}.png")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    frames.append(path)
images = [bpy.data.images.load(p) for p in frames]
w, h = images[0].size
canvas = np.zeros((h, w * len(images), 4), dtype=np.float32)
for k, img in enumerate(images):
    canvas[:, k * w:(k + 1) * w] = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
sheet = bpy.data.images.new("sheet", w * len(images), h)
sheet.pixels.foreach_set(canvas.ravel())
sheet.filepath_raw = out
sheet.file_format = "PNG"
sheet.save()
for p in frames:
    os.remove(p)
print("PREVIEW", out)
