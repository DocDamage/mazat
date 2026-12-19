"""Retarget UE5 mannequin animation (FBX) onto Mazat's VRM humanoid motion format.

Run inside Blender 5.3:
  blender -b --factory-startup --python art/tools/retarget_ue5.py -- <config.json> --sources <dir> [--only id,id]

The config names the pack's folder inside --sources, the output folder and one entry per clip:
  {"source": "animaster-free-animation-pack/extracted/Free Animation Pack_Fbx",
   "output": "public/library/motion", "index": "public/library/motion/index.json", "maxSeconds": 20,
   "clips": [{"file": "A_Guard_idle.fbx", "id": "npc-guard", "label": "Guard"}]}
Set "trimCalibration": true for motion capture takes that open or close with a T-pose.
Relative output and index paths are read from the current folder, normally the repository root.

Mazat clips store, for each frame at 30 fps, one quaternion (x, y, z, w) per VRM
humanoid bone. Each quaternion is the bone's rotation relative to its humanoid
parent in VRM's normalized T-pose space (Y up, the model faces +Z), followed by
one vec4 whose y is the hips height relative to rest, in metres.

The UE5 mannequin's reference pose is an A-pose with curled fingers. The source
T-pose is built by aiming the arms, clavicles, legs and fingers along the VRM
T-pose directions, and by turning the forearm so the palm faces down. The spine,
neck, head, feet and thumbs keep their natural rest shape on both rigs.
"""
import bpy, json, math, os, struct, sys
from mathutils import Matrix, Quaternion, Vector

FPS = 30
TARGET_HIPS = 0.877  # Mazat Anime body hips height in metres

# VRM humanoid bone -> UE5 mannequin bone, in Mazat's 52-bone clip order.
MAP = {
    "hips": "pelvis", "spine": "spine_01", "chest": "spine_03", "upperChest": "spine_05",
    "neck": "neck_01", "head": "head",
}
for side, s in (("left", "l"), ("right", "r")):
    MAP.update({
        f"{side}Shoulder": f"clavicle_{s}", f"{side}UpperArm": f"upperarm_{s}",
        f"{side}LowerArm": f"lowerarm_{s}", f"{side}Hand": f"hand_{s}",
        f"{side}UpperLeg": f"thigh_{s}", f"{side}LowerLeg": f"calf_{s}",
        f"{side}Foot": f"foot_{s}", f"{side}Toes": f"ball_{s}",
        f"{side}ThumbMetacarpal": f"thumb_01_{s}", f"{side}ThumbProximal": f"thumb_02_{s}",
        f"{side}ThumbDistal": f"thumb_03_{s}",
    })
    for vrm, ue in (("Index", "index"), ("Middle", "middle"), ("Ring", "ring"), ("Little", "pinky")):
        for k, part in enumerate(("Proximal", "Intermediate", "Distal")):
            MAP[f"{side}{vrm}{part}"] = f"{ue}_0{k + 1}_{s}"

ORDER = ["hips", "spine", "chest", "upperChest", "neck", "head"]
for side in ("left", "right"):
    ORDER += [f"{side}Shoulder", f"{side}UpperArm", f"{side}LowerArm", f"{side}Hand",
              f"{side}UpperLeg", f"{side}LowerLeg", f"{side}Foot", f"{side}Toes"]
    for f in ("Index", "Middle", "Ring", "Little"):
        ORDER += [f"{side}{f}{p}" for p in ("Proximal", "Intermediate", "Distal")]
    ORDER += [f"{side}Thumb{p}" for p in ("Metacarpal", "Proximal", "Distal")]

PARENT = {"spine": "hips", "chest": "spine", "upperChest": "chest", "neck": "upperChest", "head": "neck"}
for side in ("left", "right"):
    PARENT.update({
        f"{side}Shoulder": "upperChest", f"{side}UpperArm": f"{side}Shoulder",
        f"{side}LowerArm": f"{side}UpperArm", f"{side}Hand": f"{side}LowerArm",
        f"{side}UpperLeg": "hips", f"{side}LowerLeg": f"{side}UpperLeg",
        f"{side}Foot": f"{side}LowerLeg", f"{side}Toes": f"{side}Foot",
        f"{side}ThumbMetacarpal": f"{side}Hand", f"{side}ThumbProximal": f"{side}ThumbMetacarpal",
        f"{side}ThumbDistal": f"{side}ThumbProximal",
    })
    for f in ("Index", "Middle", "Ring", "Little"):
        PARENT[f"{side}{f}Proximal"] = f"{side}Hand"
        PARENT[f"{side}{f}Intermediate"] = f"{side}{f}Proximal"
        PARENT[f"{side}{f}Distal"] = f"{side}{f}Intermediate"


