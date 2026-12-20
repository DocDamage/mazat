> **Current revision:** The complete-kit physics and mixed-scene implementation supersedes the historical integration commands, stress results and manual adapter wiring below. See the current PHYSICS_MIXED_SCENE_REVISION.md in docs/creatures (installed) or docs (kit).

# MAZAT V6 — animated equipment collision, deformation and rigid clearance
**Target:** DocDamage/mazat, feature/lighting-vfx-motion. This is an extension of the V5 creature/rider/combat implementation. Apply on a separate clean branch, not main. All three style families — Sculpt, PS2 and Chibi — retain their existing body mesh, normalized humanoid, raw skeleton, morphs, materials, weapon sockets, grip data and VRM recipes. No new humanoid skeleton is required.

## 1. Architecture and actual branch compatibility

The audited branch already composes clothing into separate material primitives named `_CLOTH`, hair into hair material primitives (including PS2 lock extras), body and face skin into `_SKIN` materials, and fitted weapons into single-joint skins with `mazatWeapon` metadata. It includes existing `clearance.js` for weapon pose adjustment. Do not replace these features or feed already-deformed positions back to the composer. V6 uses runtime geometry, after MAZAT playback, existing IK, morph expression updates and VRM spring-bone updates.

| Module | Responsibility |
| --- | --- |
| src/creatures/collision/roles.js | Safe role discovery, explicit glTF extras, profiles. Never deform skin. |
| surface.js | Current posed/skinned/morphed vertices, exact triangle BVH, nearest surface, oriented local shell, segment crossings, refit, weapon capsule and swept segment tests. |
| skin.js | Private geometry clone; map world corrections into pre-skin coordinates by inverse blended affine matrix. Keep skin weights and morph deltas unchanged. Restore original geometry on disable/rebuild. |
| solver.js | Pose-following positional constraints for stretch, bend links, coincident UV seams, self-particle spatial hash, pin weights, temporal lag, underwater drag, bounded per-vertex displacement, rigid plate translation. |
| runtime.js | Selected visible/effective mesh roles, body/creature/weapon collider layering, budget limits, failure diagnostics, fixed-step creature/armor weapon checks, transient equipment solver, teardown. |
| three/combat-rig.js | Existing bounded wrist clearance against actual creature and rigid equipment, prefer smooth feasible correction; use validated bounded candidate if interpolation collides. |
| mounted-combat/rider-clips.js | Reauthored lateral air and underwater lance/thrust tracks. No timing or active-window changes. |
| three/runtime.js | Capture pose, block invalid strike, compensate moving-mount root in swept tests, post-VRM update equipment solver. |
| three/panel.js | Collision enable/disable + existing refresh diagnostics. |
| three/asset.js | Hide explicit collision-only proxy meshes immediately (also when paused). |
| tools/collision | Blender authoring, proxy generation/export, synthetic fixture, actual creature surface and project VRM verification. |

### Update ordering

1. Advance creature simulation and animation/foot IK; sample actual saddle/hand/foot sockets.
2. Apply rider pose and contact IK. Grip stays attached; weapon clearance checks the mount surface and plate armor against original body capsule checks.
3. If the corrected strike remains obstructed or its relative swept path crosses the mount, veto damage for that step. Keep the failure visible in diagnostics; do not secretly hide or teleport a weapon.
4. Existing MAZAT playback updates pose, expressions, humanoid raw skeleton and VRM hair spring bones. The existing softTissue update then modifies original body/garment streams. V6 runs only after both in preview.draw.
5. Refresh source position and normal attributes on every step (including liveSculpt/tissue changes), read original skinned/morphed world positions, then project rigid plates, cloth and hair against body, mount, weapon and already corrected inner layers.
6. Convert corrections to the clone's bind-space position attribute. Render private geometry; original model remains untouched. Recompute normals only if explicitly configured and no morph-normal or tangent data exists.

