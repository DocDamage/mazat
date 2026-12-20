# MAZAT V5 — mounted combat + safe three-build integration
Target repository DocDamage/mazat, branch feature/lighting-vfx-motion. V5 extends the tested V4 kit. This is a standalone private implementation package. It does not modify or push the repository.

## Start here: do not replace the avatar pipeline
The user confirmed the three builds are Sculpt, PS2 and Chibi. Repository branch inspection confirmed:
- src/physiques.js declares these three builds; Sculpt and PS2 share usesSculpt; the original catalog has Female and Male body settings.
- src/chibi.js changes geometry and relocates joints coherently (not merely scale). Therefore use each generated avatar's current normalized humanoid bones.
- src/compose.js is the established creator/export pipeline. Never replace it or edit original body meshes merely to add a combat animation.
- src/weapons.js creates Weapon_R/Weapon_L single-joint fitted sockets, shape UVs/materials and mazatWeapon extras with fitted finger curl/thumb values. Existing code supports sword, wand, pistol and shield; V5 reuses matching sword/shield props. New fantasy lance, spear, bow, hammer and harpoon launcher are preview procedural props; these are NOT yet new permanent MAZAT wardrobe entries.
- src/grips.js already fits fingers around the handle and src/clearance.js already samples held-item/body clearance. Retain these files; the combat adapter uses fitted metadata and an additional per-fixed-tick capsule clearance check, with small wrist correction. It does not promise triangle-accurate garment collision.
- tools/test-weapons.mjs, tools/test-proportions.mjs, tools/test-generation.mjs are existing tests for fitted weapons, morphs, build styles, generated characters. Run those, not just kit tests.

Repository source was read from the branch. Only the normalized rest-bone positions derived from Astrid and Rimor rig metadata are included as geometry-free regression fixtures, no repository meshes or textures. Complete generated avatars were not available locally. No third-party Blender plugin is required; Blender 4.3.2 built-in armature/tools and original code were used. Do not replace existing weights with automatic weights unless a specific asset fails and an artist reviews the repair.

## Deliverable inventory
- V4's five original creature .blend/.glb files and 283 creature actions preserved.
- Rider library expanded from 63 to 86 named actions: 20 weapon/guard actions, 3 kick/stomp/pounce brace actions, 63 previous actions. Total 369 creature + rider actions.
- Rider rig expanded from 22 to 52 animated humanoid bones (+30 optional digits) and 2 non-deforming weapon helper bones, total 54. Existing MAZAT characters keep original skeletons. Reference Blender rig is an authoring QA mannequin, not a replacement avatar.
- 36 executable attack/defense definitions: 8 creature attacks, 20 rider actions, 8 combos.
- src/creatures/mounted-combat: catalog, original rider motion, continuous geometry, damage, projectile simulation, combat controller.
- src/creatures/three: combat adapter, fitted existing avatar weapon reuse, per-avatar mount scaling, clearance proxies, actual runtime/panel integration.
- rider-assets: regenerated action .blend, animated reference GLB, canonical sampled motion JSON, bone map.
- tools/combat/verify-combat.mjs: actual creature GLBs + synthetic normalized rider, moving timelines, replay with targets at measured swing paths.
- tools/combat/verify-body-fit.mjs: actual extracted source-rig rest position fixtures and compressed Chibi proxy.
- tools/combat/verify-mazat-bodies.mjs: **required unexecuted full-project gate**, creates actual Male/Female avatars in Sculpt, PS2, Chibi using compose, loads geometry-only in-memory VRMs, checks skins, mounts, IK errors, sampled deformations, and weapon clearance. --extended exercises limb/hand/foot size extremes in Sculpt and PS2.
- tools/blender/validate-rider-skin.py checks every generated action at five poses, all weight sums, finite evaluated vertices and edge distortions.
- docs/RIDER_ANIMATION_V4.md and previous long-term plans remain applicable where not superseded.

