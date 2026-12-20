# MAZAT Creature Studio V3 — Blender factory and built-in library

**Target**: DocDamage/mazat, feature/lighting-vfx-motion, branch baseline audited at 0bb4045dfa83687c6326cb29b1a72360234acd93. V3 extends the earlier V2 runtime; the original long-term architecture still applies. All five assets in this release are generated from original parametric geometry and original skeletal animation code, not test quads and not downloaded third-party models.

## Asset inventory

| ID | Display name | Type | Triangles (Blender) | Bones | Actions | Mount? | Fly? | Swim? |
|---|---|---|---:|---:|---:|---|---|---|
| horse | Embercrest Horse | Equine | 8,684 | 28 | 52 | Yes | No | Yes |
| dragon | Aetherwing Dragon | Six-limbed dragon | 16,508 | 34 | 72 | Yes | Yes | Yes |
| wolf | Ashfang Wolf | Canine pet | 8,892 | 28 | 50 | No | No | Yes |
| griffin | Stormplume Griffin | Feathered flying mount | 15,644 | 34 | 54 | Yes | Yes | No |
| riverdrake | Tidecoil River Drake | Amphibious mount | 15,908 | 30 | 55 | Yes | No | Yes |

Every creature has an editable .blend, animated .glb, .creature.json configuration, and .report.json. Creature meshes use UV-indexed closed anatomical lofts where appropriate, material-specific geometry, skin groups with maximum four normalized influences, separate articulated tail segments, jaw and ears, fore/hind leg chains, and paired saddle/grip/foot/entry/exit/catch sockets for mountable species. Winged rigs have three articulated bones per wing, skinned membranes or layered feathers. River drake has fins. All five have PBR color materials; no external textures or asset licenses to retrieve. Asset shapes and motions are procedural stylized starting assets, not artist-polished character art.

## Start with the ready-built exports

Extract V3 into a directory outside the MAZAT checkout. Node 24 and the project's existing Three.js dependency are used.

    npm ci
    npm test
    node tools/creature-assets/verify-assets.mjs creature-assets

The V3 installer supports fresh installation and guarded upgrades of exact unmodified V2 files. Inspect AGENTS.md and git status, create a new clean branch from feature/lighting-vfx-motion first. Example from the extracted kit:

    node tools/install-creature-kit.mjs C:\dev\mazat
    node tools/install-creature-kit.mjs C:\dev\mazat --apply

For a checkout that already has V2 installed, run the dry-run and application using --upgrade-v2. Exact SHA-256 checks allow replacing only recognized V2 files. Any locally edited file causes the installer to stop; resolve manually. The installer never commits or pushes.

    node tools/install-creature-kit.mjs C:\dev\mazat --upgrade-v2
    node tools/install-creature-kit.mjs C:\dev\mazat --upgrade-v2 --apply

Install the actual GLB files, JSON and generated built-in catalog with separate asset installer:

    node tools/creature-assets/install-assets.mjs C:\dev\mazat ./creature-assets
    node tools/creature-assets/install-assets.mjs C:\dev\mazat ./creature-assets --apply

It writes public/library/creatures/{id}/{id}.glb and {id}.creature.json, plus index.json, only with --apply. Never copies Blender sources or tests to the served library. Conflicting files are refused; repeated install of identical files is a no-op. Before running the lock update, review the diff and confirm only the intended creature files were added. From MAZAT root:

    node tools/library-lock.mjs --update
    npm run library:check
    npm run test:creatures
    npm test
    npm run validate
    npm run build

MAZAT's site/prepare.mjs copies public/library to the studio build. Branch tools/check-library.mjs inventories additional files and library-lock.mjs hashes all folders. Do not bypass the reviewed library lock. Full build and browser test still required on the current actual repository checkout. If the branch has changed reconcile anchors and paths before applying.

Open an existing MAZAT VRM, then Pets or Mounts in the sidebar. Choose built-in creature in the Creature list or manually import GLB and manifest. Resume animation. The audition selector plays each available creature action in place independently of locomotion; select Live movement to return to runtime control. Cannot audition while actively controlling rider or attacking; reset rider first. Preview controls still allow motion, mount/dismount, air roll/loop, water, combat target and follow.

## Regenerate assets in Blender 4.3+

Factory does not delete or change existing collections. Invoke Blender using --factory-startup in a fresh background process. It refuses an existing output path unless --overwrite is set and refuses a pre-existing same-named creature collection. Run from extracted V3 directory (system Python):

    python tools/creature-assets/build-all.py --blender "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe" --out ./creature-assets-new --jobs 2 --detail high

Single asset:

    blender -b --factory-startup -t 2 --python-exit-code 1 --python tools/blender/create-creature.py -- --species dragon --out ./creature-assets-new/dragon --detail medium

