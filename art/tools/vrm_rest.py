"""Record a Mazat VRM's rest-pose bone directions for the retargeter.

Run inside Blender 5.3 with the VRM add-on enabled:
  blender -b --factory-startup --python art/tools/vrm_rest.py -- <character.vrm> art/tools/vrm-rest.json

Directions are in Blender space (Z up, the model faces -Y). Each humanoid bone points at the
joint named in retarget_ue5.child_of; distal finger joints and the head have no entry.
"""
import bpy, json, re, sys

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.vrm")
bpy.ops.import_scene.vrm(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
human = arm.data.vrm_addon_extension.vrm1.humanoid.human_bones


def head(name):
    bone = getattr(human, re.sub(r"(?<!^)([A-Z])", r"_\1", name).lower()).node.bone_name
    return arm.matrix_world @ arm.data.bones[bone].head_local


CHILD = {"hips": "spine", "spine": "chest", "chest": "upperChest", "upperChest": "neck", "neck": "head"}
for side in ("left", "right"):
    CHILD.update({
        f"{side}Shoulder": f"{side}UpperArm", f"{side}UpperArm": f"{side}LowerArm",
        f"{side}LowerArm": f"{side}Hand", f"{side}Hand": f"{side}MiddleProximal",
        f"{side}UpperLeg": f"{side}LowerLeg", f"{side}LowerLeg": f"{side}Foot", f"{side}Foot": f"{side}Toes",
        f"{side}ThumbMetacarpal": f"{side}ThumbProximal", f"{side}ThumbProximal": f"{side}ThumbDistal",
    })
    for f in ("Index", "Middle", "Ring", "Little"):
        CHILD[f"{side}{f}Proximal"] = f"{side}{f}Intermediate"
        CHILD[f"{side}{f}Intermediate"] = f"{side}{f}Distal"

directions = {k: list((head(v) - head(k)).normalized()) for k, v in CHILD.items()}
palms = {side: list((head(side + "IndexProximal") - head(side + "LittleProximal")).normalized())
         for side in ("left", "right")}
json.dump({"source": src.replace("\\", "/").split("/")[-1], "directions": directions, "palms": palms},
          open(out, "w"), indent=1)
print("REST", len(directions), "bones;", "left thumb", [round(x, 3) for x in directions["leftThumbProximal"]],
      "left palm", [round(x, 3) for x in palms["left"]], "spine", [round(x, 3) for x in directions["spine"]])