## Step-by-step safe deployment
1. Confirm correct branch, run git status. Commit or stash your OWN pending changes; never auto-stash or overwrite unknown user work. Create new integration branch from feature/lighting-vfx-motion. Keep your previous V4 ZIP and existing VRM exports. No changes on main.
2. Extract V5 OUTSIDE the MAZAT repo. Use Node 24 and existing Three.js. Run from kit:
   npm ci
   npm test
   node tools/creature-assets/verify-assets.mjs creature-assets
   node tools/rider/verify-pairings.mjs creature-assets rider-assets
   node tools/combat/verify-combat.mjs creature-assets
   node tools/combat/verify-body-fit.mjs creature-assets
3. Dry-run code installer, then apply only on clean intended branch. If exact V4 installed:
   node tools/install-creature-kit.mjs C:\dev\mazat --upgrade-v4
   node tools/install-creature-kit.mjs C:\dev\mazat --upgrade-v4 --apply
   For exact V3 use --upgrade-v3; V2 use --upgrade-v2; fresh omit flag. Files with unrecognized changes fail before writing. Preview/playback integration is anchored and idempotent. The installer never commits/pushes.
4. If creature assets not present, install with V3/V4 unchanged GLB library installer after dry run:
   node tools/creature-assets/install-assets.mjs C:\dev\mazat creature-assets
   node tools/creature-assets/install-assets.mjs C:\dev\mazat creature-assets --apply
   Review assets and intentionally update tools/library-lock.json with existing script. No generated rider mannequin is installed as a MAZAT character.
5. From the real MAZAT repository, run original npm test, npm run validate, npm run build, npm run library:check and npm run test:creatures. Then run:
   node tools/combat/verify-mazat-bodies.mjs public/library public/library/creatures
   node tools/combat/verify-mazat-bodies.mjs public/library public/library/creatures --extended
   This runner imports the real MAZAT composer, dependencies and library assets. It cannot run from the extracted kit alone. It outputs JSON and exits nonzero on recorded failures. Save output, fix failures before merge. It removes textures ONLY in a temporary in-memory geometry test copy. Full material/cloth visual QA still mandatory.
6. In browser, create or load real avatars: Male/Female x Sculpt, PS2, Chibi. For each, load all four rideable creatures. Mount both sides, test each locomotion, then combat. Set deep water for underwater; flight altitude high enough. Check fit scale, exact timeline phase, weapon clearance report, health, view front/side/rear. Test clothes, armor, morph extremes and VRM export before/after. If the original asset looks wrong, stop and compare on the untouched branch. Do not edit bind/inverse matrices or original source geometry to mask a bug.
7. Only merge when the real body runner, original tests, actual visual checks and export regression pass. Do not claim compatibility for arbitrary generated bodies without these tests. Keep commits separated: runtime/animation, assets, any optional artist-reviewed mesh corrections. Rollback via Git revert or abandon feature branch, not destructive reset.

## Attack catalog and capability selection
Ground rider: swordSlash, swordBackslash, swordCleave, leftSlash, lanceThrust, hammerSmash, shieldBash, bowShot, guard, parry.
Air rider: airSlash, airBackslash, airLeftSlash, airLance, airBow, shieldBash, guard, parry.
Water rider: waterSlash, waterLeftSlash, waterThrust, waterHarpoon, waterGuard.
Creature: bite/claw (ground or flight), tailSwipe/kick/stomp/pounce (ground), diveStrike (flight), swimBite (swim).
Combos: biteAndSlash, clawAndCleave, stompAndHammer, diveAndLance, airClawAndSlash, airBiteAndBow, swimBiteAndThrust, swimBiteAndHarpoon. Each has its own timing, cost and authored animation track.
Horse and river drake do not fly; griffin cannot swim; wolf remains pet-only (creature attacks allowed, rider combos denied). Mode checks cover actual simulation state; attacks interrupt on mode change or unexpected pairing transition. Takeoff, landing or a roll/loop must complete before attacking; banking and diving during normal flight are allowed. This avoids playing two incompatible full-body moves simultaneously. Future layered maneuvers require additive authored masks.

