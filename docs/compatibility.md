# VRM 1.0 shader compatibility

## Style checks on 17 December 2026

Read the [agent import skill](../.agents/skills/import-mazat/SKILL.md) for the commands and troubleshooting steps. The Windows check used Akane (Anime), Momo (Chibi) and Nox (PS2). The exported VRMs had identical SHA-256 hashes across the three game kits. Blender read the same files from the Three.js kit. All twelve cases produced a portrait. The comparison used each exported model's Mazat reference in its rest pose. Only Three.js was evaluated for pixel equality.

| Tested configuration | Anime · Akane | Chibi · Momo | PS2 · Nox |
| --- | --- | --- | --- |
| Three.js 0.180.0 + three-vrm 3.6.0 | Exact PNG pixel match, blink passed | Exact match, blink passed | Exact match at 216 × 252, blink passed |
| Blender 4.3.2 EEVEE + VRM format 3.4.2 | 16 MToon materials, slightly lighter contours | 17 MToon materials, white sleeves restored by helper | 21 source materials, editable faceted nodes, softer edges |
| Unity 6000.3.12f1 URP 17.3.0 + UniVRM 0.131.5 | Humanoid, 16/16 MToon slots | Humanoid, 17/17 MToon slots, finer hair lines | Humanoid, 21/21 source slots, generated PS2 materials, grainier hair highlights |
| Unreal 5.5.4 D3D12 + VRM4U v1.2026.12.11 | Studio rig reopened, dress embroidery intact | Studio rig reopened, thicker dark hair accents | Studio rig reopened, faceted lighting and cool rim, different hair glints |

- Keep the generated scene or mesh for PS2. The raw VRM carries geometry, textures, vertex colors and MToon fallback. Only the Three.js loader reproduces the full screen dither. The original PS2 results above used a lower resolution. Current kits use 768 × 896 for all three styles.
- Blender used Standard color management. All three .blend files reopened and rendered with no missing external image files. Each armature had 222 bones. On the strawberry dress the helper clears the unused solid-black 8 × 8 MatCap on the base dress layer only. Clearing every placeholder or changing the outline pass failed to fix the black sleeves.
- Unity's first cold import reported a null Shader. The kit's forced synchronous reimport resolved all three. Check the final per-ID log results and reopen the saved scene. For PS2 retain scene material overrides. Existing scenes are preserved on reinstall.
- Unreal's original VRM4U mesh retains its post-process animation blueprint. The Studio mesh shares its skeleton. For PS2 the custom material uses a fixed portrait-space light and does not respond to game lights.
- Scope covers one template per style in Windows editor or browser renders. The blink test ran in Three.js only. Player builds, other platforms, animation retargeting, moving cameras, custom expressions and the separate Hoyo and Manga shading presets need their own checks.

## Integrate with agent

From Home, choose **Integrate with agent**, pick an engine and select recent characters, templates or local files. **Get integration kit** downloads a ZIP and copies the instructions. Paste them into your agent chat in the target project. Give the agent the ZIP path if your browser saved it outside Downloads.

The kit contains deduplicated VRM 1.0 models, reference PNGs, lighting values, a manifest, an installer and verification scripts. Use a trusted project with a clean working tree or backup and the editor closed. For direct installation extract outside the project and run `python integrate.py "/path/to/project"` with Python 3.10+. Supply `--editor "/path/to/editor-executable"` for a nonstandard installation. For offline desktop setup supply `--dependency "/path/to/archive"`. The installer checks SHA-256 hashes for models and desktop archives. Three.js uses npm.

Original project.godot and .uproject configurations are backed up beside the kit when edited. Existing incompatible files, unsupported versions or an existing Unreal model folder can block setup. The installer can leave partial changes after an error. Inspect logs in the extracted kit before retrying. Keep the kit for Unreal reimport. The generated previews leave the game's startup scene alone. Gameplay controls and retargeting are project-specific.

