"""Cut the nine pieces from each Character Lab sheet and restyle them for Mazat.

    python tools/marks/extract-marks.py [--only scr-01] [--preview DIR]

Reads docs/marks and tools/marks/sheets.json, then writes
public/library/marks/<set>-<nn>.png and public/library/marks/index.json.
Needs Python 3 with numpy, Pillow and opencv-python.

Each piece sits in a glass case above a cyan pedestal. The case is found from
the pedestal glow, the glass background is keyed out, and skin that the sheet
painted around a mark is removed. The painterly result is then flattened into
a few cel tones with a clean ink line, so the marks sit with Mazat's toon
shading instead of looking like photographs.
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "library", "marks")
SIZE = 384  # longest side of a stored stamp


def find_cases(rgb):
    """Return the pedestal row and the left/right edges of the nine cases."""
    h = rgb.shape[0]
    y0 = int(h * 0.70)
    sub = rgb[y0:].astype(int)
    cyan = (sub[..., 1] > 170) & (sub[..., 2] > 160) & (sub[..., 1] - sub[..., 0] > 45)
    row = y0 + int(np.argmax(cyan.sum(1)))
    band = cyan[row - y0 - 6 : row - y0 + 6].any(0)
    xs = np.flatnonzero(band)
    runs, start, prev = [], None, None
    for x in xs:
        if start is None:
            start = x
        elif x - prev > 25:
            runs.append((start, prev))
            start = x
        prev = x
    runs.append((start, prev))
    runs = [r for r in runs if r[1] - r[0] > 80]
    if len(runs) != 9:
        raise SystemExit(f"Expected 9 cases, found {len(runs)}")
    return row, runs


def crop(rgb, row, left, right, inset=0.07):
    w = right - left
    x0, x1 = left + int(w * inset), right - int(w * inset)
    y1 = row - int(w * (0.23 + inset))
    y0 = max(0, y1 - int((x1 - x0) * (1.12 - 2 * inset)))
    return rgb[y0:y1, x0:x1]


def lab(rgb):
    return cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(float)


def key_background(tile, threshold=16, dark_glass=False):
    """Alpha from distance to the glass, modelled as a smooth gradient."""
    h, w, _ = tile.shape
    t = tile.astype(float)
    border = np.zeros((h, w), bool)
    b = max(3, w // 40)
    border[:b] = border[-b:] = True
    border[:, :b] = border[:, -b:] = True
    # Fit a plane per channel to the border so a vertical glass gradient keys out.
    ys, xs = np.nonzero(border)
    A = np.c_[xs, ys, np.ones_like(xs)].astype(float)
    yy, xx = np.mgrid[0:h, 0:w]
    bg = np.zeros_like(t)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, t[ys, xs, c], rcond=None)
        bg[..., c] = coef[0] * xx + coef[1] * yy + coef[2]
    d = np.sqrt(((lab(t) - lab(np.clip(bg, 0, 255))) ** 2).sum(-1))
    # Glass glare is lighter teal and low in chroma. Do not count it as art.
    L = lab(t)
    chroma = np.hypot(L[..., 1] - 128, L[..., 2] - 128)
    teal = (t[..., 2] > t[..., 0] + 8) & (t[..., 1] > t[..., 0] + 4)
    d[teal & (chroma < 22)] *= 0.45
    # Shadowed glass inside rings and holes is darker than the fitted gradient.
    # Glowing cyan ink stays: it is bright or strongly coloured.
    if dark_glass:
        d[teal & (L[..., 0] < 120) & (chroma < 30)] *= 0.3
    alpha = np.clip((d - threshold) / 22, 0, 1)
    # The glass case frame can sit on the crop edge.
    e = max(3, w // 45)
    alpha[:e] = alpha[-e:] = 0
    alpha[:, :e] = alpha[:, -e:] = 0
    return alpha


def skin_like(L):
    """Peach to brown skin, or the grey mannequin some sheets use."""
    a, b = L[..., 1] - 128, L[..., 2] - 128
    warm = (a > 2) & (a < 28) & (b > 6) & (b < 42) & (L[..., 0] > 70)
    grey = (np.hypot(a, b) < 11) & (L[..., 0] > 45) & (L[..., 0] < 200)
    return warm | grey


def remove_skin(tile, alpha, kind, force=None, dark=False):
    """Drop the body part painted around a mark, keep the mark itself.

    Shading on the painted body is broad and soft while scars and ink are
    narrow and sharp, so compare each pixel with the local skin around it.
    """
    L = lab(tile)
    solid = alpha > 0.6
    if solid.sum() < 50:
        return alpha
    skin = solid & skin_like(L)
    if force is False or skin.sum() < 50:
        return alpha
    if force is None and skin.sum() < 0.35 * solid.sum():
        return alpha  # a standalone design, nothing to remove
    # Local skin field built from skin pixels only, so dense ink cannot pull
    # it towards the ink colour; broad shading still follows the body.
    field = L.copy()
    field[~skin] = np.median(L[skin], 0)
    for _ in range(2):
        field = cv2.blur(field, (31, 31))
        field[skin] = L[skin] * 0.5 + field[skin] * 0.5
    field = cv2.GaussianBlur(field, (0, 0), 9)
    dl = field[..., 0] - L[..., 0]  # positive where darker than the skin here
    da = L[..., 1] - field[..., 1]
    db = L[..., 2] - field[..., 2]
    if kind == "scar":
        # Scars on skin show up as redder than the skin around them; only
        # very dark pits count by darkness, so body shading is not kept.
        # Darkness only counts where it is also reddish, so the eyes, nose and
        # mouth of a painted head are not mistaken for scars.
        red = 1.0 if dark else np.clip(da / 8, 0, 1)
        mark = np.maximum(0, da - 4) * 2.2 + np.maximum(0, dl - 14) * red
    else:
        mark = np.maximum(0, dl - 12) * 1.4 + np.maximum(0, np.hypot(da, db) - 6) * 1.2
    keep = np.clip((mark - 8) / 12, 0, 1)
    keep = cv2.morphologyEx(keep.astype(np.float32), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    # Black ink can key out against the dark glass, leaving holes in the body.
    # Everything inside the painted body's silhouette counts as solid.
    body = fill_holes((alpha > 0.3).astype(np.uint8))
    inner = cv2.erode(body, np.ones((7, 7), np.uint8))
    # The body's own outline is not part of the mark.
    keep[(body > 0) & (inner == 0)] = 0
    # In holes, keep only near-black ink; anything else there is glass.
    hole = (body > 0) & (alpha <= 0.3)
    ink = hole & (L[..., 0] < 45) & (np.hypot(L[..., 1] - 128, L[..., 2] - 128) < 14)
    keep[hole & ~ink] = 0
    return np.where(body > 0, 1.0, alpha) * keep


def fill_holes(mask):
    h, w = mask.shape
    flood = mask.copy() * 255
    cv2.floodFill(flood, np.zeros((h + 2, w + 2), np.uint8), (0, 0), 128)
    return ((flood != 128)).astype(np.uint8)


def kmeans_colors(pixels, k):
    cv2.setRNGSeed(7)  # the same stamps on every run
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    k = max(1, min(k, len(pixels)))
    _, labels, centers = cv2.kmeans(
        pixels.astype(np.float32), k, None, criteria, 3, cv2.KMEANS_PP_CENTERS
    )
    return labels.ravel(), centers


def stylize(tile, alpha, kind):
    """Flatten into cel tones with an ink line, at twice the source size."""
    scale = 2
    h, w, _ = tile.shape
    big = cv2.resize(tile, (w * scale, h * scale), interpolation=cv2.INTER_CUBIC)
    a = cv2.resize(alpha.astype(np.float32), (w * scale, h * scale), interpolation=cv2.INTER_CUBIC)
    # Smooth the painted texture but keep shapes.
    flat = big
    for _ in range(3):
        flat = cv2.bilateralFilter(flat, 9, 40, 7)
    solid = a > 0.5
    out = np.zeros((h * scale, w * scale, 4), np.uint8)
    if solid.sum() < 20:
        return out
    tones = 4 if kind == "scar" else 5
    labels, centers = kmeans_colors(lab(flat)[solid], tones)
    # Push the tones apart a little and lift chroma for a brighter anime read.
    centers = centers.astype(float)
    mean_l = centers[:, 0].mean()
    centers[:, 0] = mean_l + (centers[:, 0] - mean_l) * 1.15
    centers[:, 1:] = 128 + (centers[:, 1:] - 128) * 1.25
    centers = np.clip(centers, 0, 255)
    palette = cv2.cvtColor(centers.astype(np.uint8)[None], cv2.COLOR_LAB2RGB)[0]
    index = np.full(solid.shape, -1, int)
    index[solid] = labels
    # Clean speckles: majority filter on the tone map.
    idx = index.copy()
    idx[~solid] = tones
    idx = cv2.medianBlur(idx.astype(np.uint8), 5).astype(int)
    idx[~solid] = -1
    idx[(idx >= tones)] = int(np.argmin(centers[:, 0]))
    rgb = np.zeros((h * scale, w * scale, 3), np.uint8)
    rgb[solid] = palette[idx[solid]]
    # Ink line: tone boundaries with a real lightness step, plus the silhouette.
    lightness = np.where(solid, centers[np.maximum(idx, 0), 0], 0)
    step = np.zeros_like(solid)
    for dy, dx in ((0, 1), (1, 0)):
        shifted = np.roll(lightness, (dy, dx), (0, 1))
        step |= np.abs(lightness - shifted) > 38
    hard = cv2.GaussianBlur(a, (0, 0), 0.8)
    mask = (hard > 0.5).astype(np.uint8)
    edge = mask - cv2.erode(mask, np.ones((3, 3), np.uint8))
    line = (step & solid) | edge.astype(bool)
    line = cv2.dilate(line.astype(np.uint8), np.ones((2, 2), np.uint8)).astype(bool) & solid
    darkest = palette[int(np.argmin(centers[:, 0]))].astype(float)
    ink = np.clip(darkest * (0.45 if kind == "scar" else 0.3), 0, 255).astype(np.uint8)
    rgb[line] = ink
    # Crisp, slightly antialiased cutout.
    edge_alpha = np.clip((hard - 0.35) / 0.3, 0, 1)
    out[..., :3] = rgb
    out[..., 3] = (edge_alpha * 255).astype(np.uint8)
    out[~solid & (edge_alpha < 0.05), :3] = 0
    return out


def trim(rgba, pad=6):
    ys, xs = np.nonzero(rgba[..., 3] > 8)
    if not len(xs):
        return rgba
    y0, y1 = max(0, ys.min() - pad), min(rgba.shape[0], ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(rgba.shape[1], xs.max() + pad + 1)
    return rgba[y0:y1, x0:x1]


def fit(rgba):
    h, w = rgba.shape[:2]
    s = SIZE / max(h, w)
    if s >= 1:
        return rgba
    return cv2.resize(rgba, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--preview")
    args = ap.parse_args()
    sheets = json.load(open(os.path.join(ROOT, "tools", "marks", "sheets.json"), encoding="utf8"))
    os.makedirs(OUT, exist_ok=True)
    catalog = {"sets": [], "marks": []}
    previews = []
    for s in sheets["sets"]:
        if len(s.get("skip", [])) < len(s["pieces"]):
            catalog["sets"].append({"id": s["id"], "kind": s["kind"], "label": s["label"]})
        for n, (label, region) in enumerate(s["pieces"], 1):
            if n in s.get("skip", []):
                continue
            catalog["marks"].append({
                "id": f"{s['id']}-{n:02d}", "set": s["id"], "kind": s["kind"],
                "label": label, "region": region, "file": f"marks/{s['id']}-{n:02d}.png",
            })
        if args.only and s["id"] != args.only:
            continue
        rgb = np.asarray(Image.open(os.path.join(ROOT, "docs", "marks", s["sheet"])).convert("RGB"))
        row, runs = find_cases(rgb)
        made = []
        for n, (left, right) in enumerate(runs, 1):
            if n in s.get("skip", []):
                continue
            tile = crop(rgb, row, left, right, s.get("inset", 0.07))
            force = s.get("skin")
            if "skinPieces" in s:
                force = n in s["skinPieces"]
            alpha = remove_skin(tile, key_background(tile, s.get("key", 16), s.get("darkGlass", False)), s["kind"], force, s.get("dark", False))
            stamp = fit(trim(stylize(tile, alpha, s["kind"])))
            Image.fromarray(stamp, "RGBA").save(
                os.path.join(OUT, f"{s['id']}-{n:02d}.png"), optimize=True
            )
            made.append(stamp)
        print(s["id"], "ok")
        previews.append((s["id"], made))
    if not args.only:
        # Remove stamps this tool made earlier for pieces now skipped.
        wanted = {os.path.basename(m["file"]) for m in catalog["marks"]}
        for name in os.listdir(OUT):
            if name.endswith(".png") and name[:3] in ("scr", "tat") and name not in wanted:
                os.remove(os.path.join(OUT, name))
        with open(os.path.join(OUT, "index.json"), "w", encoding="utf8", newline="\n") as f:
            json.dump(catalog, f, indent=1)
            f.write("\n")
    if args.preview:
        os.makedirs(args.preview, exist_ok=True)
        for sid, made in previews:
            cell = 200
            sheet = Image.new("RGB", (cell * 9, cell), (224, 190, 170))
            for i, stamp in enumerate(made):
                im = Image.fromarray(stamp, "RGBA")
                im.thumbnail((cell - 8, cell - 8))
                sheet.paste(im, (i * cell + 4, 4), im)
            sheet.save(os.path.join(args.preview, f"{sid}.png"))


if __name__ == "__main__":
    sys.exit(main())