## Fixed-step ordering and state
At 60 Hz: consume controls, simulate creature and moving targets, validate combat mode, advance master attack clock, seek creature AnimationAction to track-local phase; sample sockets after mixer and foot solver. Evaluate rider pelvis, quaternions, normalized 52-bone pose if available (mandatory 22, digits optional), rein/stirrup IK, weapon hand, fitted existing prop, bounded clearance corrections; sample world weapon volume and creature socket. Resolve contact only during authored active window. Emit attack start/release/hit/complete and damage state. Display exact same corrected weapon geometry in render pose. For simultaneous combos use one parent timeline but intentional per-track offsets and durations; compare actual mixer time, not simply equal elapsed seconds.

A rider attack releases attacking-hand rein contact, preserves other hand and foot contacts; ranged draw removes both hand contacts. Every clip has windup, active/release and recovery keyframes. Weapon closure is optionally sampled on VRM digits; when a matching actual fitted MAZAT weapon is used, its fitted grip metadata wins. Otherwise the original temporary combat prop uses the generic normalized digit pose. Existing incompatible held props are hidden only during mounted preview and restored on dismount/reset. No exported VRM or original mesh is rewritten. Two-handed aiming is authored starting motion, not certified anatomically exact bow-string IK.

## Safe fit and geometry
The V4 strict reach check rejected short limbs rather than stretching them. V5 tries a bounded preview-only uniform mount scale (.48–1.35) if the initial fit fails, using actual measured humanoid reach; applies same scale to gait distance, radius and controller speeds. It never scales the avatar, changes its skin/binds, changes sculpt sliders, or makes an impossible grip pretend to be valid. If every permitted scale fails, reject mounting and report that alternate saddle equipment is required. Fit Mount to Avatar button lets the artist inspect the result before mounting.

Weapon geometry uses the actual normalized hand or MAZAT fitted socket. New preview props scale mildly to measured palm length. Capsule self-clearance uses the avatar's live torso, other arm and leg bone positions, a limited 25-degree wrist search with continuous smoothing, and suppresses damage if the strike proxy overlaps the rider. The real body runner uses actual skinned mesh vertex samples and verifies weight sums; neither system is full triangle/cloth collision. Do not disable safety checks simply to force a hit.

## Hit detection, projectile behavior and defense
Swept weapon capsule vs moving target capsule. Closest finite segment math handles degenerate points, parallel axes and rotating segments; conservative advancement with Lipschitz bound, adaptive fallback, 0.25 mm tolerance. Sweep clips interval to the strike's authored active times even when a step straddles a marker. Target axis endpoints are interpolated from previous/current tick. Broad swept AABB rejects distant candidates. Creature attacks use mouth, foreclaw, tail-tip or actual HindR foot bone position for kick; no guessed raycast from creature center. Creature tail is a tip sphere, not a full articulated tail mesh collider. Weapon target capsule can be a sphere or full capsule supplied by host. Actual shape vs world clearance, wet/dry contact consistency, friendly/team/owner/invulnerable/dead gates, once per target per strike, deterministic time order. Combos can strike the same target once per participating strike. Block, parry, armor, stagger, defeat and damage reporting are explicit. Runtime receiveCombatHit accepts authoritative incoming actor/id/damage/source and ignores repeat attack IDs (bounded cache); shield guards affect rider only, not magical mount-wide defense.

Bows launch in dry air, harpoon launcher fires in water. Actual release marker births at interpolated weapon origin, mount velocity inherited, gravity/drag and projectile lifetime integrated. Hits use continuous swept sphere vs moving capsule; nearest reachable target only; world obstruction/waterline/floor kills projectile. Ranged aim uses selected target and forward cone; no long-range instant damage. This is a deterministic preview, not multiplayer hit confirmation or full projectile physics. Sweep assumes linear endpoint motion per small step; extreme angular rotations can require smaller substeps in a real game engine.