This is a positional collision/deformation system, not full continuous cloth FEM/XPBD, voxel collision or a guarantee against all intersections. It uses point surface queries and sampled weapon capsules, bounded shell depths, previous-frame particle positions, a local outward-normal test and self-particle separation. Deep penetrations, fast deforming wing edges, thin nonmanifold meshes, complex garment folds and moving triangle crossings between frames may require authored collision proxies or corrective shapes. Body skin removed by the existing wardrobe composer cannot be recovered from visible triangles: use an untrimmed fitted body collision-only proxy when necessary. Never silently enlarge the avatar or erase geometry to pass. Cloth edges and faces can intersect between vertices. Final visual review is mandatory.

## 2. Safe installation
From extracted V6 kit, after creating a new branch from your intended MAZAT checkout:
```sh
npm ci
npm test
node tools/install-creature-kit.mjs /path/to/mazat --upgrade-v5
node tools/install-creature-kit.mjs /path/to/mazat --upgrade-v5 --apply
```
Use --upgrade-v4, --upgrade-v3, --upgrade-v2 only for exact older kit files; use no upgrade flag on untouched checkout. Installer preflights exact anchors and SHA256; exits on local modifications. Never force overwrite. Review git diff; run project's npm test, npm run test:creatures, build and existing V5 verification. No repo writes/push performed by author of this ZIP. Install default V5 creatures as before; optional proxy-equipped GLBs are separate, not in the code installer. Run `node tools/collision/install-proxy-assets.mjs /path/to/mazat /path/to/extracted-kit` for dry-run, add `--apply` only after review. The exact V5 hashes and catalog entries are checked. Review and test the candidates before replacing a library asset and refresh its actual library hash/manifest per project asset installer.

## 3. Asset roles and authoring policies
glTF extras may be on a mesh or its node parent:
```json
{"mazatCollision":{"role":"cloth","margin":0.006,"limit":0.065,"layer":1}}
```
Supported roles body, cloth, hair, armor, weapon, ignore. Explicit role overrides detection. `colliderOnly:true` for hidden body/creature proxies, which MUST preserve existing skin binding and actual proportions. Proxies stay invisible. Creature collider-only meshes replace visible creature triangle fields only when present; therefore proxy coverage of all wings, legs, head, tail, saddle and body is required. Do not mix untagged decorative proxy objects. Mixed role multi-material mesh is not guessed: split into separate primitives. Avoid applying cloth simulation to painted textures on skin. Skinned clothing is snug; gravity/drag is pose-relative lag rather than a full physical system. Add `_MAZAT_PIN` POINT/FLOAT attribute (0 free, 1 pinned), accepted lower-case on GLTFLoader. Use continuous values at roots, waistline, shirt cuffs and cape attachment. If not supplied no vertex hard-pins, so artist-author pins for production. Rigid plates must be rigid nodes or exactly one deform bone per plate; split multi-bone plate mesh into overlapping separate pads/plates, do not bend steel. Soft leather/chain mail set role cloth. A weapon or gauntlet intentionally attached to gripping hand may use `gripHand:"right"` or left to exclude that plate from mounted weapon strike checks; do not exclude the whole arm or torso. Preserve existing fitted Weapon_R/L and hand curl metadata.