REST = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "vrm-rest.json"), encoding="utf-8"))

# Each bone points at this joint on both rigs (see vrm_rest.py).
CHILD = {"spine": "chest", "chest": "upperChest", "upperChest": "neck", "neck": "head"}
for _side in ("left", "right"):
    CHILD.update({
        f"{_side}Shoulder": f"{_side}UpperArm", f"{_side}UpperArm": f"{_side}LowerArm",
        f"{_side}LowerArm": f"{_side}Hand", f"{_side}Hand": f"{_side}MiddleProximal",
        f"{_side}UpperLeg": f"{_side}LowerLeg", f"{_side}LowerLeg": f"{_side}Foot", f"{_side}Foot": f"{_side}Toes",
        f"{_side}ThumbMetacarpal": f"{_side}ThumbProximal", f"{_side}ThumbProximal": f"{_side}ThumbDistal",
    })
    for _f in ("Index", "Middle", "Ring", "Little"):
        CHILD[f"{_side}{_f}Proximal"] = f"{_side}{_f}Intermediate"
        CHILD[f"{_side}{_f}Intermediate"] = f"{_side}{_f}Distal"
CONTINUE = {f"{s}{f}Distal" for s in ("left", "right") for f in ("Index", "Middle", "Ring", "Little")} | \
    {f"{s}ThumbDistal" for s in ("left", "right")}


def aim_direction(vrm):
    """Mazat's rest direction for this bone (Blender space, the model faces -Y), or None to keep rest.

    The hips, head and toes keep their rest orientation. Distal joints continue their parent's line.
    """
    key = PARENT[vrm] if vrm in CONTINUE else vrm
    d = REST["directions"].get(key)
    return Vector(d) if d and vrm != "hips" else None


def to_gltf(q):
    """Blender (Z up, -Y forward) to glTF/VRM (Y up, +Z forward) rotation, as x, y, z, w."""
    return (q.x, q.z, -q.y, q.w)


def world_rot(arm, matrix):
    return (arm.matrix_world @ matrix).to_quaternion().normalized()


def source_map(arm):
    """MAP for a UE5 mannequin, or its UE4 variant with three spine bones and one neck bone."""
    names = arm.data.bones
    mapping = dict(MAP)
    if "spine_05" not in names:
        mapping.update({"spine": "spine_01", "chest": "spine_02", "upperChest": "spine_03"})
    missing = [u for u in mapping.values() if u not in names]
    return mapping, missing


def upright(joint):
    """Rotation, in whole 90-degree steps, that stands a skeleton on +Z with its left on +X.

    joint(vrm) gives a joint's position. Some FBX exports (the UE4 crowd idles among them) import
    with a rest pose and an animation that each lie along a different axis. Rigs that already stand
    on +Z get None, so they keep their facing, side-on stances included, and their exact numbers.
    """
    def snap(v):
        i = max(range(3), key=lambda k: abs(v[k]))
        axis = Vector((0, 0, 0))
        axis[i] = math.copysign(1, v[i])
        return axis

    up = snap(joint("head") - joint("hips"))
    if up == Vector((0, 0, 1)):
        return None
    across = joint("leftUpperLeg") - joint("rightUpperLeg")
    left = snap(across - up * across.dot(up))
    return Matrix((left, up.cross(left), up))