| Target | Output | Preview |
| --- | --- | --- |
| Godot 4.6.x Forward+ | `res://Mazat/<id>.vrm` | Run `<id>_Preview.tscn` with F6. |
| Unreal 5.9 Windows D3D12 | `/Game/Mazat/<id>/Studio/SK_Studio` | Open the model folder’s MazatPreview map and pilot the CameraActor. |
| Unity 6 URP | `Assets/Mazat/<id>.vrm` | Open the adjacent `<id>_Mazat.unity` scene. |
| Blender 4.3.2 | `<output>/<id>.blend` | Run the optional blender_preview.py command in any current kit README. No integrate.py step needed. |
| Three.js r180 npm | `public/mazat` and `src/mazat/loader.mjs` | Serve public at the site root. Call `await previewMazat(id, canvas)`. Use `loadMazat` and `vrm.update(deltaSeconds)` in gameplay. |

## Matching the Mazat reference

**Unity** uses UniVRM's URP MToon10. Install into an active Universal Render Pipeline project using the Universal Renderer. The installer checks the active pipeline, reimports VRMs to avoid stale built-in shader bindings and enables UniVRM's outline feature on the default renderer if absent. It backs up that renderer in the extracted kit before adding the feature. This affects MToon objects in all scenes using that renderer. An explicitly disabled feature is left alone and reported. Other quality tiers with separate renderers need the same feature.

The generated Unity scene has a warm key scaled by 1.85/π, neutral ambient fill, high-quality SMAA and a volume that disables filmic tonemapping. Carry those settings into the destination scene to match the reference. The volume is local to the generated scene and the game’s existing scenes are left intact.

**Unreal** keeps the imported VRM4U skeletal mesh with its original MToon Lit materials for dynamic lighting. The separate Studio/SK_Studio mesh shares its skeleton. The generated materials read the imported base, shade and emission textures and use a fixed studio key with hemisphere fill. Edit the Direction vector and Settings parameters in the material instances to change light direction, shading shift, toon sharpness and key intensity. The camera disables filmic tone mapping, bloom, gamut expansion and vignette. Pilot the preview camera to compare the result.

Studio shading uses a view-dependent contour inside the silhouette. Fine lines can differ from the web outline pass. World lights, cast shadows, normal maps, matcaps and specialized VRM effects are outside this simplified shader. Keep the original for those uses. A fresh kit produces a new preview. Setup stops if the Unreal destination already exists to protect local changes.

## Earlier importer results on 16 December 2026

Tested locally on Windows with an RTX 4090 on 16 December 2026. Each engine loaded the same four self-contained VRMs. Each row below describes an actual render. The results cover editor or browser rendering. Standalone game builds, other operating systems, mobile GPUs, animation retargeting and physics still need separate testing.

**Use a VRM 1.0 importer with MToon support.** Mazat embeds texture maps and MToon material parameters. The target engine provides its own shader implementation, lights, camera and tone mapping. Preview backgrounds, lighting and animation clips stay in Mazat.