### Blender workflow
Use Blender 4.3.2 or project's validated Blender version. No third-party plugin needed; Blender built-in Cloth, Collision, Decimate and Armature suffice for reference pipeline. Do not install unvetted plugins. Open a COPY of your character. Example authoring config:
```json
{"objects":[
 {"object":"Body_Untrimmed","role":"body","margin":0.004},
 {"object":"Cape","role":"cloth","pin":"MAZAT_Pin","layer":1},
 {"object":"Hair_Back","role":"hair","pin":"MAZAT_Pin"},
 {"object":"ShoulderPlate_R","role":"armor","rigidBone":"J_Bip_R_UpperArm"},
 {"object":"Sword","role":"weapon"}
],"proxies":[{"source":"Body_Untrimmed","name":"COL_Body_Untrimmed"}]}
```
Replace names with actual objects/actual rig names; example is NOT a claim these exact objects exist. Verify the bone matches each selected plate; omit rigidBone to validate existing weight assignments only. Explicit rigidBone reweights that plate in the NEW authoring copy. For hair, use ribbon root pins or cut short hair as rigid head-attached geometry if appropriate; do not simulate face lashes or brows. Pin/export custom attributes and extras:
```sh
blender -b source.blend --python tools/collision/author-colliders.py -- config.json collision-copy.blend
blender -b --python tools/collision/blender-fixture.py -- fresh-fixture
blender -b creature-assets/dragon/dragon.blend --python tools/collision/make-creature-proxies.py -- dragon-collision.blend 0.22
```
The Blender cloth modifier produces offline motion; portable runtime GLB does not contain cloth physics. Export clean bind geometry with Cloth/Collision modifiers disabled and export attributes/extras; don't bake one arbitrary sim frame into rest pose. Keep shape keys and armature intact. For a proxy creature use manifest authoring.collection/rig names and original manifest; run tools/collision/export-proxy-creature.py using the proxy blend as source. The separate GLB includes all original actions and explicit collider-only extras. Validate coverage; decimation can undercut curved areas or wing edges. Use a margin and extra hand-authored proxy sections if needed. Optional supplied proxy blend files are generated copies, not modified source creatures.

### Shipping beyond MAZAT
VRM does not standardize cloth/rigid collision simulation. The current MAZAT exporter composes from recipe, not preview clones; keep it unchanged. Before any future live-scene exporter, call collision.clear(), export unmodified source geometry, re-enable/rebuild collision after export. For Godot/Unity/Unreal, port profile values, collider-only skin/proxy, pin weights, layered update order, contact markers and weapon hit logic to native runtime. Do not claim the standalone VRM carries these effects by itself.

## 4. Tests and release gates
Run from archive:
```sh
npm ci && npm test
node tools/collision/verify-creature-surfaces.mjs creature-assets collision-assets/collision-fixture.glb
node tools/collision/verify-creature-surfaces.mjs proxy-creatures collision-assets/collision-fixture.glb --all
node tools/combat/verify-combat.mjs creature-assets
node tools/rider/verify-pairings.mjs creature-assets rider-assets
```
Run from actual MAZAT checkout after install (full project library required):
```sh
node tools/collision/verify-mazat-equipment.mjs public/library public/library/creatures
node tools/collision/verify-mazat-equipment.mjs public/library public/library/creatures --extended --all --recipes=equipment-test-recipes.json
```
The real-avatar harness composes male/female Sculpt/PS2/Chibi, loads actual VRM in Node, checks shared source geometry restoration, pose samples, max extension, residuals and issues. Supply JSON array of saved recipe objects covering actual armor, cape, long hair, boots, gloves, skirts, dress, sword/shield, different physiques and extreme sliders. It intentionally fails when coverage, clearance or fit is insufficient. The --all pass samples clips at 60Hz, with selected mount pose fit; existing pairing verifier exercises moving entry/catch/dismount sockets. Full actual library was not available for execution here; do not mark this release gate passed. Tests are not a replacement for full-speed browser captures or Blender direction/normal assessment.

