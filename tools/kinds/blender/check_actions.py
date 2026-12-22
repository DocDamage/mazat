"""Run on the generated comparison file with the fixture project as last argument."""
import bpy
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import skin_actions as actions
actions.register()
root = Path(sys.argv[-1])
folder = root / "models" / "colonial"
binding = json.loads((folder / "skin-binding.json").read_text())
group = bpy.data.collections["MAZAT_house_93_colonial"]
bpy.context.window.scene = bpy.data.scenes["MAZAT Review"]
door = next(o for o in group.objects if o.get("mazat", {}).get("pieceId", "").endswith("_door"))
bpy.ops.object.select_all(action="DESELECT")
door.select_set(True)
bpy.context.view_layer.objects.active = door
assert "FINISHED" in bpy.ops.mazat.assign_skin_ids()
door.mazat_skin.enabled = True
before = actions.extract(group, binding)
assert actions.extract(group, binding) == before
copy = door.copy()
group.objects.link(copy)
try:
    actions.extract(group, binding)
except ValueError as exc:
    assert "duplicate" in str(exc)
else:
    raise RuntimeError("Accepted duplicate ID")
bpy.data.objects.remove(copy, do_unlink=True)
actions.write_draft(group.name, folder, root / "draft.json")
actions.unregister()
print("MAZAT BLENDER ACTIONS VERIFIED")