## User-facing controls
Animation panel: load creature, Fit mount to avatar, mount, select Mounted combat, Execute / queue attack, Guard, Parry, add creature/rider/moving target, Deep water arena, refresh diagnostics. Target can be positioned explicitly via runtime.addTarget(kind, position), aimCombatTarget(id) chooses aim. Creature-only attacks work on wolf. Actual MAZAT sword/shield are reused if matching, additional weapons exist as generated preview props.
To test a hit: stand still on horse, add a rider target near a weapon path, choose swordSlash; use blade silhouette to adjust target position. For flight, take off first (not in a roll/loop); choose diveAndLance on dragon or griffin. For water, select Deep water arena, dive until seat/weapon are submerged, choose swimBiteAndThrust. Invalid actions return false instead of firing in incompatible states.

## Art and export workflow
Generated Blender source is editable. Choose Rider_weaponSwordSlash, Rider_weaponAirLance, Rider_weaponWaterThrust etc in Action Editor. The rig now has 30 finger phalanges and 2 named non-deforming helper bones. Existing imported avatar maps only normalized humanoid bones through bone-map JSON. Do not add helpers as deform bones to existing VRM. Use Blender built-in armature weight verification and compare silhouettes. Rebuild:
   node tools/rider/export-motion.mjs rider-assets/rider-motion.json
   blender --background --factory-startup --python tools/blender/create-rider-actions.py -- --motion rider-assets/rider-motion.json --out fresh-rider-build
   blender --background fresh-rider-build/rider-actions.blend --python tools/blender/validate-rider-skin.py
Never overwrite original user body assets; exported reference is not a character creator base. During eventual engine bake, record actual paired root trajectory and solved contacts; keyframe actions are in-place. Add proper game-engine physics/collision, weapon inventory/equipment and authoritative networking as separately reviewed integration stages.

## Known limits and risk gates
Only reference mannequin deformation and original creature GLBs have been tested in this environment, plus reference skeleton fits derived from repository rig metadata and approximate Chibi stress fixtures. Real MAZAT compose/VRM verification script is included but not executed here; it requires the complete local repository and library. Skin tests detect invalid weights, NaN and edge stretching, not every mesh intersection. Finger geometry of arbitrary avatars, clothing and armor collision, actual blade clearance through mount surfaces, layered additive maneuvers, game-engine collision/lag compensation and animator polish require live tests. No claim of universal every-character compatibility until generated builds and morph variants pass those gates.

## Recorded validation results
- 65 automated tests passed in kit and exact-V4-upgraded checkout; repeat install no changes.
- 11 actual creature-GLB combat scenarios deterministic trace/replay across ground, airborne and underwater. 18 damage events, no duplicate strike/target hits; maximum track phase discrepancy 1.11e-16, maximum fully locked reference rider contact residual 0.214 cm. Clearance suppressed obstructed samples instead of registering through-body hits.
- 24 source-rig/estimated style/mount fit checks, 24 feasible with adaptive mount scaling. The underlying Astrid/Rimor rest skeleton positions are from the branch; Chibi was compressed as a stress test, not built by compose in this environment.
- Blender generated and Three loaded all 86 rider clips. 54 bones, 52 deform and 2 nondeform helpers. Evaluated 430 action frames and 2,786,400 vertex positions, normalized weights and edge ratio 0.99785–1.00202 on original reference mannequin. No universal real avatar geometry guarantees.
- V4 paired transfer regression still passes on the actual four mount GLBs, plus rider clip and named bone export verification.
- Full-project verify-mazat-bodies.mjs is provided but NOT executed in this workspace. It depends on the project's actual source and library geometry, which are not present here. Run it on the clean feature branch BEFORE merging.