| QA axis | Required tests |
| --- | --- |
| Three bodies | male/female each, default/long-short limbs, extreme proportions, short/long hair, opaque and alpha garments, modular clothing and painted garments, custom imported VRM |
| Environment | walk/run/takeoff/flight/dive/loop/roll/land, jump/dismount/catch both sides, surface/underwater swim and breach, air and water combat and combo attacks |
| Clothing | cape grazes mount wing, skirt around saddle, cuffs at elbow, knee folding, clothing layering, dropped FPS, teleport, pause/seek, repeated rebuild |
| Hair | scalp pin, head turn, helmet, long hair crossing collar, water lag, high-speed maneuvers, spring-bones first, no duplicate root |
| Armor | plate stays rigid and no extra clipping; distinct plates; collision offset capped; no unapproved automatic reweighting |
| Weapon | grip unchanged; shield/bow geometry; obstructed attacks veto damage, relative motion sweep; no false hits from owner/creature/friendly; inspect draw and recovery |
| Acceptance | no nonfinite positions, missing role/pin/fit reviewed, no source geometry mutations, no shared geometry disposal, no persistent edit to VRM recipe, max residual <=6 mm (ideally <=1 mm on visible contacts), max edge elongation <=25% and review any distortion, no noticeable gaps/flicker/clipping |
| Performance | instrument report.ms and captureCreature time separately; target <=4 ms normal and <=12 ms hard CPU budget on Doc's desktop. Current exact full-resolution CPU field can exceed this target; test proxy coverage and profile before shipping. Split/simplify deforming meshes; tune per role vertex/triangle budget; move pose sampling/BVH/refit to Worker/WASM if needed; do not skip safety-critical contacts silently. |

### Edge cases and known limitations
- Pin/rigid conflicts: recorded residual (pinned roots must not move); adjust authored anchor or collider.
- Geometry rebuild / invisible mesh / switch character: dispose private clone, restore original. Reset deformation state on large pose jumps.
- Unweighted/singular skin: reject or report, do not invert degenerate matrix. Active absolute morphs unsupported; glTF native relative morphs work.
- Body material names may be unrecognized, or painted pieces may share body skin. Explicit tags/coverage required; never classify by shared Body parent alone.
- Oriented normal shell assumes correct outward winding. Open/alpha hair and cloth use previous side. Hidden untrimmed body proxy is required for missing anatomy; no software can collide against a surface that isn't represented.
- Corrections are capped in meters, scaled to actual avatar height; impossible overlaps remain visible and diagnostics identify them. No arbitrary cloth deletion, asset sculpting, weight surgery or weapon bending.
- Debug controls toggle preview correction and mounted surface veto; only use OFF for comparison, not as a release workaround.
- CPU prototype prioritizes correctness over speed. It does not assert every animation, garment or custom character is clip-free. Exact glTF proxy candidate and full real avatar visual tests are required.

## 5. Executed evidence
- 77/77 JavaScript tests, including original 65 and 12 new collision/skin/rig tests; isolated exact V5 upgrade, idempotent dry-run and installed tests passed.
- 5 original generated creature GLBs: 70 animation clips sampled at 3 phases (210 poses, 3,177 nearest/sweep/capsule probes).
- 5 proxy-equipped generated creature GLBs: all 283 supported clips at 3 phases each (849 poses, 16,131 probes). Actual proxy triangle counts horse 1,910; dragon 3,625; griffin 3,436; river drake 3,490; wolf 1,956. The source visible mesh stays in the GLB. Proxy mean refit range 0.78–2.38 ms in the all-clips run, with spikes up to 26.71 ms; this is a collider refit benchmark, not total frame performance.
- 11 full combat scenarios passed on original visual colliders and again on optional proxy colliders, after reauthoring the lance paths. 44 paired transitions and 24 rest-rig fit checks also passed against the proxy assets. The body-fit fixtures are real branch rest-bone metadata plus a compressed Chibi stress fixture, NOT actual composed skin validation.
- Blender 4.3.2 generated actual pin/collision fixture; GLB extras and pin attributes survived Three load. All 5 proxy .blend copies and GLBs exported with real skins and original clip names; regenerated 86 rider actions to match revised runtime tracks. Draco compression warning was nonfatal; uncompressed GLBs exported normally.
- Code installer and optional proxy asset upgrade both dry-run/apply/repeat tested on isolated fixtures. No user repo files changed.
- Full real MAZAT avatars, entire wardrobe, renderer and morph extremes are verification gates, not completed tests. No guarantee of zero clipping, and no guarantee of 60 fps. Corrective shape authoring and per-style/profile fit may remain necessary.
- Validation logs and JSON under validation/ contain exact results. All new source files and scripts in ZIP are executable code (no pseudocode), with the real-avatar runner requiring actual project source/assets.
