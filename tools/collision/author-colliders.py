"""Non-destructive Blender authoring: run on source blend, save NEW output.
blender -b source.blend --python author-colliders.py -- config.json output.blend
"""
import bpy, json, sys
from pathlib import Path

def tag(obj, role, **kwargs):
    obj["mazatCollision"] = {"role": role, **kwargs}

def collider(obj, thickness):
    mod = obj.modifiers.get("MAZAT_Collision") or obj.modifiers.new("MAZAT_Collision", "COLLISION")
    obj.collision.thickness_outer = thickness
    obj.collision.thickness_inner = thickness
    obj.collision.damping_factor = .35
    obj.collision.cloth_friction = 8
    return mod

def pin_attribute(obj, group):
    vg = obj.vertex_groups.get(group)
    if vg is None:
        raise ValueError(f"{obj.name}: author {group} root/waist pin group first")
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    attr = obj.data.attributes.get("_MAZAT_PIN") or obj.data.attributes.new("_MAZAT_PIN", "FLOAT", "POINT")
    for vert in obj.data.vertices:
        weight = next((g.weight for g in vert.groups if g.group == vg.index), 0)
        attr.data[vert.index].value = weight
    if not any(d.value > .5 for d in attr.data):
        raise ValueError(f"{obj.name}: empty pin group")
    return vg.name

def flexible(obj, role, row):
    pin = pin_attribute(obj, row.get("pin", "MAZAT_Pin"))
    thickness = float(row.get("margin", .004 if role == "hair" else .006))
    mod = obj.modifiers.get("MAZAT_FollowCloth") or obj.modifiers.new("MAZAT_FollowCloth", "CLOTH")
    s, c = mod.settings, mod.collision_settings
    s.quality = 8
    s.vertex_group_mass = pin
    s.mass = .08 if role == "hair" else .22
    s.tension_stiffness = 28 if role == "hair" else 35
    s.compression_stiffness = 25
    s.shear_stiffness = 18
    s.bending_stiffness = .3 if role == "hair" else .8
    s.air_damping = 3
    c.use_collision = True
    c.use_self_collision = True
    c.distance_min = thickness
    c.self_distance_min = thickness * .65
    c.collision_quality = 6
    tag(obj, role, margin=thickness, layer=int(row.get("layer", 0)))
    # glTF has no standard cloth modifier runtime. Export bind geometry with
    # authored pin attribute, not one arbitrarily simulated frame.
    return mod

def plate(obj, row):
    arm = next((m.object for m in obj.modifiers if m.type == "ARMATURE"), None)
    bone = row.get("rigidBone")
    if bone:
        if not arm or bone not in arm.data.bones:
            raise ValueError(f"{obj.name}: explicit rigidBone not on existing rig")
        # Explicitly authorized in copied authoring scene only. One plate per
        # mesh; no automatic reweighting entire multi-part armor sets.
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        for group in list(obj.vertex_groups):
            if group.name in arm.data.bones:
                obj.vertex_groups.remove(group)
        g = obj.vertex_groups.new(name=bone)
        g.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    elif arm:
        owner = set()
        for vert in obj.data.vertices:
            groups = [g for g in vert.groups if obj.vertex_groups[g.group].name in arm.data.bones and g.weight > .001]
            if len(groups) != 1 or groups[0].weight < .999:
                raise ValueError(f"{obj.name}: split rigid plates / supply explicit rigidBone")
            owner.add(obj.vertex_groups[groups[0].group].name)
        if len(owner) > 1:
            raise ValueError(f"{obj.name}: plate spans multiple bones; split by island")
    collider(obj, float(row.get("margin", .004)))
    tag(obj, "armor", margin=float(row.get("margin", .004)))

def body_proxy(source, row):
    obj = source.copy()
    obj.data = source.data.copy()
    obj.name = row["name"]
    bpy.context.collection.objects.link(obj)
    # Same actual skeleton, morphs, vertices and weights, no visible duplicate.
    # Source must be untrimmed original body, not a posed/trimmed outfit shell.
    obj.hide_render = True
    obj.display_type = "WIRE"
    collider(obj, float(row.get("margin", .004)))
    tag(obj, "body", colliderOnly=True)
    return obj

def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    config, output = map(Path, args)
    if output.exists() or output.resolve() == Path(bpy.data.filepath).resolve():
        raise ValueError("Choose a fresh output blend; source never overwritten")
    spec = json.loads(config.read_text())
    for row in spec["objects"]:
        obj = bpy.data.objects.get(row["object"])
        if not obj or obj.type != "MESH":
            raise ValueError(f"Missing mesh: {row['object']}")
        role = row["role"]
        if role in ("cloth", "hair"):
            flexible(obj, role, row)
        elif role == "armor":
            plate(obj, row)
        elif role in ("body", "weapon", "creature"):
            collider(obj, float(row.get("margin", .004)))
            tag(obj, role if role != "creature" else "body")
        else:
            raise ValueError(f"Unsupported role: {role}")
    for row in spec.get("proxies", []):
        body_proxy(bpy.data.objects[row["source"]], row)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.render.fps = 60
    bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
    print(f"MAZAT authored {len(spec['objects'])} collision roles; source unchanged")

if __name__ == "__main__":
    main()
