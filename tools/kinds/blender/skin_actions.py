"""Typed hinge authoring for one staged MAZAT kit at a time."""
bl_info = {"name": "MAZAT structure actions", "blender": (4, 3, 0), "category": "Object", "version": (1, 0, 0)}
import bpy
import json
import uuid
from pathlib import Path
from bpy.props import BoolProperty, EnumProperty, FloatProperty, StringProperty, PointerProperty


class SkinProperties(bpy.types.PropertyGroup):
    enabled: BoolProperty(name="Author hinge")
    prompt: StringProperty(name="Prompt", default="Open or close", maxlen=160)
    trigger: EnumProperty(name="Trigger", items=[(v, v.title(), "") for v in ("RAYCAST", "PROXIMITY", "MANUAL")])
    reach: FloatProperty(name="Metres", min=0.1, max=100, default=2.0)


class MAZAT_OT_assign(bpy.types.Operator):
    bl_idname = "mazat.assign_skin_ids"
    bl_label = "Assign new IDs to selected objects"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        targets = [obj for obj in context.selected_objects if obj.get("mazat")]
        if not targets:
            self.report({"ERROR"}, "Select the imported piece root")
            return {"CANCELLED"}
        for obj in targets:
            obj["mazat_object_id"] = str(uuid.uuid4())
            obj["mazat_interaction_id"] = str(uuid.uuid4())
        return {"FINISHED"}


class MAZAT_PT_skin(bpy.types.Panel):
    bl_label = "MAZAT structure actions"
    bl_idname = "MAZAT_PT_skin"
    bl_space_type = "PROPERTIES"
    bl_region_type = "WINDOW"
    bl_context = "object"

    @classmethod
    def poll(cls, context):
        return bool(context.object and context.object.get("mazat"))

    def draw(self, context):
        props = context.object.mazat_skin
        self.layout.prop(props, "enabled")
        self.layout.prop(props, "prompt")
        self.layout.prop(props, "trigger")
        if props.trigger != "MANUAL":
            self.layout.prop(props, "reach")
        self.layout.label(text=context.object.get("mazat_interaction_id", "ID missing"))
        self.layout.operator("mazat.assign_skin_ids")


def extract(group, manifest):
    if group.get("revision") != manifest["revision"]:
        raise ValueError("Review collection belongs to another revision")
    pieces = {p["exportName"]: p["logical"] for p in manifest["pieces"]}
    hinges = {a["logical"] for a in manifest["actions"] if a["action"] == "toggle"}
    seen_objects, seen_actions, records = set(), set(), []
    for obj in group.all_objects:
        props = obj.mazat_skin
        legacy = obj.get("mazat_interaction_enabled", False)
        if not (props.enabled or legacy):
            continue
        logical = pieces.get(obj.get("mazat", {}).get("pieceId"))
        if logical not in hinges:
            raise ValueError("Expected a mapped door: " + obj.name)
        oid, aid = obj.get("mazat_object_id"), obj.get("mazat_interaction_id")
        if not oid or not aid or oid in seen_objects or aid in seen_actions:
            raise ValueError("Missing or duplicate IDs: " + obj.name)
        seen_objects.add(oid)
        seen_actions.add(aid)
        if props.enabled:
            prompt = props.prompt
            trigger = {"type": props.trigger}
            if props.trigger == "RAYCAST":
                trigger["distance"] = props.reach
            elif props.trigger == "PROXIMITY":
                trigger["radius"] = props.reach
        else:
            if obj.get("mazat_interaction_type") != "DOOR":
                raise ValueError("Only legacy door bindings can convert automatically")
            for key in ("actions", "transitions", "states"):
                if json.loads(obj.get("mazat_interaction_" + key, "[]")):
                    raise ValueError("Review legacy state machine before conversion")
            prompt = obj["mazat_interaction_prompt"]
            trigger = json.loads(obj["mazat_interaction_trigger"])
        records.append({"id": aid, "object": oid, "logical": logical, "prompt": prompt,
                        "trigger": trigger, "initial": "closed", "states": ["closed", "open"],
                        "actions": [{"id": "swing", "kind": "toggle"}],
                        "transitions": [{"from": a, "to": b, "input": "use", "action": "swing"}
                                        for a, b in [("closed", "open"), ("open", "closed")]]})
    if not records:
        raise ValueError("Enable at least one mapped hinge")
    return {"version": 2, "revision": manifest["revision"], "records": sorted(records, key=lambda r: r["id"])}


def write_draft(collection, kit, output):
    binding = json.loads((Path(kit) / "skin-binding.json").read_text(encoding="utf8"))
    data = extract(bpy.data.collections[collection], binding)
    with Path(output).open("x", encoding="utf8") as handle:
        json.dump(data, handle, indent=2)


classes = (SkinProperties, MAZAT_OT_assign, MAZAT_PT_skin)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)
    bpy.types.Object.mazat_skin = PointerProperty(type=SkinProperties)


def unregister():
    del bpy.types.Object.mazat_skin
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