| Target and importer | Result across the four fixtures | What to check |
| --- | --- | --- |
| Three.js r180 + [three-vrm 3.6.0](https://github.com/pixiv/three-vrm) | Pass. All 25 skinned material bindings on Akane and 23 on Chibi used MToon, including 9 and 8 outline bindings. Head lookup and an actual blink worked. | Register VRMLoaderPlugin. Plain GLTFLoader drew the same Anime mesh but produced zero MToon bindings, zero outline passes and no VRM expression manager. |
| Unity 6000.3.12f1 + URP 17.3.0 + [UniVRM 0.131.5](https://github.com/vrm-c/UniVRM/releases/tag/v0.131.5) | Pass. Humanoid Animator, 57 blend shapes and supported VRM10/Universal Render Pipeline/MToon10 shaders on 16 of 16 active slots for Akane and 15 of 15 for Chibi. | Use the VRM 1.0 package. The first batch camera readback had a cyan cast. A warm-up render before readback resolved it. Inspect hair lines at game resolution. Check that the MToon outline pass is enabled. |
| Godot 4.6.3 Forward+ Vulkan + [godot-vrm e15199f](https://github.com/V-Sekai/godot-vrm/tree/e15199f) | Pass with stock add-ons and the Mazat companion. Three mesh instances, one skeleton, 57 blend shapes, 16 of 16 and 15 of 15 MToon surfaces. | Keep the companion enabled for reimport. Hair linework is particularly visible on Chibi. |
| Unreal 5.5.4 D3D12 + [VRM4U v1.2026.12.11](https://github.com/ruyo/VRM4U/releases/tag/v1.2026.12.11) | Pass using the editor importer, including save and reopen. Skeletal meshes, skeletons, 29 material instances and 49 textures for Akane, 15 and 19 for Chibi. Lit parents included opaque, translucent and two-sided variants. | Explicitly select **MToon Lit**. Auto selected **MToon Unlit**. Fix capture gamma before grading. The post-process animation blueprint stayed attached. |

## Soft-tissue motion

Anatomical definition is geometry. It bakes into the VRM and looks the same in every app. Soft-tissue dynamics is a simulation that runs in the Mazat editor. VRM 1.0 has no place for most of its controls.

| Setting | In the project | In the exported VRM |
| --- | --- | --- |
| Anatomical definition | Saved | Baked into the mesh on Anime and PS2 |
| Breast motion, Simulated | Saved | Existing `J_Sec_L_Bust` and `J_Sec_R_Bust` springs get an approximate stiffness and drag for each side |
| Breast motion, VRM springs | Saved | The rig's original springs, unchanged |
| Breast motion, Off | Saved | Those springs are removed |
| Glutes motion | Saved | No motion. The rigs have no gluteal bones and Mazat does not add any |
| Mass, stiffness, attachment, damping, intensity | Saved | Folded into the two spring values above, for breasts only |
| All other controls | Saved | Not portable. VRM springs have no equivalent |

- The complete settings travel as `asset.extras.mazatSoftTissue`. Mazat reads them when it opens that VRM. Other apps ignore them.
- VRM gravity stays at zero because the modelled shape already hangs in gravity. Spring gravity would pull it down at rest.
- The editor moves vertices instead of bones, so humanoid animation is unaffected. While Breast motion is Simulated or Off, the preview holds the bust joints still so that the two systems never add up.
- Collision response covers left against right and the body behind. Arms, hands and held items do not push the tissue.
- Chibi characters have no anatomical definition or soft-tissue motion. Opened VRMs replay settings they carry but cannot be edited.
- The Three.js integration kit does not include the simulation. It plays the exported springs.

## Garment fit

Clothes offers up to five fit sliders per garment: hem length, flare, looseness, sleeve length and sleeve width. They reshape the stock mesh before layering and sculpting, so an exported VRM carries the result as ordinary skinned geometry. The project file keeps the slider values under `fashion`.

- `src/fashion/cuts.json` holds the travel of each control. `node tools/fashion/measure.mjs` measures it on both rigs and `--check` reports a stale file. A range stops before hidden skin would show as a hole, or bare skin would cross newly added cloth.
- The measurement uses the stock bind pose and one garment at a time. Extreme body shapes, deep poses and layered outfits can still clip.
- Chibi keeps saved values without applying them. Imported VRMs have no garment controls. Sets with boots or straps built in have none either.

## Credits and licenses

An opened VRM keeps its authors, credits, license link, permissions and glTF copyright through every edit and export. Mazat warns when those terms limit use, and integration kits list them per model in manifest.json. Characters built from the library get neutral metadata, since the library files name no authors.

## Limb proportions

Leg, torso, neck and arm length and hand and foot size move the skeleton, the mesh and the clothes together. They bake into the VRM as a new rest pose, so every app shows them. Retargeted animation adapts to the new lengths in the usual way. Feet stay on the ground.

## glTF checks

Mazat runs the Khronos glTF validator on an Anime, a PS2 and a Chibi export in its tests, as VRM and as GLB, and expects no errors. Earlier versions wrote outdated bounds for normals and shared buffer views without a stride. Those descriptions are now correct, and the mesh and texture bytes are the same. The validator does not cover the VRM extensions.

## GLB files

**Model details** exports a GLB next to the VRM. It keeps the skeleton, shape keys, textures and clips, and puts the license terms in `asset.extras.vrmLicense` and the humanoid bone names in `asset.extras.humanoid`.

| Feature | VRM | GLB |
| --- | --- | --- |
| Toon shading and outlines | MToon | Left out. Plain lit materials |
| Spring bones | Yes | Left out |
| Expressions | Presets | Shape keys only |
| Humanoid map | Standard | Names in extras only |

The GLB passes the glTF validator. An Anime, a PS2 and a Chibi export loaded in Blender 5.3 and Godot 4.8 on Windows with their bones, shape keys and clips. Unity and Unreal have not been checked.

## Opened animations

Motion can play a .vrma file. It uses body rotations and the height of the hips, scaled to the character's legs. Expressions, gaze and travel across the floor are left out. The clip is for preview and is not saved in the project or the VRM.

## Baked looks

Noir and Clay change the exported textures, so any MToon viewer shows them. Hair tips and decals are baked as well, and stay separate and editable in the project.

## Kit checks on 19 December 2026

Windows, new empty projects. These runs used each kit's own import checks. Renders were compared for Unreal only. The Unity run used an Anime character with bat wings and a sword, a PS2 and a Chibi character.

| Target | Result |
| --- | --- |
| Unity 6000.7.0f1 URP 17.7.0 | Passed. Humanoid rigs, MToon on 15 of 15, 13 of 13 and 13 of 13 materials. |
| Unreal 5.9.0 D3D12 + VRM4U v1.2026.12.11 | Passed import and reopen for Anime with bat wings and a sword, Anime with feathered wings, Anime with a sword, PS2 with bat wings and a sword, and a Chibi. Studio and MToon meshes rendered correctly for all five. |
| Godot 4.6.3 | Passed for Anime and PS2 characters with bat wings and a sword, Anime with feathered wings, Anime with a sword, and a Chibi without clips. |

### Unreal 5.9

Kits target Unreal 5.9 only. Earlier kits targeted 5.5, and the older results above come from 5.5.4. Two VRM4U problems appear in 5.9, and the installer works around both.

- VRM4U changes normal maps while they compile, which crashes the editor. The installer starts the editor with `-asynctexturecompilation=off`. Use the same option for a manual import.
- VRM4U numbers mesh parts by first use, so a model with unused materials gets hair, clothes and wings in the wrong materials. The installer imports a copy from `unreal-models/` with the materials in that order and the unused ones removed. It then compares the triangle count of every material with the VRM.

Dark colors look lighter than in 5.5. The 5.5 picture crushed them. In 5.9 the pixels sampled on the Studio mesh match the scene color before tone mapping.

### Wing and grip clips

None of the three importers keeps the glTF clips usable, so the kits rebuild them. The table compares bones in each engine with the poses in the VRM at several times per clip.

| Target | Where the clips are | Largest difference |
| --- | --- | --- |
| Godot 4.6.3 | AnimationPlayer nodes named Wings and Weapon Grip Right or Left | Under 1 mm and 0.2° |
| Unreal 5.9.0 | `/Game/Mazat/<id>/Clips/AS_*` | Under 0.001 cm |
| Unity 6000.7.0f1 | `Assets/Mazat/<id>_Clips/*.anim` and a mask per grip | Wings none. Fingers under 4°, thumb 19 to 37° |

Godot puts rest keys for every bone a player animates into all of its clips. Each group of bones therefore has its own player. Unity moves Humanoid fingers by muscle, and muscles cannot copy the thumb pose exactly. Only the right-hand grip was measured.
