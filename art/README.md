# Mazat art sources

This folder holds the sources and scripts behind assets in `public/library` that were made or
converted in Blender 5.3 rather than exported from VRoid Studio. Blender files (`*.blend`) are
committed here; their `.blend1` backups are not.

Only content that may be shared publicly belongs here: Mazat's own work, or third-party work under a
license that allows redistribution (for example CC BY, with credits in
`public/library/motion/CREDITS.txt`). Never add files from packs whose license forbids
redistribution, such as Fab Standard License packs. Keep those packs outside the repository.

## Motion clips

`tools/retarget_ue5.py` retargets Unreal Engine 5 mannequin animation (FBX) onto Mazat's VRM humanoid
motion format. The older UE4 mannequin skeleton also works. It writes `public/library/motion/<id>.bin`
and adds or replaces the clip's entry in `public/library/motion/index.json`.

The FBX packs themselves are not in the repository. Download each one from the source listed in
`CREDITS.txt`, extract it into one folder per pack, and pass the folder that holds them as `--sources`.
Each file in `motion/` lists one pack's clips: its folder name, the FBX file, the Mazat clip id and
the English label. Labels are translated in `src/locales`.

```powershell
blender -b --factory-startup --python art/tools/retarget_ue5.py -- art/motion/animaster.json --sources D:/packs
blender -b --factory-startup --python art/tools/retarget_ue5.py -- art/motion/vernac.json --sources D:/packs --only crowd-idle-002
node tools/library-lock.mjs --update
```

Run the commands from the repository root. Each run prints one line per clip; a clip that cannot be
converted is reported with `SKIP` and left out of the index.

How the retarget works:

- Both skeletons are compared in a T-pose. The mannequin's A-pose is turned into a T-pose by aiming
  each arm, leg and finger bone along the matching Mazat bone, and by turning each forearm so the
  palm faces the same way as Mazat's. The spine, neck, head and feet keep their natural shape.
- Mazat's rest directions come from `tools/vrm-rest.json`. To refresh them, export the Mika template
  with the Anime body (`node tools/create.mjs`) and run
  `blender -b --factory-startup --python art/tools/vrm_rest.py -- <mika.vrm> art/tools/vrm-rest.json`.
  This needs the VRM format add-on for Blender.
- Every frame is sampled at 30 fps and stored as each bone's rotation relative to its parent, plus
  the hips height scaled to Mazat's Anime body.
- Motion capture takes often open and close with the actor holding a T-pose: both arms level,
  straight out to the side, elbows straight. With `"trimCalibration": true` the clip starts half a
  second after both arms come down from it, or 1.5 seconds after it if they don't, and ends the
  same way before the closing one. A clip can then be capped with `maxSeconds`.
- A clip whose last frame differs from its first is shortened by 0.6 seconds, and that end is
  blended into its start so it loops without a jump.
- Some FBX files import lying down, sometimes with the rest pose and the animation on different
  axes. Each is turned upright in whole 90-degree steps first, and the run prints `TURN` for it.

Clips whose id starts with `npc-` show under Character idles in the Motion tab, and those starting
with `crowd-` under Crowd idles.

## Wings

`wings/build_wings.py` models, paints and rigs the four wing styles (feathered, bat, fairy and dragon)
and keys their flight modes, then saves `wings/wings.blend`. Everything is built from the script, so
change the script rather than the .blend. `wings/export_wings.py` writes the editor's data to
`public/library/wings/`.

```powershell
blender -b --factory-startup --python art/wings/build_wings.py
blender -b --factory-startup --python art/wings/export_wings.py
node art/wings/compose_previews.mjs exports/wing-previews
blender -b --factory-startup --python art/wings/render_thumbnails.py -- exports/wing-previews
node tools/library-lock.mjs --update
```

Pass style names after `--` to rebuild only those styles. The last two steps refresh the trait
thumbnails in `public/library/pieces/wings-<style>.webp` and need the VRM format add-on.
`wings/preview_wings.py -- <vrm> <style> <out.png> [mode] [seconds]` renders a quick four-view sheet
of the Blender wings mounted on any VRM.

The other 60 wing sets come from Character Lab. `wings/import_lab.mjs` runs its generator and motion
code unchanged and repackages the result. Its vertex colors become a small texture with one texel per
vertex, and its seven-joint chain keeps its own motion on every joint, with no springs, plus a still clasp. It also writes
`src/lab-wings.json`, which fills the picker. Thumbnails are back views of the built characters.

```powershell
node art/wings/import_lab.mjs F:/dev/CharacterLab
node tools/library-lock.mjs --update
```

How the wings work:

- Each side has 13 bones from `Wing_<side>_Root` on the upper chest out to three finger tips. The
  root, arm, forearm, hand and the three fingers carry the flight modes. Each finger ends in a
  two-joint spring chain for the feather and membrane tips.
- Every style is built against the female starter's upper chest. Mazat measures the back of each
  body and seats the roots there, and scales the wings with the body's height. Sculpt changes move
  the roots with the back.