Installed script path becomes tools/creature-blender/create-creature.py. build-all.py automatically resolves the installed folder. Use separate output directory for each revision; --overwrite intentionally allows existing output. Asset-local outputs are not written into repository by default. High/medium/low detail settings change primary ring density, not certified LOD ratios. Optional sample-step 1/2/3/4 sets authored bake cadence at 30 fps. GLB exporter force samples curves. No Draco required. Blender build warns if its optional Draco library unavailable; exported inputs are uncompressed standard embedded GLBs.

Source modules:
- species.py: dimensions, color palettes, capabilities, motion speeds.
- geometry.py: loft rings/caps, UV coordinates, four-weight normalized groups, material slots, armature modifier.
- rigging.py: direct articulated skeleton, socket bones/empties.
- anatomy.py: body, neck, head, muzzle/beak, eyes, jaw, ears, horns.
- limbs.py: tapered limb forms, paws/hooves, tail, details, saddle and handles/stirrups.
- wings.py: articulated membrane mesh, wing spars, feather rows and fins.
- motion.py: original locomotion catalog, analytic two-link leg placement, gait phase and stance timing.
- poses.py: authored-through-code animation choreography for all capabilities.
- actions.py: editable named Actions with quaternion and location keyframes, continuity, contact markers.
- validate.py: geometry, weighting and glTF export validation.
- create-creature.py: orchestrates safe export, manifest, report.
- render-creature.py: reproducible studio stills; no source asset changes.
- build-all.py: batch regeneration with bounded parallelism.
- verify-assets.mjs: actual MAZAT loader/mixer/controller and socket orientation tests.

## Animation inventory and integration

All clip names in the supplied manifest are actual exported actions:
Ground: idle, walk, trot, canter, gallop, sprint, backpedal, turnLeft/right, start/stop, jump, land, rear, stumble; mountAccept and dismountAccept for mounts.
Flight: takeoff, flap, glide, hover, bankLeft/right, dive, recover, rollLeft/right, loop, ascend, brake, flare, airCatch, airRelease. Roll and loop actions are body posture / wing articulation only; controller rotates actual root. Hover is a selectable wing motion; capability config hover is false so sustained hovering is not promised.
Water: enterWater, surfaceIdle, surfaceSwim, surfaceFast, submergedIdle, submergedSwim, submergedSprint, swimDive, swimAscend, swimTurnLeft/right, breach, exitWater, shakeDry.
Attack: bite, claw, tailSwipe, kick, stomp, pounce; diveStrike on flying species; swimBite on swimmers; breathStart/Loop/End on dragon/drake. Breath clips open mouth and brace neck, do not implement projectile/hit logic.
Pet/social: alert, sit, lie, sleep, wake, play, affection, sniff, eat, drink, hurt, stagger, down, getUp.
Not every species can use every clip. No unsupported swimming on griffin and no flying on ground-only rigs. Host runtime automatically selects core V2 states only; audition extra clips via selector. Additional actions such as kick or breath require explicit gameplay event/state wiring.

New V3 runtime uses gait cycleDistance, measured action phase and per-leg stance metadata from manifest for phase synchronization. Clip pace scales with actual movement speed within .15–3x playback range. Actual root travel remains simulation-owned. Ground/air paired acceptance clips are selected by mount/dismount state, with procedural mirrored normalized humanoid spine/leg/arm lean and swing before rider IK. This is not a replacement for fully authored human-pair action library and calibrated collision.

## Asset tests and visual quality

Verifier loads every actual GLB via GLTFLoader, checks skinned primitive weights and bone matrices, exact manifest clips/socket/bone chains, animation movement and loop endpoint pose equality (tolerance .015), runtime ground/flight/swim transitions, seat forward direction. It does not certify foot contact drift on uneven terrain, collision against every rider body size, facial expression quality, actual VRM deformation, or artwork quality. The test fixture from V2 remains test-only; assets in creature-assets are the actual V3 starter creatures.

Generated renders are included to illustrate real geometry in the supplied Blender files. They show stylized procedural silhouettes with simple materials, segmented/overlapping anatomical forms, simplified feather and membrane structures. Sculpting, connected retopology, sharper species anatomy, texture maps, corrective shapes, animation review and polish remain necessary for a high-end final product. The project did not receive finished cinematic assets. Current runtime still has a mathematical water surface and preview collision; full game-engine physics, multi-pet AI, paired authored human animations, mounted weapon combat, cinematic camera and engine export adapters are remaining tasks. Full MAZAT repo tests/build were not executed; tested installer on exact V2 installed copies and source kit tests only.

## Safety / ownership

Generator uses no third-party assets or external texture downloads. Manifest identifies original procedural geometry/motion as CC0-1.0 to allow free project use. Blender is not bundled. Keep the project's existing license on runtime code. Review updated assets and lock before public commit. Do not push without owner authorization.
