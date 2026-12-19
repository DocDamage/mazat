"""Build Mazat's wing styles in Blender 5.3 and save them to art/wings/wings.blend.

Run from the repository root:
  blender -b --factory-startup --python art/wings/build_wings.py

Every style shares one skeleton layout, so flight modes and spring settings line up:

  Wing_<S>_Root -> Arm -> Fore -> Hand -> Finger<n> -> Finger<n>_Flex -> Finger<n>_Tip   (n = 1..3)

Root, Arm, Fore, Hand and Finger<n> carry the flight-mode animation. Finger<n>_Flex is the
spring-bone joint, so physics bends the outer part of each finger, feather fan or panel while the
animation drives the rest. Tip bones only end the spring chains.

Positions are in metres around the upper-chest joint of Mazat's female starter (Blender axes: the
character faces -Y, its left is +X, so the back is +Y). The library export moves them onto each rig.

Each style is one mesh with one "channel paint" texture: red, green and blue hold how much of the
primary, secondary and accent color a pixel takes, already multiplied by its painted shade, and
alpha holds coverage. Mazat mixes the three chosen colors with it, so recoloring keeps the painting.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = 1024
SIDES = (("L", 1), ("R", -1))
FINGERS = (1, 2, 3)
ANIMATED = ["Root", "Arm", "Fore", "Hand", "Finger1", "Finger2", "Finger3"]


def V(*a):
    return Vector(a)


def bone_names():
    names = ["Root", "Arm", "Fore", "Hand"]
    for n in FINGERS:
        names += [f"Finger{n}", f"Finger{n}_Flex", f"Finger{n}_Tip"]
    return names


BONES = bone_names()
PARENT = {"Root": None, "Arm": "Root", "Fore": "Arm", "Hand": "Fore"}
for n in FINGERS:
    PARENT.update({f"Finger{n}": "Hand", f"Finger{n}_Flex": f"Finger{n}", f"Finger{n}_Tip": f"Finger{n}_Flex"})


# ---------------------------------------------------------------- skeletons
def skeleton(anchor, root, elbow, wrist, hand, tips, flex=0.45):
    """Left-side joint positions. tips are the three finger ends, leading edge first."""
    heads = {"Root": anchor, "Arm": root, "Fore": elbow, "Hand": wrist}
    for n, tip in zip(FINGERS, tips):
        heads[f"Finger{n}"] = hand
        heads[f"Finger{n}_Flex"] = hand.lerp(tip, flex)
        heads[f"Finger{n}_Tip"] = tip
    return heads


ANCHOR = V(0.045, 0.085, 0.06)

STYLES = {
    "feathered": dict(
        label="Feathered",
        colors=("#f6f2ea", "#bcc6d8", "#7d879e"),
        heads=skeleton(ANCHOR, V(0.07, 0.115, 0.09), V(0.16, 0.22, 0.27), V(0.3, 0.3, 0.42),
                       V(0.36, 0.32, 0.4), [V(0.64, 0.38, 0.12), V(0.53, 0.42, -0.16), V(0.38, 0.42, -0.33)]),
    ),
    "bat": dict(
        label="Bat",
        colors=("#30263a", "#62465e", "#e5dccb"),
        heads=skeleton(ANCHOR, V(0.075, 0.112, 0.085), V(0.17, 0.19, 0.2), V(0.36, 0.25, 0.25),
                       V(0.4, 0.26, 0.24), [V(0.79, 0.31, 0.14), V(0.67, 0.34, -0.1), V(0.47, 0.33, -0.27)], 0.5),
    ),
    "fairy": dict(
        label="Fairy",
        colors=("#bfe8ff", "#f2a6e0", "#6a7fd8"),
        heads=skeleton(ANCHOR, V(0.07, 0.1, 0.075), V(0.16, 0.14, 0.17), V(0.27, 0.17, 0.27),
                       V(0.31, 0.18, 0.31), [V(0.42, 0.2, 0.44), V(0.36, 0.19, -0.1), V(0.26, 0.17, -0.24)], 0.55),
    ),
    "dragon": dict(
        label="Dragon",
        colors=("#7a2638", "#c8644a", "#efe1bb"),
        heads=skeleton(ANCHOR, V(0.078, 0.115, 0.088), V(0.2, 0.2, 0.24), V(0.4, 0.27, 0.28),
                       V(0.45, 0.28, 0.26), [V(0.86, 0.33, 0.16), V(0.73, 0.37, -0.1), V(0.52, 0.36, -0.3)], 0.5),
    ),
}


# ---------------------------------------------------------------- mesh parts
class Part:
    """Geometry being collected for one style: vertices, uvs, triangles and per-vertex weights."""

    def __init__(self):
        self.co, self.uv, self.tris, self.weights = [], [], [], []

    def grid(self, rows, cols, at, uv, weight):
        """rows x cols vertices from at(i, j) / uv(i, j) / weight(i, j), as a quad strip."""
        start = len(self.co)
        for i in range(rows):
            for j in range(cols):
                self.co.append(at(i, j))
                self.uv.append(uv(i, j))
                self.weights.append(weight(i, j))
        for i in range(rows - 1):
            for j in range(cols - 1):
                a = start + i * cols + j
                b, c, d = a + 1, a + cols, a + cols + 1
                self.tris += [(a, c, b), (b, c, d)]

    def fan(self, center, ring, cuv, ruv, cweight, rweights):
        start = len(self.co)
        self.co.append(center); self.uv.append(cuv); self.weights.append(cweight)
        for p, q, w in zip(ring, ruv, rweights):
            self.co.append(p); self.uv.append(q); self.weights.append(w)
        n = len(ring)
        for k in range(n - 1):
            self.tris.append((start, start + 1 + k, start + 2 + k))


def segments(heads):
    """Deforming bone segments, as (name, head, tail)."""
    out = [("Root", heads["Root"], heads["Arm"]), ("Arm", heads["Arm"], heads["Fore"]),
           ("Fore", heads["Fore"], heads["Hand"]), ("Hand", heads["Hand"], heads["Finger1"])]
    for n in FINGERS:
        out.append((f"Finger{n}", heads[f"Finger{n}"], heads[f"Finger{n}_Flex"]))
        out.append((f"Finger{n}_Flex", heads[f"Finger{n}_Flex"], heads[f"Finger{n}_Tip"]))
    return out


def seg_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (p - (a + ab * t)).length


def idw(p, segs, power=4, only=None, eps=1e-5):
    """Inverse-distance weights to the bone segments, four strongest kept."""
    w = []
    for name, a, b in segs:
        if only and name not in only:
            continue
        w.append((1.0 / (seg_distance(p, a, b) ** power + eps), name))
    w.sort(reverse=True)
    w = w[:4]
    total = sum(x for x, _ in w)
    out = {name: x / total for x, name in w if x / total > 0.02}
    total = sum(out.values())
    return {k: v / total for k, v in out.items()}


def blend(a, b, t):
    out = {}
    for k, v in a.items():
        out[k] = out.get(k, 0) + v * (1 - t)
    for k, v in b.items():
        out[k] = out.get(k, 0) + v * t
    return out


def frame_at(heads):
    """Wing plane axes at rest: span (out along the leading edge), down, dorsal normal (+Y)."""
    span = (heads["Hand"] - heads["Arm"]).normalized()
    down = (heads["Finger3_Tip"] - heads["Hand"])
    down = (down - span * down.dot(span)).normalized()
    normal = span.cross(down).normalized()
    if normal.y < 0:
        normal = -normal
    return span, down, normal


# ---------------------------------------------------------------- feathered
def feather(part, root, direction, length, width, normal, region, weight_root, weight_tip,
            cup=0.18, curl=0.05, lead=0.62, rows=15, flip=False, lift=0.0):
    """One feather card: a curved vane with a rounded tip, cupped across, mapped onto region."""
    d = direction.normalized()
    side = normal.cross(d).normalized()
    if flip:
        side = -side
    n = d.cross(side).normalized()
    if n.dot(normal) < 0:
        n = -n
    cols = (-1.0, -0.5, 0.0, 0.5, 1.0)
    u0, v0, u1, v1 = region

    def profile(t):
        base = 0.22 + 0.78 * min(1.0, t / 0.3) ** 0.7
        tip = 1.0 if t < 0.6 else math.sqrt(max(0.0, 1 - ((t - 0.6) / 0.4) ** 2)) ** 0.8
        return base * tip

    def at(i, j):
        t = i / (rows - 1)
        x = cols[j]
        half = width * 0.5 * profile(t) * (lead if x < 0 else 1.0)
        bend = curl * length * math.sin(t * math.pi * 0.5) ** 2
        return (root + d * (t * length) + side * (x * half)
                + n * (lift - cup * half * x * x - bend) + n * 0.0004 * i)

    part.grid(rows, len(cols), at,
              lambda i, j: (u0 + (u1 - u0) * (cols[j] + 1) / 2, v0 + (v1 - v0) * i / (rows - 1)),
              lambda i, j: blend(weight_root, weight_tip, (i / (rows - 1)) ** 1.4))


def tube(part, points, radii, region, segs, ring=8, flat=1.0, normal=None):
    """A tapered tube along points, mapped across region (u around, v along)."""
    u0, v0, u1, v1 = region
    rows = len(points)

    def axes(i):
        a = points[max(0, i - 1)]
        b = points[min(rows - 1, i + 1)]
        d = (b - a).normalized()
        up = normal or V(0, 1, 0)
        x = up.cross(d).normalized()
        y = d.cross(x).normalized()
        return x, y

    def at(i, j):
        x, y = axes(i)
        angle = 2 * math.pi * j / ring
        return points[i] + x * (math.cos(angle) * radii[i]) + y * (math.sin(angle) * radii[i] * flat)

    part.grid(rows, ring + 1, at,
              lambda i, j: (u0 + (u1 - u0) * j / ring, v0 + (v1 - v0) * i / (rows - 1)),
              lambda i, j: idw(points[i], segs))


def curve(points, count):
    """Catmull-Rom through points, count samples."""
    out = []
    n = len(points) - 1
    for k in range(count):
        s = k / (count - 1) * n
        i = min(int(s), n - 1)
        t = s - i
        p0, p1, p2, p3 = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, n)]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                          + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    return out


def build_feathered(heads):
    part = Part()
    segs = segments(heads)
    span, down, normal = frame_at(heads)
    A, R, E, W, H = (heads[k] for k in ("Root", "Arm", "Fore", "Hand", "Finger1"))
    T = [heads[f"Finger{n}_Tip"] for n in FINGERS]
    PRIMARY, SECONDARY, COVERT, DOWN = (0.0, 0.0, 0.25, 1.0), (0.25, 0.0, 0.5, 1.0), (0.5, 0.0, 0.75, 0.5), (0.5, 0.5, 0.75, 1.0)

    def finger_weights(f, t):
        """Weights along the fan: f = 0 leading finger .. 1 trailing finger, t = 0 root .. 1 tip."""
        k = f * 2
        i = min(int(k), 1)
        a, b = i + 1, i + 2
        mix = k - i
        base = {f"Finger{a}": 1 - mix, f"Finger{b}": mix}
        flex = {f"Finger{a}_Flex": 1 - mix, f"Finger{b}_Flex": mix}
        return blend(base, flex, min(1.0, max(0.0, (t - 0.3) / 0.5)))

    # Leading edge: the feathered arm, from the shoulder root to the wrist.
    edge = curve([A, R, E, W, H], 14)
    tube(part, edge, [0.03 - 0.016 * (k / 13) for k in range(14)], (0.75, 0.0, 1.0, 1.0), segs, flat=0.7, normal=normal)

    # Primaries fan from the hand to the three finger tips.
    count = 9
    for k in range(count):
        f = k / (count - 1)
        if f <= 0.5:
            tip = T[0].lerp(T[1], f * 2)
        else:
            tip = T[1].lerp(T[2], (f - 0.5) * 2)
        root = H.lerp(W, 0.15 + 0.85 * f ** 1.3)
        direction = tip - root
        length = direction.length * (1.04 - 0.05 * f)
        feather(part, root, direction, length, 0.09 - 0.01 * f, normal, PRIMARY,
                finger_weights(f, 0.0) if f < 0.35 else idw(root, segs), finger_weights(f, 1.0),
                lift=-0.004 * k, curl=0.04)

    # Secondaries hang from the forearm, continuing the fan towards the body.
    count = 9
    last_dir = (T[2] - W).normalized()
    for k in range(count):
        f = k / (count - 1)
        root = W.lerp(E, f * 0.92)
        direction = last_dir.lerp(down + normal * 0.25 - span * 0.25, f).normalized()
        length = (0.3 - 0.08 * f)
        tip_point = root + direction * length
        feather(part, root, direction, length, 0.09, normal, SECONDARY,
                idw(root, segs, only={"Fore", "Hand", "Arm"}),
                idw(tip_point, segs) if f < 0.3 else idw(root, segs, only={"Fore", "Arm"}),
                lift=-0.03 - 0.003 * k, curl=0.05, flip=True)

    # Tertials and scapulars close the gap to the back.
    count = 4
    for k in range(count):
        f = k / (count - 1)
        root = E.lerp(R, f * 0.9)
        direction = (down + normal * 0.35 - span * (0.35 + 0.3 * f)).normalized()
        length = 0.2 - 0.06 * f
        feather(part, root, direction, length, 0.085, normal, SECONDARY,
                idw(root, segs, only={"Arm", "Root", "Fore"}), idw(root, segs, only={"Arm", "Root"}),
                lift=-0.025 - 0.004 * k, curl=0.04, flip=True)

    # Greater coverts over the bases of the flight feathers.
    count = 10
    for k in range(count):
        f = k / (count - 1)
        root = curve([H, W, E, R], 50)[min(49, int(f * 49))]
        direction = (down + normal * 0.15 - span * (0.1 + 0.4 * f)).normalized()
        feather(part, root, direction, 0.14 - 0.03 * f, 0.08, normal, COVERT,
                idw(root, segs, only={"Hand", "Fore", "Arm", "Root"}),
                idw(root, segs, only={"Hand", "Fore", "Arm", "Root"}),
                lift=0.006 + 0.0004 * k, cup=0.07, curl=0.02, rows=9, flip=True)

    # Lesser coverts along the leading edge.
    count = 12
    path = curve([H, W, E, R, A], 60)
    for k in range(count):
        f = k / (count - 1)
        root = path[min(59, int(f * 59))]
        direction = (down * 0.8 + normal * 0.2 - span * 0.2).normalized()
        feather(part, root + normal * 0.006, direction, 0.08 - 0.015 * f, 0.065, normal, DOWN,
                idw(root, segs, only={"Hand", "Fore", "Arm", "Root"}),
                idw(root, segs, only={"Hand", "Fore", "Arm", "Root"}),
                lift=0.011, cup=0.06, curl=0.015, rows=8, flip=True)
    return part


# ---------------------------------------------------------------- membranes
def membrane_panel(part, top, side_a, side_b, bottom, rows, cols, region, segs, uv_of, power=3):
    """Coons patch between four boundary point lists (top/bottom run a->b, sides run top->bottom)."""
    def at(i, j):
        s, t = j / (cols - 1), i / (rows - 1)
        c = (top[j] * (1 - t) + bottom[j] * t + side_a[i] * (1 - s) + side_b[i] * s
             - (top[0] * (1 - s) * (1 - t) + top[-1] * s * (1 - t) + bottom[0] * (1 - s) * t + bottom[-1] * s * t))
        return c

    start = len(part.co)
    part.grid(rows, cols, at, lambda i, j: uv_of(at(i, j)), lambda i, j: idw(at(i, j), segs, power))
    return start


def resample(points, count):
    """Evenly resample a polyline."""
    lengths = [0.0]
    for a, b in zip(points, points[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    total = lengths[-1]
    out = []
    for k in range(count):
        d = total * k / (count - 1)
        i = 0
        while i < len(lengths) - 2 and lengths[i + 1] < d:
            i += 1
        t = (d - lengths[i]) / max(lengths[i + 1] - lengths[i], 1e-9)
        out.append(points[i].lerp(points[i + 1], t))
    return out


def scallop(a, b, depth, inward, count):
    """Trailing edge between two finger tips, curving in towards the wing."""
    return [a.lerp(b, k / (count - 1)) + inward * (depth * math.sin(math.pi * k / (count - 1)))
            for k in range(count)]


def planar_uv(heads, region, scale=1.25):
    span, down, normal = frame_at(heads)
    origin = heads["Arm"]
    u0, v0, u1, v1 = region

    def uv(p):
        d = p - origin
        x, y = d.dot(span), d.dot(down)
        return (u0 + (u1 - u0) * min(1, max(0, x / (0.95 * scale))),
                v0 + (v1 - v0) * min(1, max(0, (y + 0.35 * scale) / (0.95 * scale))))
    return uv


def build_membrane(heads, dragon=False):
    part = Part()
    segs = segments(heads)
    span, down, normal = frame_at(heads)
    A, R, E, W, H = (heads[k] for k in ("Root", "Arm", "Fore", "Hand", "Finger1"))
    T = [heads[f"Finger{n}_Tip"] for n in FINGERS]
    region = (0.0, 0.0, 0.75, 1.0)
    uv = planar_uv(heads, region)
    rows, cols = 14, 12
    depth = 0.07 if dragon else 0.09

    # Panels between neighbouring fingers.
    for a, b in ((0, 1), (1, 2)):
        side_a = resample([H, T[a]], rows)
        side_b = resample([H, T[b]], rows)
        top = [H] * cols
        bottom = scallop(T[a], T[b], depth, (H - (T[a] + T[b]) * 0.5).normalized(), cols)
        membrane_panel(part, top, side_a, side_b, bottom, rows, cols, region, segs, uv)

    # Inner panel: arm on top, last finger outside, a scalloped edge to the back attachment.
    low = A + down * 0.24 + normal * 0.02 - span * 0.01
    top = resample(curve([R, E, W, H], 30), cols)
    top = list(reversed(top))  # run from the hand (a) to the root (b)
    side_a = resample([H, T[2]], rows)
    side_b = resample([R, low], rows)
    bottom = scallop(T[2], low, depth * 1.1, (E - (T[2] + low) * 0.5).normalized(), cols)
    membrane_panel(part, top, side_a, side_b, bottom, rows, cols, region, segs, uv)

    # Bones: arm and fingers as tubes on the dorsal side.
    BONE = (0.75, 0.0, 1.0, 0.7)
    thick = 1.45 if dragon else 1.0
    arm = curve([A, R, E, W, H], 16)
    tube(part, [p + normal * 0.004 for p in arm], [(0.017 - 0.006 * k / 15) * thick for k in range(16)],
         BONE, segs, normal=normal)
    for n, tip in zip(FINGERS, T):
        pts = resample([H, heads[f"Finger{n}_Flex"], tip], 12)
        tube(part, [p + normal * 0.003 for p in pts], [(0.0085 - 0.0055 * k / 11) * thick for k in range(12)],
             BONE, segs, ring=6, normal=normal)

    # Thumb claw at the wrist, and a horn spike for dragons.
    CLAW = (0.75, 0.7, 1.0, 1.0)

    def claw(base, direction, length, radius):
        d = direction.normalized()
        pts = [base + d * (length * k / 7) + normal * (0.25 * length * math.sin(k / 7 * math.pi * 0.5)) for k in range(8)]
        tube(part, pts, [radius * (1 - k / 7) ** 0.8 + 0.0004 for k in range(8)], CLAW, segs, ring=6, normal=normal)

    claw(W + normal * 0.006, (span * 0.5 - down * 0.8 + normal * 0.3), 0.045 * thick, 0.008 * thick)
    for tip in T:
        claw(tip, (tip - H), 0.025 * thick, 0.0045 * thick)
    if dragon:
        # Spines along the arm's leading edge.
        for k in range(7):
            p = arm[2 + 2 * k if 2 + 2 * k < len(arm) else -1]
            claw(p + normal * 0.01, (-down * 0.85 + normal * 0.35 + span * 0.2), 0.03 - 0.0025 * k, 0.0075)
    return part


# ---------------------------------------------------------------- fairy
def build_fairy(heads):
    part = Part()
    segs = segments(heads)
    span, down, normal = frame_at(heads)
    A, R = heads["Root"], heads["Arm"]
    up_tip = heads["Finger1_Tip"]
    low_tip = heads["Finger3_Tip"]
    region_up, region_low = (0.0, 0.0, 0.5, 1.0), (0.5, 0.0, 1.0, 1.0)

    def panel(base, tip, width, bulge, region, weights_only, lift):
        axis = tip - base
        length = axis.length
        d = axis.normalized()
        side = normal.cross(d).normalized()
        u0, v0, u1, v1 = region
        rings, around = 18, 25
        # Rounded teardrop: narrow at the root, widest near two thirds out.

        def outline(t):
            return width * (math.sin(math.pi * min(1.0, t) ** 0.8) ** 0.9) * (0.35 + 0.65 * t) * 1.25

        def at(i, j):
            t = i / (rings - 1)
            x = (j / (around - 1)) * 2 - 1
            w = outline(t) * (1.0 + bulge * x)
            p = base + d * (t * length) + side * (x * w)
            return p + normal * (lift + 0.012 * math.sin(math.pi * t) * (1 - x * x))

        part.grid(rings, around, at,
                  lambda i, j: (u0 + (u1 - u0) * j / (around - 1), v0 + (v1 - v0) * i / (rings - 1)),
                  lambda i, j: idw(at(i, j), segs, 3, only=weights_only))

    panel(R + normal * 0.004, up_tip, 0.115, 0.25, region_up,
          {"Arm", "Fore", "Hand", "Finger1", "Finger1_Flex", "Root"}, 0.006)
    panel(A + down * 0.02, low_tip, 0.09, -0.2, region_low,
          {"Root", "Finger3", "Finger3_Flex", "Arm"}, -0.004)
    return part


BUILDERS = {
    "feathered": build_feathered,
    "bat": lambda h: build_membrane(h, False),
    "fairy": build_fairy,
    "dragon": lambda h: build_membrane(h, True),
}


# ---------------------------------------------------------------- painting
def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


class Canvas:
    """Channel paint: weights for primary, secondary and accent times shade, plus coverage."""

    def __init__(self, size=TEX):
        self.size = size
        self.w = np.zeros((size, size, 3))
        self.w[..., 0] = 1
        self.alpha = np.ones((size, size))
        v, u = np.mgrid[0:size, 0:size]
        self.u = (u + 0.5) / size
        self.v = (v + 0.5) / size

    def local(self, region):
        u0, v0, u1, v1 = region
        mask = (self.u >= u0) & (self.u < u1) & (self.v >= v0) & (self.v < v1)
        return mask, (self.u - u0) / (u1 - u0), (self.v - v0) / (v1 - v0)

    def paint(self, where, channel, shade=1.0, amount=1.0):
        """Blend a channel (0, 1, 2) at the given shade into the pixels where 'where' (bool/float)."""
        k = np.asarray(where, dtype=float) * amount
        target = np.zeros(3)
        target[channel] = shade
        self.w = self.w * (1 - k[..., None]) + target * k[..., None]

    def shade(self, where, factor):
        k = np.asarray(where, dtype=float)
        self.w = self.w * (1 - k[..., None] * (1 - factor))

    def rgba(self):
        out = np.zeros((self.size, self.size, 4))
        out[..., :3] = np.clip(self.w, 0, 1)
        out[..., 3] = np.clip(self.alpha, 0, 1)
        return out

    def preview(self, colors):
        c = np.stack([hex_rgb(h) for h in colors])
        out = np.zeros((self.size, self.size, 4))
        out[..., :3] = np.clip(self.w @ c, 0, 1)
        out[..., 3] = np.clip(self.alpha, 0, 1)
        return out


def soft(x, edge, width):
    return np.clip((x - edge) / width + 0.5, 0, 1)


def paint_feather(cv, region, kind):
    mask, u, v = cv.local(region)
    x = (u - 0.5) * 2
    ax = np.abs(x)
    m = mask.astype(float)
    # Downy base, two-tone vanes, a clean tip band, the shaft and a few barb lines.
    cv.paint(m * (1 - soft(v, 0.13, 0.04)), 1, 0.95, 0.55)
    cv.shade(m * (x < 0) * soft(v, 0.1, 0.05), 0.9)
    band = 0.8 if kind == "primary" else 0.84 if kind == "secondary" else 0.7
    cv.paint(m * soft(v, band + 0.03 * np.sin(x * 3.5), 0.012), 1, 1.0)
    cv.paint(m * soft(v, band - 0.035, 0.008) * (1 - soft(v, band - 0.015, 0.008)), 2, 0.85, 0.6)
    shaft = 0.03 * (1 - 0.6 * v)
    cv.paint(m * (1 - soft(ax, shaft, 0.012)) * (1 - soft(v, 0.93, 0.03)), 2, 1.0, 0.9)
    for c in (0.3, 0.47, 0.62):
        line = np.abs(v - (c + 0.3 * ax))
        cv.paint(m * (1 - soft(line, 0.006, 0.006)) * soft(ax, 0.1, 0.05) * (1 - soft(v, band, 0.02)), 2, 0.9, 0.35)
    cv.paint(m * soft(ax, 0.9, 0.05), 1, 0.85, 0.7)


def paint_feathered(cv):
    paint_feather(cv, (0.0, 0.0, 0.25, 1.0), "primary")
    paint_feather(cv, (0.25, 0.0, 0.5, 1.0), "secondary")
    paint_feather(cv, (0.5, 0.0, 0.75, 0.5), "covert")
    mask, u, v = cv.local((0.5, 0.5, 0.75, 1.0))
    x = np.abs((u - 0.5) * 2)
    cv.paint(mask * soft(v, 0.7, 0.04), 1, 0.95, 0.5)
    cv.shade(mask * soft(x, 0.6, 0.2), 0.92)
    mask, u, v = cv.local((0.75, 0.0, 1.0, 1.0))
    cv.shade(mask * (0.5 + 0.5 * np.cos(u * 2 * np.pi * 4) > 0.8), 0.93)


def membrane_field(cv, heads, region, dragon):
    """Paint the membrane in wing-plane coordinates so veins follow the fingers."""
    span, down, normal = frame_at(heads)
    origin = heads["Arm"]
    u0, v0, u1, v1 = region
    mask, u, v = cv.local(region)
    scale = 1.25
    x = u * 0.95 * scale
    y = v * 0.95 * scale - 0.35 * scale

    def to2(p):
        d = p - origin
        return np.array([d.dot(span), d.dot(down)])

    H = to2(heads["Finger1"])
    lines = [(H, to2(heads[f"Finger{n}_Tip"])) for n in FINGERS]
    lines += [(to2(heads["Arm"]), to2(heads["Fore"])), (to2(heads["Fore"]), to2(heads["Hand"]))]

    def dist(a, b):
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / (ab @ ab), 0, 1)
        return np.hypot(x - (a[0] + ab[0] * t), y - (a[1] + ab[1] * t)), t

    m = mask.astype(float)
    near = np.full(x.shape, 9.0)
    for a, b in lines:
        d, _ = dist(a, b)
        near = np.minimum(near, d)
    # Lighter beside each bone, darkening toward the trailing edge, and fine veins that run
    # alongside the fingers and branch toward the edge.
    radial = np.hypot(x - H[0], y - H[1])
    cv.shade(m * soft(radial, 0.3, 0.3), 0.82)
    cv.paint(m * (1 - soft(near, 0.025, 0.03)), 1, 1.0, 0.4)
    for a, b in lines[:3]:
        ab = b - a
        n = np.array([-ab[1], ab[0]]) / np.hypot(*ab)
        for off in (-0.045, 0.045, -0.09, 0.09):
            d, t = dist(a + n * off * 0.4, b + n * off)
            cv.paint(m * (1 - soft(d, 0.0025, 0.002)) * (t > 0.15), 2 if dragon else 1, 0.7, 0.55)
    edge = soft(radial, 0.55, 0.06)
    cv.shade(m * edge, 0.85)
    cv.shade(m * (1 - soft(near, 0.008, 0.004)), 0.8)


def paint_membrane(cv, heads, dragon):
    membrane_field(cv, heads, (0.0, 0.0, 0.75, 1.0), dragon)
    mask, u, v = cv.local((0.75, 0.0, 1.0, 0.7))
    m = mask.astype(float)
    cv.paint(m, 1, 1.0)
    knuckle = np.abs(np.sin(v * np.pi * 6))
    cv.shade(m * (knuckle < 0.15), 0.8)
    if dragon:
        scales = (np.sin(u * np.pi * 16 + np.floor(v * 30) * np.pi / 2) * 0.5 + 0.5)
        cv.paint(m * (scales > 0.55) * ((v * 30) % 1 < 0.75), 0, 0.85)
        cv.shade(m * ((v * 30) % 1 > 0.85), 0.75)
    mask, u, v = cv.local((0.75, 0.7, 1.0, 1.0))
    cv.paint(mask, 2, 1.0)
    cv.shade(mask * soft(v, 0.85, 0.05), 0.75)


def paint_fairy(cv):
    for region, stripes in (((0.0, 0.0, 0.5, 1.0), 9), ((0.5, 0.0, 1.0, 1.0), 7)):
        mask, u, v = cv.local(region)
        m = mask.astype(float)
        x = (u - 0.5) * 2
        cv.alpha = np.where(mask, 0.5, cv.alpha)
        # Veins run out from the root; cells between them, a bright rim and a few sparkles.
        angle = np.arctan2(x * (0.3 + v), v + 0.05)
        vein = np.abs(np.sin(angle * stripes))
        lines = (1 - soft(vein, 0.06, 0.05)) * soft(v, 0.05, 0.03)
        cross = (1 - soft(np.abs(np.sin(v * np.pi * 5)), 0.05, 0.04)) * soft(v, 0.25, 0.05)
        edge = soft(np.abs(x), 0.82, 0.05)
        cv.paint(m * soft(v, 0.55, 0.3), 1, 1.0, 0.45)
        cv.paint(m * np.maximum(lines, cross * 0.7), 2, 1.0, 0.9)
        cv.alpha = np.where(mask, np.maximum(cv.alpha, 0.5 + 0.45 * np.maximum(lines, cross * 0.7)), cv.alpha)
        cv.paint(m * edge, 1, 1.0, 0.9)
        cv.alpha = np.where(mask, np.maximum(cv.alpha, 0.85 * edge), cv.alpha)
        rng = np.random.default_rng(7 + stripes)
        for _ in range(28):
            cx, cy = rng.uniform(-0.8, 0.8), rng.uniform(0.45, 0.95)
            dot = 1 - soft(np.hypot(x - cx, (v - cy) * 2), 0.03, 0.02)
            cv.paint(m * dot, 1, 1.0)
            cv.alpha = np.where(mask, np.maximum(cv.alpha, dot), cv.alpha)


def paint(style, heads):
    cv = Canvas()
    if style == "feathered":
        paint_feathered(cv)
    elif style == "fairy":
        cv.alpha[:] = 1
        paint_fairy(cv)
    else:
        paint_membrane(cv, heads, style == "dragon")
    return cv


# ---------------------------------------------------------------- blender objects
def image(name, pixels, non_color=True):
    img = bpy.data.images.get(name) or bpy.data.images.new(name, TEX, TEX, alpha=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    # Canvas row 0 is v = 0, which is also Blender's bottom pixel row.
    img.pixels.foreach_set(pixels.astype(np.float32).ravel())
    img.pack()
    return img


def material(style, img, colors, transparent):
    mat = bpy.data.materials.new("Wing " + STYLES[style]["label"])
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img; tex.interpolation = "Closest"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
    total = None
    for k, (channel, hexv) in enumerate(zip(("Red", "Green", "Blue"), colors)):
        rgb = nt.nodes.new("ShaderNodeRGB"); rgb.label = ("Primary", "Secondary", "Accent")[k]
        rgb.outputs[0].default_value = (*[c ** 2.2 for c in hex_rgb(hexv)], 1)
        mul = nt.nodes.new("ShaderNodeVectorMath"); mul.operation = "SCALE"
        nt.links.new(rgb.outputs[0], mul.inputs[0]); nt.links.new(sep.outputs[channel], mul.inputs["Scale"])
        if total is None:
            total = mul
        else:
            add = nt.nodes.new("ShaderNodeVectorMath"); add.operation = "ADD"
            nt.links.new(total.outputs[0], add.inputs[0]); nt.links.new(mul.outputs[0], add.inputs[1])
            total = add
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(total.outputs[0], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    mat.use_backface_culling = False
    if transparent:
        mat.surface_render_method = "BLENDED"
    mat["mazat_colors"] = list(colors)
    mat["mazat_transparent"] = transparent
    return mat


def mirror(p):
    return V(-p.x, p.y, p.z)


def armature(style, heads):
    data = bpy.data.armatures.new("Wings " + STYLES[style]["label"])
    obj = bpy.data.objects.new(data.name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for side, sign in SIDES:
        for name in BONES:
            eb = data.edit_bones.new(f"Wing_{side}_{name}")
            head = heads[name] if sign > 0 else mirror(heads[name])
            children = [c for c, p in PARENT.items() if p == name]
            if children:
                tail = heads[children[0]]
                tail = tail if sign > 0 else mirror(tail)
            else:
                parent = heads[PARENT[name]]
                d = (heads[name] - parent).normalized() * 0.03
                tail = head + (d if sign > 0 else mirror(d))
            eb.head, eb.tail, eb.roll = head, tail, 0.0
        for name in BONES:
            if PARENT[name]:
                data.edit_bones[f"Wing_{side}_{name}"].parent = data.edit_bones[f"Wing_{side}_{PARENT[name]}"]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return obj


def mesh_object(style, part, arm, mat):
    me = bpy.data.meshes.new("Wings " + STYLES[style]["label"])
    obj = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    deform = bm.verts.layers.deform.verify()
    groups = {}
    for side, sign in SIDES:
        for name in BONES:
            groups[f"Wing_{side}_{name}"] = obj.vertex_groups.new(name=f"Wing_{side}_{name}").index
    for side, sign in SIDES:
        verts = []
        for co, w in zip(part.co, part.weights):
            v = bm.verts.new(co if sign > 0 else mirror(co))
            for name, value in w.items():
                v[deform][groups[f"Wing_{side}_{name}"]] = value
            verts.append(v)
        for a, b, c in part.tris:
            tri = (verts[a], verts[b], verts[c]) if sign > 0 else (verts[a], verts[c], verts[b])
            try:
                f = bm.faces.new(tri)
            except ValueError:
                continue
            for loop, idx in zip(f.loops, (a, b, c) if sign > 0 else (a, c, b)):
                loop[uv_layer].uv = part.uv[idx]
            f.smooth = True
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


# ---------------------------------------------------------------- flight modes
def rot(axis, degrees):
    return Quaternion(V(*axis).normalized(), math.radians(degrees))


def mirror_q(q):
    return Quaternion((q.w, q.x, -q.y, -q.z))


# Local rotations for the left wing, in the parent's rest-aligned frame (Blender axes). Each mode
# is a list of (time in seconds, pose). Missing bones keep their rest rotation.
def modes(style):
    fairy = style == "fairy"
    feathered = style == "feathered"
    spread = 0.55 if fairy else 1.0

    def folded(t=0.0):
        breathe = math.sin(t * 2 * math.pi / 3.0)
        if fairy:
            return {"Root": rot((0, 0, 1), 58 + 2 * breathe) @ rot((0, 1, 0), 12)}
        return {
            "Root": rot((0, 0, 1), 62 + breathe) @ rot((0, 1, 0), 28),
            "Arm": rot((0, 1, 0), -38),
            "Fore": rot((0, 1, 0), 112 if feathered else 118),
            "Hand": rot((0, 1, 0), -70 if feathered else -96),
            "Finger1": rot((0, 1, 0), 18 if feathered else 34),
            "Finger2": rot((0, 1, 0), 8 if feathered else 16),
            "Finger3": rot((0, 1, 0), -4),
        }

    # The authored rest pose is already the open wing. Open only breathes around it.
    def opened(t=0.0):
        breathe = math.sin(t * 2 * math.pi / 3.0)
        return {
            "Root": rot((0, 0, 1), -3 + 1.5 * breathe) @ rot((0, 1, 0), 3 - 2 * breathe),
            "Hand": rot((0, 1, 0), 2 * math.sin(t * 2 * math.pi / 3.0 - 0.8)),
        }

    def flap(t):
        period = 0.24 if fairy else 0.9
        phase = 2 * math.pi * t / period
        s = math.sin(phase)
        lag = math.sin(phase - 0.9)
        # Positive turns about +Y lower the left wing. The stroke is centred below the rest
        # pose, which already holds the wing raised.
        amp, centre = (28, 4) if fairy else (36, 16)
        return {
            "Root": rot((0, 0, 1), -4 + 6 * math.cos(phase)) @ rot((0, 1, 0), centre - amp * s),
            "Arm": rot((0, 1, 0), -(0 if fairy else 16) * lag),
            "Fore": rot((0, 1, 0), 0 if fairy else -14 * lag + 8 * (1 - s) / 2),
            "Hand": rot((0, 1, 0), 0 if fairy else -18 * lag),
            "Finger1": rot((0, 0, 1), 0 if fairy else 8 * math.cos(phase)),
        }

    # Glide lowers the wing towards level and spreads the fingers, with a slow lift.
    def glide(t):
        phase = 2 * math.pi * t / 3.0
        s = math.sin(phase)
        return {
            "Root": rot((0, 0, 1), -8 + 2 * s) @ rot((0, 1, 0), (10 if fairy else 22) - 4 * s),
            "Arm": rot((0, 1, 0), 6 * spread + 3 * math.sin(phase - 0.6)),
            "Fore": rot((0, 1, 0), -4 * spread + 2 * math.sin(phase - 1.2)),
            "Hand": rot((0, 1, 0), -6 * spread + 3 * math.sin(phase - 1.8)),
            "Finger1": rot((0, 1, 0), -8 * spread),
            "Finger3": rot((0, 1, 0), 10 * spread),
        }

    return {
        "folded": (3.0, folded),
        "open": (3.0, opened),
        "flap": (0.24 * 5 if fairy else 0.9, flap),
        "glide": (3.0, glide),
    }


def bake_actions(style, arm):
    """One Blender action per flight mode, keyed every frame at 30 fps, looping."""
    rest = {pb.name: pb.bone.matrix_local.to_quaternion() for pb in arm.pose.bones}
    arm.animation_data_create()
    actions = {}
    for mode, (duration, pose) in modes(style).items():
        action = bpy.data.actions.new(f"{STYLES[style]['label']} {mode}")
        arm.animation_data.action = action
        frames = max(2, int(round(duration * 30)) + 1)
        for f in range(frames):
            t = f / 30.0
            local = pose(t if f < frames - 1 else 0.0)
            for side, sign in SIDES:
                for name in ANIMATED:
                    q = local.get(name, Quaternion())
                    if sign < 0:
                        q = mirror_q(q)
                    bone = f"Wing_{side}_{name}"
                    r = rest[bone]
                    pb = arm.pose.bones[bone]
                    pb.rotation_quaternion = r.inverted() @ q @ r
                    pb.keyframe_insert("rotation_quaternion", frame=f + 1)
        action["mazat_mode"] = mode
        action["mazat_style"] = style
        action.use_fake_user = True
        actions[mode] = action
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion = Quaternion()
    return actions


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    only = None
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if args:
            only = set(args)
    for i, (style, info) in enumerate(STYLES.items()):
        if only and style not in only:
            continue
        heads = info["heads"]
        cv = paint(style, heads)
        img = image(f"wing-{style}", cv.rgba())
        preview = image(f"wing-{style}-preview", cv.preview(info["colors"]), non_color=False)
        preview.use_fake_user = True
        mat = material(style, img, info["colors"], style == "fairy")
        arm = armature(style, heads)
        arm["mazat_style"] = style
        arm["mazat_label"] = info["label"]
        obj = mesh_object(style, BUILDERS[style](heads), arm, mat)
        obj["mazat_style"] = style
        bake_actions(style, arm)
        arm.location.x = i * 2.0  # spread the styles out in the file
        print("STYLE", style, len(obj.data.vertices), "vertices", len(obj.data.polygons), "faces")
    out = os.path.join(HERE, "wings.blend")
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    print("SAVED", out)


main()