- The texture is channel paint: red, green and blue mark where the primary, secondary and accent
  colors go, already shaded, and alpha is coverage. The editor mixes in the three wing colors.
- Folded, Open, Flap and Glide are keyed in Blender at 30 fps as loops and stored as quaternions per
  animated bone. The editor previews them in the Motion tab, and every exported VRM carries them as
  glTF clips named "Wings Folded" and so on, with the chosen rest pose's clip first.

## Garments

Mazat's own garments are made from the stock body itself. Each one is a short file in
`fashion/garments/` named after its catalog id: its slot, its names (the garment, then one per part
when it has several) and default tints, a `build()` that shapes the parts and a paint function per
part. The shared pieces are in `fashion/kit.mjs`: the bodies and their landmarks, `topShell` and
`pantsShell` for cutting tops and trousers from the skin, necklines, and extra parts such as
`campCollar`, `tubeSkirt`, `band` and `loweredHood`.

One command builds garments and does every step after:

```powershell
node art/fashion/make.mjs Tops-hoodie Bottoms-midi-skirt
```

It builds the named garments (all of them when none are named) into `public/library/`, adds their
names to `src/wardrobe.json` and their tints to `src/wardrobe.js`, measures the fit-slider ranges in
`src/fashion/cuts.json`, records the new ids for releases, renders thumbnails and preview sheets in
Blender, updates the library lock and runs the fashion tests. Sheets go to
`exports/garment-previews/<id>/`: each body at rest and the female starter walking. `--no-render`
and `--no-test` skip those steps. Blender needs the VRM format add-on and is found on PATH or in
`BLENDER`.

To work on garments live, run the workshop (`npm run workshop`, see the main README) and leave it
open. Saving `art/fashion/garments/<id>.mjs` rebuilds that garment and its slider ranges in a few
seconds, and the open editor dresses the character again in place. Saving `kit.mjs` or
`geometry.mjs` rebuilds them all. A new garment, or new names or tints, reloads the page and keeps
the character. When it looks right, run `make.mjs <id>` for the thumbnail, the lock and the tests.

`fashion/build_garments.mjs --only <id>` rebuilds without the other steps, and `--preview <folder>`
writes there instead of the library, with the built shapes in `shapes.json`.

How the garments are built:

- Astrid and Rimor share the skin's triangles and UVs, so each garment is cut once and placed on both
  rigs vertex for vertex. Its skin weights come from the body vertices it was cut from.
- `inflate` lifts the cloth along the body's normals and lets it rise toward its neighbours more
  readily than it sinks, so it bridges hollows. `hang` drops the torso straight down from the
  widest point above it, so a top falls from the bust instead of following the waist.
  `smoothSleeves` turns sleeves into tubes around the arm. A short Taubin pass clears the leftover
  noise without shrinking the cloth.
- Skirts are tubes that never narrow on the way down, skinned from the hips into the thighs.
- Rows carry `scripted: true`, so the editor does not add the volume it gives stock skirts and
  shorts. Outerwear sits well clear of tops, because layering only moves tops outside bottoms.
- Maps are painted a light neutral, so tints and dye zones (primary, secondary and accent) set the
  colors.

## Protective hairstyles

The 33 protective styles (cornrows, box braids, twists, locs, knots, puffs, buns, ponytails, a wig, a
weave and a headwrap) are stored as guide paths and woven into braids, twists and curls by
`src/groom.js` when a character is built. One guide file serves both bodies and the Anime, Chibi and PS2
builds, which use fewer segments.

```powershell
node art/hair/build_hair.mjs cornrows box-braids
node art/hair/preview.mjs exports/hair-previews cornrows box-braids
node art/hair/make_thumbnails.mjs cornrows box-braids
node tools/record-compatibility.mjs
node tools/library-lock.mjs --update
```

Leave the names out to do all of them. `--keep-caps` on the build skips repainting the scalps when only
the shapes changed. A changed scalp gets a new file name, so delete the old PNG before updating the lock.
`preview.mjs` draws front, side and back without Blender and takes `--body Male`, `--build Chibi` and
`--tone`. Thumbnails need Blender with the VRM format add-on, on PATH or in `BLENDER`.

- `hair/styles.mjs` has one entry per style. `hair/kit.mjs` holds the shared moves: `hang` a strand from
  the scalp past the shoulders, `slick` hair to a tie, `coil` a bun, `tie` and `babyHairs`.
- `hair/head.mjs` measures both stock heads and shoulders, so strands stay clear of either body.
- The build prints triangles for Anime, Chibi and PS2. Tests allow 35,000, 20,000 and 15,000. Strands that
  mostly lie under others are marked `u` and get a cheaper mesh. A longer `p` (the weave's repeat) is the
  quickest way to lighten a style with many fine braids.
- `hair/cap.mjs` paints each scalp. Gray is the hair's shade and red marks a parting, which the composer
  fills with the character's skin tone. A scalp chosen under Hairline replaces it.
- New names go in `src/hairstyles.json`, and new group names in every file of `src/locales`.
- These styles follow the head and have no spring bones, like the other swapped hair.
