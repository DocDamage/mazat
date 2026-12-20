# MAZAT Creature Studio V4 — synchronized rider motion
Target: DocDamage/mazat, feature/lighting-vfx-motion (V3 audited baseline 0bb4045dfa83687c6326cb29b1a72360234acd93). V4 is a full replacement kit for V2/V3, not another design-only proposal. No repository was modified. The existing MAZAT avatar/VRM is the runtime rider; the reference mannequin is solely an animation authoring and validation asset.

## Deliverables

- 63 actual original quaternion-keyframed rider actions: 12 transfer actions (left/right ground, airborne, surface water; mount and dismount), 46 mounted movement/combat actions, 5 free movement actions.
- 5 existing V3 animated creature GLBs, source .blend files and manifests, 283 creature actions.
- rider-assets/rider-actions.blend — editable 22-bone reference rig, all 63 Action datablocks, action pose markers, skinned motion mannequin. Open Dope Sheet > Action Editor, choose Rider_mountAirL or any Rider_ action. Set timeline to that action's frame range; rig root stays in place because transfer trajectory is runtime-owned.
- rider-assets/rider-reference.glb — exported reference skin and all 63 named Rider_ clips. Import in an engine or Blender; this is not a VRM replacement for the MAZAT avatar.
- rider-assets/rider-motion.json — canonical 30 fps motion with bone names, quaternions, contact weights, duration, loop flags, semantic markers. The runtime uses the same source pose/keyframe library instead of loading a large JSON or reference skin.
- src/creatures/rider/ — actual code, not an animation name list.
- tools/blender/create-rider-actions.py — regenerate editable actions or retarget to an imported rest-aligned rig.
- tools/rider/verify-pairings.mjs — integration test directly using actual packaged creature GLBs and rider reference GLB.
- validation/ — test results, measured phase/contact errors, upgrade and Blender logs.

## First install or upgrade

Use Node 24 and Blender 4.3.2 (tested). Extract outside the checkout. Check AGENTS.md and the clean Git status. On the intended feature branch:

    npm ci
    npm test
    node tools/creature-assets/verify-assets.mjs creature-assets
    node tools/rider/verify-pairings.mjs creature-assets rider-assets
    node tools/install-creature-kit.mjs C:\dev\mazat
    node tools/install-creature-kit.mjs C:\dev\mazat --apply

For exact V3 previously installed, add --upgrade-v3 to both installer commands; exact V2 use --upgrade-v2 instead. Local modifications are not overwritten. The guarded installer integrates the runtime in src/preview.js and src/playback.js once, copies source/tests/docs/tools, but does not change the Git branch, commit or push. Separate asset installation, only if needed:

    node tools/creature-assets/install-assets.mjs C:\dev\mazat creature-assets
    node tools/creature-assets/install-assets.mjs C:\dev\mazat creature-assets --apply

From MAZAT root intentionally review asset changes, run existing library-lock.mjs --update as described in V3, npm run library:check, npm run test:creatures, npm test, npm run validate/build as present in the project. For actual asset tests from installed root, pass public/library/creatures and the extracted kit's rider-assets directory to tools/rider/verify-pairings.mjs. Rider source assets need not be placed in the public library; they are authoring artifacts, not required by the runtime.

## Feature matrix

| Creature | Ground L/R | Surface water L/R | Air L/R | Mounted movement |
|---|---|---|---|---|
| Embercrest Horse | yes | yes | airborne fall/jump only | gait, jumping, swimming, combat |
| Aetherwing Dragon | yes | yes | sustained flight, catch/release | gait, flight, swimming, combat |
| Stormplume Griffin | yes | no | sustained flight, catch/release | gait, flight, combat |
| Tidecoil River Drake | yes | yes | airborne fall/jump only | gait, swimming, combat |
| Ashfang Wolf | no | no | no | pet companion, retains own actions |

Horse and river drake cannot fly. An air transfer is legal only while falling with clearance, and its duration can outlast a short jump; live landing/collision behavior must be verified in gameplay. Griffin has no swim capability. Water transfers are restricted to surface/slow movement. Wolf is intentionally pet-only. Custom mounts require the same sockets, capability flags and reach-compatible saddle geometry.