def t_pose(arm, mapping, turn):
    """World rotation of each mapped source bone in a T-pose built from its rest pose."""
    bones = arm.data.bones
    rest = {v: world_rot(arm, bones[u].matrix_local) for v, u in mapping.items()}
    head = {v: arm.matrix_world @ bones[u].head_local for v, u in mapping.items()}
    if turn:
        rest = {v: turn.to_quaternion() @ q for v, q in rest.items()}
        head = {v: turn @ p for v, p in head.items()}

    def direction(vrm):
        if vrm in CHILD:
            return head[CHILD[vrm]] - head[vrm]
        return direction(PARENT[vrm])  # distal joints continue the previous segment

    carry, tpose = {}, {}
    for vrm in ORDER:  # parents always precede children
        inherited = carry.get(PARENT.get(vrm), Quaternion())
        q = inherited @ rest[vrm]
        target = aim_direction(vrm)
        fix = Quaternion()
        if target is not None:
            d = inherited @ direction(vrm)
            fix = d.normalized().rotation_difference(target.normalized())
        if vrm.endswith("LowerArm"):
            # Turn the forearm so the palm matches Mazat's: compare the pinky -> index line.
            side = vrm[:-len("LowerArm")]
            hand_carry = fix @ inherited
            across = hand_carry @ (head[side + "IndexProximal"] - head[side + "LittleProximal"])
            axis = target.normalized()
            want = Vector(REST["palms"][side])
            want = (want - axis * want.dot(axis)).normalized()
            flat = (across - axis * across.dot(axis)).normalized()
            angle = flat.angle(want)
            if flat.cross(want).dot(axis) < 0:
                angle = -angle
            fix = Quaternion(axis, angle) @ fix
        carry[vrm] = fix @ inherited
        tpose[vrm] = fix @ q
    return tpose


def angle_between(a, b):
    return 2 * math.acos(min(1.0, abs(a.dot(b))))


def retarget(path, max_seconds, trim):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.fbx_import(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mapping, missing = source_map(arm)
    if missing:
        raise RuntimeError(f"{os.path.basename(path)} lacks bones {missing[:5]}")
    action = arm.animation_data.action
    scene = bpy.context.scene
    src_fps = scene.render.fps / scene.render.fps_base
    start, end = action.frame_range
    seconds = (end - start) / src_fps
    rest_turn = upright(lambda v: arm.matrix_world @ arm.data.bones[mapping[v]].head_local)
    scene.frame_set(int(start))
    pose_turn = upright(lambda v: arm.matrix_world @ arm.pose.bones[mapping[v]].head)
    if rest_turn or pose_turn:
        print(f"TURN {os.path.basename(path)}: rest {rest_turn is not None}, animation {pose_turn is not None}")
    pose_q = pose_turn.to_quaternion() if pose_turn else None
    tpose = t_pose(arm, mapping, rest_turn)
    inverse = {v: q.inverted() for v, q in tpose.items()}

    def height(local_head):
        p = arm.matrix_world @ local_head
        return (pose_turn @ p if pose_turn else p).z

    # The pelvis's offset from the root lives in the animation's frame, so measure it there.
    rest_height = height(arm.data.bones["pelvis"].head_local)
    scale = TARGET_HIPS / rest_height
    frames, arms = [], []
    count = int(round(seconds * FPS)) + 1
    for i in range(count):
        t = start + i / FPS * src_fps
        scene.frame_set(int(math.floor(t)), subframe=t - math.floor(t))
        world = {v: world_rot(arm, arm.pose.bones[u].matrix) for v, u in mapping.items()}
        if pose_q:
            world = {v: pose_q @ q for v, q in world.items()}
        normal = {v: world[v] @ inverse[v] for v in ORDER}
        rots = []
        for v in ORDER:
            local = normal[v] if v == "hips" else normal[PARENT[v]].inverted() @ normal[v]
            rots.append(local.normalized())
        hips = height(arm.pose.bones["pelvis"].head)
        frames.append((rots, (hips - rest_height) * scale))
        arms.append([arm_state(arm, mapping, pose_turn, side) for side in ("left", "right")])
    first, last = idle_span(arms) if trim else (0, len(frames) - 1)
    last = min(last, first + int(round(max_seconds * FPS)))
    return frames[first:last + 1], src_fps, seconds, first / FPS


def arm_state(arm, mapping, turn, side):
    """(elevation, sideways, bend) of one arm: degrees above horizontal, how nearly the upper arm
    points straight out to the side (1 = exactly), and the elbow bend in degrees."""
    head = lambda v: arm.matrix_world @ arm.pose.bones[mapping[v]].head
    upper = head(side + "LowerArm") - head(side + "UpperArm")
    fore = head(side + "Hand") - head(side + "LowerArm")
    if turn:
        upper, fore = turn @ upper, turn @ fore
    upper = upper.normalized()
    return (math.degrees(math.asin(max(-1.0, min(1.0, upper.z)))), abs(upper.x),
            math.degrees(upper.angle(fore)))


def idle_span(arms, settle=0.5, hold=0.4, reach=0.4, transition=1.5):
    """First and last frame of the take's idle, leaving out calibration T-poses at either end.

    Motion capture takes often open and close with the actor holding a T-pose: both arms within
    25 degrees of level, straight out to the side, elbows straight. A hold of at least `hold` seconds that starts in the
    first `reach` of the take ends the opening, and the idle starts `settle` seconds after both
    arms are down, or `transition` seconds after the hold, whichever comes first. A hold that ends
    in the last `reach` closes the take, mirrored.
    """
    n = len(arms)
    tpose = [all(abs(e) < 25 and side > 0.85 and bend < 30 for e, side, bend in a) for a in arms]
    down = [all(e < -35 for e, _, _ in a) for a in arms]
    runs, k = [], 0
    while k < n:
        if tpose[k]:
            j = k
            while j + 1 < n and tpose[j + 1]:
                j += 1
            if j - k + 1 >= hold * FPS:
                runs.append((k, j))
            k = j + 1
        else:
            k += 1
    pad, gap = int(settle * FPS), int(transition * FPS)
    first, last = 0, n - 1
    opening = [r for r in runs if r[0] < reach * n]
    if opening:
        end = opening[-1][1]
        lows = [k for k in range(end, min(n, end + gap)) if down[k]]
        first = min(last, lows[0] + pad if lows else end + gap)
    closing = [r for r in runs if r[1] > (1 - reach) * n and r[0] > first]
    if closing:
        begin = closing[0][0]
        lows = [k for k in range(max(first, begin - gap), begin) if down[k]]
        last = max(first, lows[-1] - pad if lows else begin - gap)
    return first, last


def make_loop(frames, window_seconds=0.6):
    """Return frames whose last frame equals the first, so playback wraps without a pop."""
    first, last = frames[0][0], frames[-1][0]
    worst = max(angle_between(a, b) for a, b in zip(first, last))
    if worst < math.radians(3):  # already loops
        return frames[:-1] + [frames[0]], "native"
    w = max(2, min(int(window_seconds * FPS), len(frames) // 3))
    n = len(frames) - w
    out = []
    for i in range(n):
        if i < w:
            s = i / w
            s = s * s * (3 - 2 * s)
            tail, head = frames[n + i], frames[i]
            rots = [a.slerp(b, s) for a, b in zip(tail[0], head[0])]
            out.append((rots, tail[1] * (1 - s) + head[1] * s))
        else:
            out.append(frames[i])
    out.append(out[0])
    return out, f"blended {w / FPS:.2f}s"


def write_clip(frames, path):
    data = bytearray()
    previous = None
    for rots, height in frames:
        fixed = []
        for k, q in enumerate(rots):
            if previous is not None and previous[k].dot(q) < 0:
                q = -q  # keep quaternion signs continuous
            fixed.append(q)
            data += struct.pack("<4f", *to_gltf(q))
        data += struct.pack("<4f", 0.0, height, 0.0, 0.0)
        previous = fixed
    with open(path, "wb") as f:
        f.write(data)
    return len(data)


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    config = json.load(open(args[0], encoding="utf-8"))
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    if "--sources" not in args:
        sys.exit("Pass --sources <folder that holds the downloaded packs>")
    source = os.path.join(args[args.index("--sources") + 1], config["source"])
    index_path = config["index"]
    index = json.load(open(index_path, encoding="utf-8"))
    by_id = {e["id"]: e for e in index}
    for clip in config["clips"]:
        if only and clip["id"] not in only:
            continue
        try:
            frames, src_fps, seconds, skipped = retarget(
                os.path.join(source, clip["file"]), clip.get("maxSeconds", config.get("maxSeconds", 1e9)),
                config.get("trimCalibration", False))
        except Exception as error:  # report and keep going; the index only lists finished clips
            print(f"SKIP {clip['id']}: {error}")
            continue
        frames, loop = make_loop(frames)
        size = write_clip(frames, os.path.join(config["output"], clip["id"] + ".bin"))
        entry = {"id": clip["id"], "label": clip["label"], "duration": (len(frames) - 1) / FPS,
                 "frames": len(frames), "bones": ORDER, "offset": True}
        if clip["id"] in by_id:
            index[index.index(by_id[clip["id"]])] = entry
        else:
            index.append(entry)
        by_id[clip["id"]] = entry
        print(f"CLIP {clip['id']}: {seconds:.1f}s at {src_fps:g} fps, from {skipped:.1f}s -> {entry['duration']:.2f}s, "
              f"{len(frames)} frames, loop {loop}, {size} bytes")
    with open(index_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f)  # same layout as the existing index: one line, default separators


main()