### Actual motion coverage
Ground: idle, walk, trot, canter, gallop, sprint, backpedal, both turns, start, stop, jump, land.
Flight: takeoff, flap, glide, hover, banks, dive, recover, roll left/right, loop, ascend, brake, flare.
Water: enter, idle, swim, fast surface, submerged idle/swim/sprint, dive, ascend, turns, breach, exit, shake.
Combat: bite, claw, tail swipe, dive strike, swim bite bracing.
Free: stand, jump, fall, land, swim.
Some creature clips are audition-only or pet/emote actions; unsupported mounted clips choose rideIdle as a deliberate safe default. Current controller does not expose every authored creature action as gameplay input. Water acceptance uses the existing surfaceIdle clip; air acceptance on nonflying mounts uses existing jump. Dragon and griffin have their own airCatch and airRelease. This kit does not invent additional creature-side animations that are absent from the V3 assets.

## One fixed-step clock
1. CreatureController advances position/velocity/rotation using the 60 Hz simulation step.
2. The paired state supplies next normalized phase, computed from elapsed/duration with per-species profile. CreatureAnimator explicitly seeks the corresponding Three AnimationAction at that phase, respecting action duration rather than assuming rider and mount clip seconds match.
3. Mixer evaluates creature bones. Creature foot IK adjusts the creature. SocketSampler obtains actual world coordinates and velocities of animated seat, grip, foot, entry, exit and catch sockets.
4. PairedRider evaluates the moving pelvis arc and rotation in the same phase, tests clear swept path, emits markers once and owns the seat atomically. Air catch is a swept relative-position/relative-speed test.
5. RiderAnimator samples canonical quaternion keys at identical normalized phase. At transition completion the last phase-1 rider action frame is retained. Cross-action body pose blends over 120 ms; contact curves are not blended across a release.
6. Existing MAZAT animation playback runs; poseOverride then writes the normalized humanoid pose, positions the pelvis, and uses two-link IK to solve grips and stirrups before model.update(). No mesh replacement, no scale mutation, no root translations hidden in rider animation.
7. After release, free-fall/ground/water pose and simulated velocity drive rider until recatch, landing or reset. Air release derives tangential velocity from previous/current seat transforms and applies a local side/up impulse. It never copies the creature's linear velocity alone.

### Transfer timing (normalized)
Ground mount: reach .18, lift .31, grip .49, swing .67, seat 1.0; ground dismount: unseat .22, clear .45, release .82, nominal land 1.0.
Air catch: catch .14, hang .34, pull .53, swing .72, seat 1.0. Air dismount: unseat .20, clear .47, physical release 1.0. Limbs release earlier as the rider moves away from the saddle.
Water mount: grip .25, pull .64, seated 1.0; water exit: unseat .25, release 1.0.
These semantic markers are authored intentions, not proof of actual collision/contact; contact solve reports planned and effective weights and actual error. A transfer may fade an unreachable hand/foot lock rather than stretch limbs.

| Species | Ground mount / exit (s) | Air catch / exit (s) | Water mount / exit (s) |
|---|---|---|---|
| Horse | 1.15 / .90 | .85 / .35 | 1.20 / 1.00 |
| Dragon | 1.45 / 1.05 | 1.00 / .43 | 1.35 / 1.10 |
| Griffin | 1.20 / .90 | .94 / .40 | not supported |
| River drake | 1.00 / .80 | .85 / .35 | 1.10 / .95 |

## Blender authoring and retargeting
Original motion uses right-handed normalized humanoid axes (+X left, +Y up, +Z forward), xyzw quaternions, meters. Export derives sampled rotations from the same JS canonical keys. Blender converts each sample to the target bone's local rest basis. The reference .blend and .glb are already generated; no need to rebuild.

    node tools/rider/export-motion.mjs rider-assets/rider-motion.json
    blender --background --factory-startup --python tools/blender/create-rider-actions.py -- --motion rider-assets/rider-motion.json --out fresh-rider-build

Use a fresh output directory; --overwrite is explicit. To apply actions to an existing humanoid rig, first import your owned avatar into Blender, normalize object orientation and rest T-pose, save a copy with an armature and skin. Map canonical bone names to exact target bone names in a separate JSON (provided identity example; edit if names differ). Then:

    blender avatar-copy.blend --background --python tools/blender/create-rider-actions.py -- --motion rider-assets/rider-motion.json --out retargeted-rider --armature "Armature" --bone-map rider-assets/bone-map.example.json

The retarget command writes a NEW blend and avoids overwriting the source. It validates required bone mappings, unique bone assignments and action name conflicts. The direct reference export has been tested; arbitrary retargeted skeletons have not. Differing rest positions, non-T-pose rigs, twist-bone chains, constraints and differing body proportions require individual retarget and fit verification. For exporting to a game engine, bake the paired world trajectory and solved contacts in that engine's animation/physics pipeline; the standalone rider clips are intentionally in-place.

## Edge-case behavior
- Missing seat, grip or foot bone/socket: fit gate rejects mounting; rider original transform/pose restored. Scaled/custom proportions must reach all four seated contacts.
- Occupied seat, overweight rider, cooldown: fail without changing ownership.
- Too far away, relative speed greater than 8 m/s, failed swept catch or collision: fail. Controlled free rider can arm a 1.5 second catch window; no long-range teleport.
- Ground transfer at excessive forward speed: reject. During ground transfer throttle and turn suppressed; transition commands suppressed while pairing.
- Unsafe water depth, unsupported mode, low clearance: refuse initiation.
- Dynamic obstruction during transfer: abort; blocked exit attempts recovery back to seat if route clear, else detach safely into free simulation.
- Lost socket/seat during load/reset: detach and release reservation. Reset returns saved MAZAT root and normalized rotations.
- Air exit: applies local outward/up impulse plus actual seat-point velocity. Free-fall remains upright with smooth rotational recovery, independent of creature.
- During normal riding, feet and hands solve to current socket positions; planned transition reaches may be softened due to anatomy. Never claim an unreachable constraint as exact.
- Debug panel provides automatic side selection or explicit L/R, rider and creature clips/phases, event status, fit and contact diagnostics.

## Tests and quality gate
The test fixture represents a human-size normalized skeleton. The real creature geometry, skin, animations and sockets come from the supplied V3 GLBs, not mocked creature meshes. The GLB rider action export is independently loaded with Three GLTFLoader. The test runner exercises both sides of the supported transfers, actual mixer time against the shared phase, rolling air exit velocity, and creature locomotion; it also evaluates matching rider actions on animated sockets at multiple phases. See validation/rider-pairing-results.json for exact results. The simulation arena is not a full game engine. No full browser test of an actual MAZAT VRM character was run; finger/rein contact, cloth/hair, armor, body collision, IK for extreme proportions, full water physics and animator-grade visual polish still require artist and live-avatar passes. The reference mannequin is a reusable QA/authoring rig, not final character art. No claim of flawless animation or universal compatibility.

## IDE finish order
1. Install guarded V4 files, run current branch's original tests and build.
2. Load a real avatar in MAZAT and each built-in creature. Confirm rider normalized bones and fit. For non-fitting avatars adjust saddle equipment/socket transforms in source Blender files and regenerate; do not bypass reach checks.
3. Verify ground transfers both sides at standstill, low speed; water surface transfers both sides where supported. Test avatar body size/morph sliders, varied armor/hair, obstacle interruption.
4. Verify dragon/griffin takeoff, banks, loop/roll/dive, land, and moving air catch/releases both sides at multiple speeds/altitudes; record phase, IK residuals, frame-time, contact silhouettes. Horse/drake falling transfers only when adequate clearance.
5. Verify all five supported attacks and rider bracing. Pet wolf remains independent. Use built-in audition for extra authored clips; wire any new gameplay action explicitly, do not silently claim unused clip is controlled.
6. Add collision-aware human capsules and per-limb collision, dynamic saddle fitting, layered finger/rein grip, spring-bone/cloth integration, custom morph correction, and full multiplayer/game-engine locomotion/netcode if required by project scope. User sees actual generated motions today; these remaining steps are quality/integration gates, not a request for IDE to recreate the keyframes.

### Recorded results
- 50 automated tests passed in extracted kit and exact V3-upgraded checkout.
- 44 supported transfer executions, both directions and sides, on the supplied real mount GLBs.
- Maximum shared phase error across transitions: 1.11e-16; worst nearly fully locked contact residual: 1.05 cm.
- 139 creature/action combinations, 695 isolated phase samples; max seated contact error 8.7e-15 m on the reference skeleton.
- 63 named rider animations exported and independently loaded. Blender reference and all five existing creature source files included.
- Guarded upgrade: exact V3 applied; repeat dry-run reports no changes.
