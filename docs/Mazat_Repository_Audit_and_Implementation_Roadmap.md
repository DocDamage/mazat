# Mazat Studio: repository audit and implementation roadmap

**Target:** [DocDamage/mazat](https://github.com/DocDamage/mazat/tree/feature/lighting-vfx-motion)  
**Snapshot:** [d91276c0509d4442a7cea6abe01dbb5e05150bd3](https://github.com/DocDamage/mazat/commit/d91276c0509d4442a7cea6abe01dbb5e05150bd3) — 19 December 2026  
**Mode:** read-only audit; no repository modifications.  
**Audience:** Codex, Claude Code, Cursor, VS Code agent, maintainers.

## 0. Executive decision

Do not rewrite Mazat as an engine editor. It already has a valuable portable, deterministic GLB/VRM composition pipeline. Build on it. The largest architectural risk is allowing runtime preview state, procedural geometry, imported assets, and export state to diverge. The most urgent non-visual issue is provenance preservation for imported models. Address those before adding dozens of sliders or converting rigs.

The requested 16 improvement areas are all included below. The examples are actual algorithms or adapters, not UI stubs; proposed paths are explicitly marked NEW. They are implementation starting points, not an assertion that every system is already implemented. No binary meshes, calibrated anatomical weights, commercial assets, or engine installations were produced in this audit. Where real authored data or external engine verification is necessary, it is a blocking requirement, not a placeholder.

### Audit method and evidence boundaries

- Resolved the branch to the immutable commit above; recursive Git tree returned **12,742 entries**, not truncated. **12,445 entries** are under public/library (including directories).
- Retrieved 79 text files at the pinned commit: root README/package/license/AGENTS, direct src JavaScript/JSON, engine integration code, selected agent skills/docs/CI workflows and tools/tests. Examined module exports, schema, algorithms, composition, runtime ordering, export and existing compatibility report.
- No complete local checkout, binary asset review, browser render, engine execution or baseline npm build was performed. Findings describe inspected source, not runtime performance. Binary library geometry, weights, licensing and all rendered styles must be checked in the IDE's own checkout. No claim that every file or asset was manually read.
- Sources are linked in each section; use pinned paths rather than unqualified main. All new APIs in this document are proposals, not existing repository symbols.

### Build baseline

Node 24, ESM JavaScript, Vite ^7.2.0, Three.js ^0.180.0, @pixiv/three-vrm ^3.5.4, fflate 0.8.4, fast-png ^8.0.0, meshoptimizer ^1.3.0, Zod ^4.6.7, MCP SDK ^1.25.0. Use npm ci with the existing lock; do not assume caret ranges are resolved versions. The README identifies a local Python launcher and website/desktop packaging. Project version is 1.0.2. Keep source VRMs, personal recipes and exports out of Git per AGENTS.md.

```sh
git status --short
git rev-parse HEAD
node --version
npm ci
npm run library:check
npm test
npm run build
npm run dev
```

If the local working tree differs from the pinned revision, do not discard changes or force checkout; compare first. Run existing browser tests after examining their runner requirements. Do not open PRs without permission. Baseline failures must be recorded separately from regressions.

## 1. Repository map and current capabilities

| Existing path | Verified responsibility | Decision |
|---|---|---|
| src/catalog.js | v1 project factory, shape controls, colors, validation, starter rig IDs | Add centralized optional schemas, preserve v1 |
| src/physiques.js | sculpt presets, signed -100..100 controls, Anime/Sculpt and PS2 use sculpt | Extend rather than duplicate |
| src/sculpt.js | bind-space deformation, inverse-transpose differential normals, drape weights, source snapshots, repositioned joints and wings | Modular fields; protect normal math and rig invariants |
| src/fit.js | shared body/face/hair fitting, geometry streams, bounds, assemble, face refinement | Use verified rig-specific maps |
| src/live-sculpt.js | loader associations update Three geometry, skeleton inverses and export model; fallback on mapping mismatch | Keep worker fallback, add dynamics rebind |
| src/compose.js | normalize/validate recipe, load/import/assemble, wardrobe, material/texture changes, sculpt, pack and optimize | Canonical build/export pipeline |
| src/worker.js | latest-request coalescing, transferable bytes, asset promise cache capped by entry count | Maintain; add byte budgets and cancellation |
| src/editor.js | state, change(), history, save, project import, worker ticket handling, export | Central commands and autosave |
| src/controls.js | existing body/hair/face/clothes/shading panels and reset logic | Add generic control registry gradually |
| src/preview.js | GLTFLoader + VRMLoaderPlugin, renderer, camera, lights, live reshape and dispose | Stable single render loop |
| src/playback.js | normalized humanoid animation, face expressions, blink, wing modes, existing spring reset and VRM update | Add ordered runtime scheduler |
| src/motion.js | website/editor UI motion accessibility and hero decoration, NOT body physics | Leave alone except reduced-motion preference |
| src/hair.js, src/strands.js, src/hairstyles.json | selectable fitted locks and modular strand generation | Extend hair; no duplicate hair library |
| src/pieces.js, src/wardrobe.js, src/layers.js, src/footwear.js | fitted clothing, layers, dye channels, waist and shoe fitting | Extend fit and support profiles |
| src/ornaments.js, src/traits.js, src/wings.js, src/lab-wings.json | ears, accessories, wing palettes and geometry/rig; 60 imported Character Lab wing sets at branch tip | Generalize accessory and appendage descriptors |
| src/shading.js, src/cel.js, src/compose.js | existing Flat, Anime, Hoyo, Manga; MToon parameters, ink textures | Separate render style from build style |
| src/ps2.js, src/ps2-occlusion.js, src/mobile.js | retro geometry/occlusion and mobile simplification, texture optimization | Generalize export profiles without breaking current builds |
| src/avatar.js | parse/pack VRM, textures, minimal metadata | Fix provenance before expanded import/export |
| src/projects.js | IndexedDB recent recipes/portraits, browser download | Add recovery and versioned user assets |
| src/integration/* | existing Godot, Unity, Unreal, Three and Blender helpers, kit manifest/hash verification | Extend only; do not replace |
| tools/create.mjs, tools/mcp.js | local recipe creation, eight MCP tools, inspections and surface editing | Single shared schema and compiler |
| tools/test-*.mjs, tools/test-editor.cjs | unit/regression tests and browser checks | Add tests; do not remove existing ones |
| public/library, tools/library-lock.json, tools/library-lock.mjs | locked reviewed asset catalog | Never edit generated files by hand; controlled catalog rebuild |
| .agents/skills, docs/compatibility.md, site/ | agent guides, historical engine evidence, website/demo | Update contracts and docs |

### Highest-priority findings

1. **P0 — provenance risk.** src/avatar.js minimalMeta(), withoutCredits(), cleanAsset(), projectSource() and packAvatar() intentionally remove donor credits and reduce metadata. Existing tests in tools/test-metadata.mjs explicitly expect removal. For owned/generated avatars a neutral author may be appropriate; for imported assets this can discard rights restrictions and attribution. Preserve original metadata and technical fields by default. Do not automatically grant commercial rights, remove license URLs, or treat an MIT editor as an MIT asset library.
2. **P0 — runtime/export divergence.** The animation tab is labeled preview-only. Export uses editable doc/binary, not rendered positions. Geometry edits must bake through compose; dynamic settings must explicitly state whether they are portable or runtime-only. Existing wing clips are an exception.
3. **P0 — model capability detection.** Catalog rejects sculpt for imported VRMs. Do not blindly assume every imported rig shares the starter chest, pelvis, UVs, bone names or vertex regions. Gate controls on asset capabilities and verified maps.
4. **P1 — schema fragmentation.** Existing validation checks individual top-level fields but partially relies on ad hoc checks, including signed slider keys. New settings should be validated consistently in browser, CLI and MCP. Preserve v1 and add optional versioned extensions.
5. **P1 — history and recovery.** History stores full recipes (limit 45 with 800ms grouping) and IndexedDB stores recent avatars on save. Large embedded source/texture strings may burden history and lack autosave. Use commands and asset references rather than repeated snapshots.
6. **P1 — physics integration.** playback.frame applies animation, wings and model.update(); resetPose resets spring bones. Do not run a second solver on the same chain. Runtime state must reset on reshapes/model swaps, pause, T-pose and tab visibility.
7. **P1 — optimization fidelity.** Existing mobile/PS2 pipelines do real simplification and texture work. New topology, morphs or joints must survive remapping, or profile must explicitly reject the feature.
8. **P2 — many existing capabilities are not missing.** Wardrobe, shader palettes, model inspections, engine export kits, wing rigs and animations, facial expressions, presets, textures and asset catalogs already exist. Extend them.

## 2. Architectural contract

Keep ESM and existing filenames. New focused modules should generally stay below 300–500 lines; split solver, schema, UI, IO, and test logic. Avoid global mutable state. UI controls emit validated recipe changes, not direct asset mutation. Use a common recipe for worker/CLI/MCP. Optional settings with defaults must leave legacy output unchanged.

```text
src/catalog.js + src/schema/         -> normalized serializable recipe
src/compose.js + src/anatomy/        -> immutable-ish model doc + binary
src/fit.js + src/wardrobe/           -> fitting and verified asset capabilities
src/playback.js + src/physics/       -> runtime-only animation pose
src/preview.js + src/render/         -> visualization
src/exports/ + src/integration/     -> export + independent verification
src/editor.js + src/projects.js      -> commands, persistence, editing
tools/create.mjs + tools/mcp.js      -> same validated compiler
```

Rules: author in bind/model space (meters); use explicit matrix transforms when sampling posed geometry; keep base vertex arrays immutable; normalize joint weights; preserve original normals/UV seam behavior; never assign one node to two solvers; maintain VRMC extension indices on repacking. Disable unsupported tools with explicit reason. No guessed per-avatar coordinates or blanket skin weights. Keep author assets private.

### Shared validation (NEW src/schema/numeric.js)

```js
export function finiteRange(value, min, max, name) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`${name}: expected ${min}..${max}`);
  return value;
}
export function numericRecord(input, descriptors, prefix = '') {
  if (input == null) input = {};
  if (typeof input !== 'object' || Array.isArray(input))
    throw new TypeError(prefix + ' must be an object');
  for (const key of Object.keys(input))
    if (!Object.hasOwn(descriptors, key)) throw Error('Unknown ' + prefix + key);
  return Object.fromEntries(Object.entries(descriptors).map(([k, d]) =>
    [k, finiteRange(input[k] ?? d.default, d.min, d.max, prefix + k)]));
}
```

Integrate optional extensions into validate(p, lib) in src/catalog.js; keep version 1 until explicit migration required. Make tools/create.mjs's option enumeration and recipe construction accept the same normalized fields. Update MCP Zod input bounds, docs and all translations. Features disabled by default must not alter older v1 recipes.

## 3. Sixteen improvement workstreams

### 01 — Advanced body customization (P1)

**Existing:** [physiques.js](https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/src/physiques.js), sculpt.js, fit.js. The sculpt pipeline already supports 17 named shape controls, different physique presets, bind-space deformation and repositions shoulder/leg joints. Current female chest volume/height/separation and glute seat are already modeled. No universal imported-avatar body mapping.

**Extend:** add body composition, torso/limb lengths, posture, hands/feet, individual muscle definitions, asymmetry and anatomically plausible contours for explicitly adult-supported models. Build a landmark file per base rig with bone-local centers, region masks, validated vertex correspondence, and deformation limits. Avoid adding high-frequency surface detail where topology cannot support it; use normal textures for fine relief. Author landmarks on clothed neutral adult fixtures; keep preview framing neutral.

**Paths:** NEW src/anatomy/fields.js, src/anatomy/landmarks.js; modify src/physiques.js (labels/groups), src/sculpt.js (field composition), src/fit.js (joint lengths and bounds), src/compose.js, src/live-sculpt.js, src/controls.js.

**Code — NEW src/anatomy/fields.js:** bounded, compact-support local displacement; reuse existing inverse-transpose Jacobian normal update. Apply broad shapes before local detail, calculate final warp derivative across both. Region definitions come from validated real rig landmarks, not assumed coordinates.

```js
export function falloff(x) {
  const t = Math.max(0, Math.min(1, x));
  return t*t*(3-2*t);
}
export function localDisplacement(position, center, radii, direction, amount) {
  if ([...position,...center,...radii,...direction,amount].some(v=>!Number.isFinite(v)) ||
      radii.some(r=>r<=0)) throw Error('Invalid deformation field');
  const d = Math.hypot(...position.map((v,i)=>(v-center[i])/radii[i]));
  const weight = 1-falloff(d);
  return position.map((v,i)=>v+direction[i]*amount*weight);
}
```

Add validated local fields to warp, maintaining C1 falloff; if changes affect bind matrices restore from sculptSource. Ensure seams between shared accessors get identical edits, and material-dependent cloth deformation does not conflict at shared indices. Region authoring includes shoulder/elbow/knee/twist correctives, volume checks, and positive Jacobian determinant sampling. Static geometry must be identical between worker build and live reshape for same recipe.

**Tests:** tools/test-anatomy.mjs: signed extrema, rest neutrality, asymmetry, finite normals and bounds, no inverted triangles or disconnected seam, repeated resculpt hashes, clothes clearance; test both base bodies × three builds, reject unsupported imported base. Height changes must move skeleton/bind inverses and retarget anchors together.

### 02 — Facial sculpting (P1)

**Existing:** catalog.features includes eye size/spacing/tilt, brow position/angle, jaw, chin, nose depth, mouth width. fit.js refines face geometry and brow fitting; playback.js already binds Fcl_ morphs and expressions. Existing face textures and atlas code in compose.

**Extend:** skull, cheeks, eyelids, nose tip/bridge/nostrils, lip contour, ears, teeth and age-related surface changes. Direct viewport drag must project into face space and route to the same slider state. Author/validate morph targets and matching normals for each face topology; FACS-style morphs can be additional targets not falsely mapped to standard VRM expression names.

**Paths:** NEW src/anatomy/morph-mix.js, src/anatomy/face-landmarks.js, src/ui/face-gizmos.js; modify fit.js, catalog.js, controls.js, compose.js, playback.js.

```js
export function blendMorphs(base, targets, weights, out = new Float32Array(base.length)) {
  if (out.length!==base.length) throw Error('Incorrect output size');
  out.set(base);
  for (const [id,w] of Object.entries(weights)) {
    const delta=targets[id];
    if (!delta || delta.length!==base.length || !Number.isFinite(w) || Math.abs(w)>1)
      throw Error('Invalid morph '+id);
    for (let i=0;i<out.length;i++) out[i]+=delta[i]*w;
  }
  if (!out.every(Number.isFinite)) throw Error('Non-finite morph result');
  return out;
}
```

For glTF relative POSITION deltas, bake static shape from base and adjust existing expression deltas against deformed shape when warranted; preserve primitive target order and morph names/VRMC_vrm expression indices. Do not change teeth or eyeball topology by face-only fields. Eye sphere fit and eyelid closure require associated masks.

**Tests:** tools/test-face-morphs.mjs: 0/1/-1 weights, no drift, blink closes at extremes, lip closure and valid teeth, symmetry, out-of-range rejection, expression target indices preserved in exported/reopened avatars.

### 03 — Professional hair creator (P2)

**Existing:** modular locks in src/hair.js, strands.js, hairstyles.json and pieces.js; scalp and bald handling; hair length/volume; color tinting. Existing spring-bearing rig parts.  
**Extend:** separate bang/crown/sides/back, procedural ribbons/curves, scalp clearance, hairline, curl, braid groups, streaks, root-tip gradients, optional wind collision, hair-card LOD. Use existing locks first; generated strands need UVs/weights and scalp anchors.

**Paths:** NEW src/hair/ribbon.js, src/hair/scalp-fit.js; modify strands.js, hair.js, pieces.js, controls.js, mobile.js. Code generates a triangulated UV ribbon from a centerline and transported side vectors; input data uses real authored scalp guides.

```js
export function hairRibbon(points, sides, widths) {
  if (points.length<2 || sides.length!==points.length || widths.length!==points.length)
    throw Error('Invalid guide');
  const positions=[], uv=[], indices=[];
  points.forEach((p,i)=>{
    const s=sides[i], n=Math.hypot(...s), w=widths[i];
    if (!(n>0&&w>0) || ![...p,...s,w].every(Number.isFinite)) throw Error('Invalid guide point');
    for(const sign of [-1,1]) {
      positions.push(...p.map((v,j)=>v+sign*s[j]/n*w/2));
      uv.push((sign+1)/2,i/(points.length-1));
    }
    if(i) { const a=2*(i-1),b=2*i; indices.push(a,a+1,b,b,a+1,b+1); }
  });
  return {positions:new Float32Array(positions),uv:new Float32Array(uv),indices:new Uint32Array(indices)};
}
```

Use parallel-transport frames along splines (no sudden flips); create normals/tangents and up to four normalized bone weights per vertex. For hair clearance sample head triangles with a BVH against fitted skull; compare front/back side coverage in neutral 360° renders. Hair color gradient should bake into atlas and preserve alpha. Test tools/test-hair-guides.mjs: winding, UVs, lengths, bounds, head clearance, hair-cap coverage, transparent edges, spring survival across VRM and mobile export.

### 04 — Clothing and armor designer (P1/P2)

**Existing:** extensive fitted pieces catalog, body Tex atlas, dyed materials, layers, waist correction, drape weights, footwear and wardrobe tests.  
**Extend:** fit profiles by garment class; collision-aware fitting, garment sizing, attachment and armor layering, fabric parameters; separate deformable clothes from rigid gear. Cloth simulation is optional runtime-only, not a substitute for fit. Preserve painted layer coverage masks. Never expose hidden geometry just to fix clothing.

**Paths:** NEW src/wardrobe/fit-profile.js, src/wardrobe/clearance.js; modify wardrobe.js, pieces.js, layers.js, sculpt.js, controls.js; use optional three-mesh-bvh after validating exact version and worker use. Use signed distance in the body reference space; SDF gradient must be outward and normalized.

```js
export function projectOutside(point, distance, gradient, clearance) {
  if (!Number.isFinite(distance)||!Number.isFinite(clearance)||clearance<0)
    throw Error('Invalid clearance');
  if(distance>=clearance) return [...point];
  const n=Math.hypot(...gradient);
  if (!(n>1e-8)) throw Error('Undefined collision normal');
  return point.map((v,i)=>v+gradient[i]/n*(clearance-distance));
}
```

For cloth use capsule contacts first; optional XPBD stretch/bend constraints with pinned seams. Rigid armor should follow sockets/limited rigid pieces, not body shrinkwrap. Validate clearance at rest and representative bends, not just T-pose. Define asset manifest fit IDs, category, support/compliance, authorized source, anchor and target topology. Tests tools/test-cloth-clearance.mjs plus existing wardrobe tests; assert no penetration above 2 mm in validated sampled contact regions, no fabric seam splitting or gross volume loss. Record untested poses rather than claiming universal collision-free behavior.

### 05 — Skin and layered materials (P2)

**Existing:** skinFor(), fantasy tones, paired skin maps, body texture composition, faceColor(), makeup/tinting, markings.js, dye regions. Some shaders already bake textures.  
**Extend:** non-destructive authored layers for freckles/scars/tattoos/makeup/skin detail, roughness/normal/emissive maps, texture editing; optional PBR preview with honest approximations for VRM MToon. Allow normal maps on compatible shaders; true SSS is renderer-specific, not a VRM feature.

**Paths:** NEW src/materials/layers.js, src/materials/atlas-map.js; modify compose.js, markings.js, shading.js, controls.js. Code produces deterministic linear-light RGBA source-over, assumes straight alpha and matching dimensions.

```js
const linear=x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;
const srgb=x=>x<=0.0031308?12.92*x:1.055*x**(1/2.4)-0.055;
export function compositeRGBA(dst,src,opacity=1) {
  if(dst.length!==src.length||dst.length%4||!Number.isFinite(opacity)||opacity<0||opacity>1)
    throw Error('Invalid layer');
  const out=new Uint8ClampedArray(dst.length);
  for(let i=0;i<dst.length;i+=4){
    const a=src[i+3]/255*opacity,b=dst[i+3]/255,c=a+b*(1-a);
    for(let k=0;k<3;k++)out[i+k]=c?255*srgb((linear(src[i+k]/255)*a+linear(dst[i+k]/255)*b*(1-a))/c):0;
    out[i+3]=255*c;
  }
  return out;
}
```

Use fast-png decode/encode in worker; maintain alpha coverage and color space. Normal/roughness are non-color data and require distinct blending. Persist layer parameters, source assets by content hash, and bake only on export. Tests tools/test-material-layers.mjs: transparent pixels, opacity endpoints, tone matching face/body, alpha cutouts, texture size and reproducible hashes; compare MToon and PBR materials under neutral light.

### 06 — Shader style library (P2)

**Existing:** Flat/Anime/Hoyo/Manga, adjustable lighting and outline, custom PS2 shader loader and engine adapters; Manga already creates monochrome ink texture.  
**Extend:** PBR, painterly, comic print, selective-color noir, clay, PS1, watercolor, pencil, pixel, animated-film, metallic and holographic looks; keep physical geometry build separate from render style. Do not duplicate current presets; preserve original styles and engine fallbacks. Avoid referencing proprietary character artwork.

**Paths:** NEW src/render/palettes.js, src/render/style-registry.js; modify src/shading.js, src/integration/loader.mjs, src/compose.js, src/controls.js, src/integration/kit.js. Make selectively colored materials explicit stable material-role IDs. Code provides a texture-bake fallback for noir; runtime may add hatching using separate material shader.

```js
export function noirRGBA(input, mask, strength=1) {
  if(input.length%4||mask.length!==input.length/4||!Number.isFinite(strength)||strength<0||strength>1)
    throw Error('Invalid noir mask');
  const out=new Uint8ClampedArray(input);
  for(let i=0,j=0;i<input.length;i+=4,j++){
    const grey=0.2126*input[i]+0.7152*input[i+1]+0.0722*input[i+2];
    const amount=strength*(1-mask[j]/255);
    for(let k=0;k<3;k++)out[i+k]=input[i+k]+(grey-input[i+k])*amount;
  }
  return out;
}
```

Style registry must declare preview backend, portable texture fallback, target-specific fallback, and custom shader license. Postprocess passes cannot be baked as inherently equivalent game materials. For PBR use MeshStandardMaterial and explicit glTF metallic/roughness pipeline, not pretend it is MToon. Add style snapshot tests and compare render under two light angles; validate skin/hair/cloth alpha and outlines.

### 07 — Full animation studio (P2/P3)

**Existing:** playback.js samples quaternion clips and optional hip offsets, supports expressions, blinking, wings. Body motions preview-only, four wing clips are exported.  
**Extend:** timeline, keyframe editing, layers/masks, quaternion interpolation, IK, foot locking, root motion, look-at, retargeting, lip sync, import VRMA/glTF clips and optionally BVH via Three.js; webcam/mocap opt-in and local by default. Use authored rest poses, map normalized humanoid bones, apply offsets to raw rig only through existing VRM-normalized flow.

**Paths:** NEW src/animation/track.js, src/animation/timeline.js, src/animation/retarget.js; modify playback.js, editor.js, preview.js, exports.

```js
import {Quaternion} from 'three';
export function sampleRotation(times, values, seconds, out=new Quaternion()) {
  if(!times.length || values.length!==times.length*4 || !Number.isFinite(seconds))
    throw Error('Invalid animation track');
  let hi=times.length-1,lo=0;
  if(seconds<=times[0])return out.fromArray(values,0).normalize();
  if(seconds>=times[hi])return out.fromArray(values,hi*4).normalize();
  while(hi-lo>1){const mid=(lo+hi)>>1;if(times[mid]<=seconds)lo=mid;else hi=mid;}
  const t=(seconds-times[lo])/(times[hi]-times[lo]);
  return out.fromArray(values,lo*4).normalize().slerp(new Quaternion().fromArray(values,hi*4).normalize(),t);
}
```

Validate sorted strictly increasing keys, nonzero finite quaternions at import; allocate scratch once in hot path. Use clip layers with per-bone masks and blend normalized quaternions, not directly average Euler angles. IK: solve two-bone chain with clamped reach and pole vectors, validate foot locking and retarget stride. Export animation independently via glTF or VRMA where supported; no claim every engine imports VRMA. Tests tools/test-animation-tracks.mjs: endpoints, antipodal quats, looping, clip switching, pause, root motion, retarget and round-trip.

### 08 — Universal secondary-motion physics (P1/P2)

**Existing:** model.update() in playback.frame(), springBoneManager reset, wing mode playback and tip springs. motion.js is UI effects only.  
**Extend:** shared solver for hair, tails, flexible ears, accessories, cloth attachment, tissue secondary motion for adult humanoids, optional ragdoll engine adapter. Keep standard VRM spring nodes exclusively managed by three-vrm. Custom constraints belong to separate solver; use actual pose acceleration and mesh/rig-specific attachment fields, restrained defaults, stiffness/damping/inertia control, garment support and bounded movement. Do not animate from camera motion.

**Paths:** NEW src/physics/scheduler.js, src/physics/spring.js, src/physics/contacts.js; modify playback.js, preview.js, live-sculpt.js, catalog.js, controls.js. Use fixed timestep and clear state on clip reset, model swap, sculpt change and hidden tab. Baseline playback already clamps VRM dt; do not update VRM twice.

```js
export class FixedStepper {
  constructor(step=1/120,maxSteps=8){
    if(!(step>0)||!Number.isInteger(maxSteps)||maxSteps<1)throw Error('Invalid step');
    this.step=step;this.maxSteps=maxSteps;this.accumulator=0;
  }
  reset(){this.accumulator=0;}
  advance(dt,tick){
    if(!Number.isFinite(dt)||dt<0)throw Error('Invalid delta');
    this.accumulator=Math.min(this.accumulator+dt,this.step*this.maxSteps);
    let n=0;
    while(this.accumulator+1e-12>=this.step&&n<this.maxSteps){
      tick(this.step);this.accumulator=Math.max(0,this.accumulator-this.step);n++;
    }return n;
  }
}
export function stepSpring(state,target,dt,{frequency,damping,limit}) {
  if(![dt,frequency,damping,limit,target,...state].every(Number.isFinite)||
      dt<0||frequency<0||damping<0||limit<0)throw Error('Invalid spring');
  const w=2*Math.PI*frequency;
  if(w*dt>0.5)throw Error('Reduce timestep or frequency');
  const v=state[1]+(w*w*(target-state[0])-2*damping*w*state[1])*dt;
  const position=state[0]+v*dt;
  state[0]=Math.min(limit,Math.max(-limit,position));
  state[1]=state[0]!==position?0:v;
  return state;
}
```

The scalar spring is an approximation, not a full volumetric tissue solver. Run one per constrained local axis with measured displacement targets; use vetted region skinning/morph masks and collision projections, limit surface strain and preserve volume by corrective shapes. Require approved adult rig landmarks and garment profiles for regional body motion. Implement cloth XPBD separately, collision broadphase with capsule proxies; only add Rapier for rigid bodies/ragdoll if needed. Apply custom state after the correct humanoid transform update and before draw, with no overlap with VRM spring-owned bones. Rebind when source geometry is resculpted. Preserve export rest state.

**Tests:** tools/test-physics.mjs: 30/60/120Hz fixed-step equivalence, zero drive returns to rest, bounded displacement, no NaNs, pause/reset, long frame cap, no spring ownership overlap. Test at least idle, walk, run, turn, jump and garment-supported poses where available. Measure runtime cost independently.

### 09 — Fantasy/nonhuman creator (P2)

**Existing:** src/traits.js, ornaments.js, wings.js, lab-wings.json; four classic wings plus 60 Character Lab sets, seven wing categories, ear colors, wing animations and spring tips. Fantasy skin tones already exist.  
**Extend:** tails, horns, fur, scales, robotic parts, scars, claws, creature body tags and profile-specific bone mapping. Humanoid fantasy can use VRM. Nonhumanoid rigs must be GLB-only/engine adapters, not bogus VRM humanoids.

**Paths:** NEW src/rig/attachment-graph.js, src/rig/capabilities.js; modify traits.js, ornaments.js, pieces.js, wings.js, catalog.js, controls.js. Validate parent graph and produce parent-first order.

```js
export function attachmentOrder(nodes) {
  const map=new Map(nodes.map(n=>[n.id,n]));
  if(map.size!==nodes.length)throw Error('Duplicate node ID');
  const active=new Set(),done=new Set(),out=[];
  function visit(id){
    if(done.has(id))return;if(active.has(id))throw Error('Attachment cycle');
    const n=map.get(id);if(!n)throw Error('Missing node '+id);
    active.add(id);if(n.parent!=null)visit(n.parent);
    active.delete(id);done.add(id);out.push(n);
  }
  for(const n of nodes)visit(n.id);return out;
}
```

Author actual meshes, inverse bind matrices, skin weights, collider and LOD definitions, independent clips with original permissions. Preserve current wing IDs/palettes. Validate all attachment nodes exist, no cyclic graph, normalized weights, independently animated appendages, standard humanoid bone mapping. New creature assets require authorized source files and real bind-pose validation.

### 10 — Seeded genetics and procedural NPCs (P2)

**Existing:** templates, physique presets, recipe creation via CLI and MCP. No family/seeded generator identified in inspected core.  
**Extend:** seed generation, compatible recipe blend, locked fields, correlated latent traits, bounded variants and family/npc presets. Interpolate only compatible numeric parameters and never infer demographic traits or age from arbitrary reference images. Keep user-selected adult character profile.

**Paths:** NEW src/generation/seed.js, src/generation/variant.js; modify catalog.js, controls.js, tools/create.mjs and MCP. Actual seeded PRNG and numeric blend:

```js
export function rng(seed) {
  let x=seed>>>0;
  if(!x)x=0x6d2b79f5;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
export function blendValues(a,b,t,locked=new Set()) {
  if(!Number.isFinite(t)||t<0||t>1)throw Error('Invalid blend');
  const out={...a};
  for(const k of Object.keys(a)) {
    if(locked.has(k)||!Object.hasOwn(b,k))continue;
    if(!Number.isFinite(a[k])||!Number.isFinite(b[k]))throw Error('Expected numeric field');
    out[k]=a[k]*(1-t)+b[k]*t;
  }return out;
}
```

Store seed and generation version; validate resulting recipe. Random selection must filter wardrobe by fits(), use approved asset IDs, and handle missing IDs gracefully; no random independent extrema. Tests tools/test-generation.mjs: seed equality, seed diversity, lock preservation, no incompatible parts, reproducible exports. Batch generation should be streamed with cancellation.

### 11 — Weapon/attachment editor (P2)

**Existing:** ornaments, wings, fitted wardrobe; engine integration preserves rigs. No general socket gizmo found.  
**Extend:** generic equipment sockets for fictional game props, backpacks, helmets and tools, skeletal sockets with local TRS, mirroring, constraint and two-hand IK; read-only import first. A weapon model's grip is authored data, not guessed by bounding box.

**Paths:** NEW src/rig/socket.js, src/ui/socket-gizmo.js; modify ornaments.js, pieces.js, catalog.js, controls.js, preview.js, compose.js. Use Three.js matrix math:

```js
import {Matrix4} from 'three';
export function attachmentLocal(parentWorld,desiredWorld,gripLocal) {
  if([parentWorld,gripLocal].some(m=>Math.abs(m.determinant())<1e-10))
    throw Error('Non-invertible attachment transform');
  return new Matrix4().copy(parentWorld).invert().multiply(desiredWorld)
    .multiply(new Matrix4().copy(gripLocal).invert());
}
```

desiredWorld is grip target, not prop origin. Decompose matrix into TRS only if no shear/reflection issue; apply to attachment node under raw parent, preserve authored pivot; parentWorld and gripLocal use same units. Implement editor transform controls, reset and command history, fit check on both hands and clips. Test grip alignment <2 mm and <2° in fixture; no changes to unrelated bones. Export rigid attachments as nodes; engine reimport maps sockets explicitly.

### 12 — Universal export and integration (P0/P2)

**Existing:** src/avatar.js pack/read VRM, compose output; integration/kit.js builds ZIP with hash manifest, reference screenshots and pinned installers for Godot 4.6, Unity 6 URP, Unreal 5.5, Three r180; Blender helper. Historical docs compatibility tests are scoped and not fresh. Wing clips in exported VRM; standard body playback is preview-only.

**First action: provenance.** Replace unconditional metadata minimization for imports, preserve attribution and original license permissions/author entries. Existing metadata tests must be intentionally updated to assert preservation. Do not merely alter root LICENSE. Separate generated asset profile from imported source with explicit license decision. Inspect both projectSource and packAvatar callsites (including replaceTextures, worker, kit). Never grant commercial usage by default.

**Paths:** NEW src/exports/provenance.js, src/exports/validate.js, src/exports/profiles.js; modify avatar.js, editor.js, compose.js, integration/kit.js, tools/create.mjs, tests.

```js
export function preserveImportedMeta(original, name, thumbnailImage=original.thumbnailImage) {
  if(!Array.isArray(original.authors)||!original.authors.length||
      original.authors.some(a=>typeof a!=='string'||!a.trim())||
      original.licenseUrl!=='https://vrm.dev/licenses/1.0/')
    throw Error('Import requires valid VRM 1.0 author and license metadata');
  if(typeof name!=='string'||!name.trim())throw Error('Missing export name');
  const meta=structuredClone(original);
  meta.name=name.trim();
  if(thumbnailImage!==undefined)meta.thumbnailImage=thumbnailImage;
  return meta;
}
```

Keep original asset/extras credits on imports; validate thirdPartyLicenses and references rather than discarding. For composed owned assets keep manifest of all inputs, permissions, credits, source hashes. For new GLB export, retain skin, morph, clips, textures, valid node indices. Produce separate glTF/GLB and VRM profiles using original doc, not a rendered frame. Use headless Blender as optional isolated FBX conversion process (not in browser, no proprietary SDK required); test actual reimport and retain explicit conversion losses. OBJ is static mesh only. VRChat and Roblox require additional platform-specific validation, not simply an FBX extension. Mixamo requires suitable model and user-driven rigging workflow.

**Code — NEW src/exports/validate.js (Node adapter):**

```js
import validator from 'gltf-validator';
export async function validateGLB(bytes) {
  const result=await validator.validateBytes(bytes,{maxIssues:1000});
  if(result.issues.numErrors)throw Error(JSON.stringify(result.issues.messages.slice(0,20)));
  return result;
}
```

Install and pin validator only after reviewing license. glTF validation does not prove VRM conformance; separately validate VRMC schemas, rig bones, expressions, first person, MToon, spring indices, permissions and reimport. Maintain existing kit hashes and reference renders. Test tools/test-exports.mjs + test-metadata. See export compatibility table below.

### 13 — Built-in model optimization (P1/P2)

**Existing:** meshoptimizer dependency, src/mobile.js and ps2.js simplification/texture path, ps2-occlusion.js.  
**Extend:** measurable explicit LOD profiles, draw-call and texture budgeting, skin/UV/morph validation, unused mesh detection, atlas merge only for compatible materials, simplified meshes retain joints and morph targets. Don't simplify across boundaries, UV seams, material roles, eyelids or weight discontinuities. No blind transform on VRM extension indices.

**Paths:** NEW src/optimization/metrics.js, src/optimization/lod.js; modify mobile.js, ps2.js, avatar.js, controls.js. Derive stats from glTF accessors, distinguish primitives from actual render draw calls (MToon outlines add passes).

```js
export function geometryMetrics(doc) {
  let triangles=0,vertices=0,primitives=0;
  for(const mesh of doc.meshes??[])for(const p of mesh.primitives??[]){
    const n=doc.accessors[p.attributes.POSITION].count;
    const count=p.indices===undefined?n:doc.accessors[p.indices].count;
    vertices+=n;primitives++;
    const mode=p.mode??4;
    triangles+=mode===4?Math.floor(count/3):mode===5||mode===6?Math.max(0,count-2):0;
  }
  return {triangles,vertices,primitives,materials:doc.materials?.length??0};
}
```

Existing meshoptimizer should be preferred. For LOD use remaps for all vertex streams including targets and skinning, verify seam preservation and normalized weights. Use separate files/manifests per LOD; glTF does not have universally supported LOD switching. Report actual GPU render counters separately and decoded texture memory estimate. Tests tools/test-optimization.mjs: LOD keeps required bone/target mappings, triangle ratios, geometric silhouette tolerance, export invariants; no loss of existing PS2/Chibi semantics.

### 14 — Photography and lighting studio (P2)

**Existing:** preview.js directional/hemisphere lights, backdrop shadows, camera views, portrait, renderer; shading controls; hero/site scenery.  
**Extend:** studio rigs, HDRI with PMREM, explicit exposure, three-point lights, camera presets, render-only postfx, full-body turnarounds, alpha PNG, animation capture. Don't tie studio camera to physics. Existing exports generate previews; reuse.

**Paths:** NEW src/render/camera-poses.js, src/render/capture.js; modify preview.js, editor.js, integration/kit.js and shading.js. Code computes deterministic orbit positions.

```js
export function orbitPositions(target,distance,count,elevation=0) {
  if(!Array.isArray(target)||target.length!==3||!target.every(Number.isFinite)||
      !(distance>0)||!Number.isInteger(count)||count<1||count>360||
      !Number.isFinite(elevation))throw Error('Invalid orbit');
  return Array.from({length:count},(_,i)=>{
    const a=i*2*Math.PI/count,r=distance*Math.cos(elevation);
    return [target[0]+r*Math.sin(a),target[1]+distance*Math.sin(elevation),target[2]+r*Math.cos(a)];
  });
}
```

Use separate camera and offscreen render target for capture; save and restore render state in finally, release targets/PMREM. Cap capture dimensions by GPU maxTextureSize and memory, do tiled rendering if needed. Use MediaRecorder only for supported MIME types, no promises of universal video codec. Test pose framing front/side/back, alpha pixels, saved state, render image dimensions, no leaking GPU resources.

### 15 — AI and agent automation (P2/P3)

**Existing:** tools/mcp.js has list_items, search_stock, list_pieces, inspect_avatar, replace_item_texture, offset_item_surface, avatar_options, create_avatar; tools/create.mjs compiles recipes and outputs under exports with no overwrite. Agent instructions and integration skills.  
**Extend:** validated patch operations, reusable character variation/batch generator, reference matching from user-approved images, asset recommendation, repair diagnostics. Keep every AI-generated change editable/reversible. Do not send private source VRMs or reference images to an external provider without explicit consent. Treat agent output as untrusted data; no eval, arbitrary filesystem paths or shell commands.

**Paths:** NEW src/generation/recipe-patch.js, tools/batch-create.mjs; modify tools/mcp.js, tools/create.mjs, .agents/skills/create-avatar/SKILL.md. Code for allowlisted edits:

```js
const blocked=new Set(['__proto__','prototype','constructor']);
export function applyRecipePatch(recipe,operations,policies,validate) {
  if(!Array.isArray(operations)||operations.length>128)throw Error('Invalid operations');
  const next=structuredClone(recipe);
  for(const op of operations){
    const path=op.path;
    if(typeof path!=='string'||!Object.hasOwn(policies,path))throw Error('Forbidden path');
    const keys=path.split('.');
    if(keys.some(k=>blocked.has(k)))throw Error('Unsafe path');
    const value=policies[path](op.value);
    let parent=next;
    for(const key of keys.slice(0,-1)){
      if(!Object.hasOwn(parent,key)||!parent[key]||typeof parent[key]!=='object')
        throw Error('Missing parent '+key);
      parent=parent[key];
    }
    parent[keys.at(-1)]=value;
  }
  validate(next);return next;
}
```

Define policy from catalog schema; use diff preview/revert. For imported assets use separate capabilities, do not enable body sculpt automatically. MCP batch cap (e.g. 20), unique stems, never overwrite files, manifest output with errors per recipe, cancellation; no repository mutation. Tests tools/test-agent-patch.mjs: invalid path/prototype rejection, input not mutated, invalid value rejection, schema validation, unchanged locked fields.

### 16 — Professional editor and project workflow (P0/P1)

**Existing:** editor.change, grouped recipe history length 45, recent projects in IndexedDB, local save/download, panel/reset, shortcuts and import-only gating.  
**Extend:** autosave/recovery, size-aware undo, compare, slider search, favorite controls, wireframe/skeleton/collider/weight overlays, asset imports with provenance, plugin registry, batch export, project migrations. Debug overlays are runtime only. Store asset blobs once by content hash; keep working recipes referencing asset IDs, but export portable self-contained project option.

**Paths:** NEW src/state/history.js, src/state/autosave.js, src/state/assets.js, src/editor/capabilities.js; modify editor.js, projects.js, controls.js, worker.js and i18n. Start with immutable-style bounded history; use asset dedupe before increasing cap.

```js
export class History {
  constructor(limit=45){if(!Number.isInteger(limit)||limit<1)throw Error('Invalid history limit');this.limit=limit;this.past=[];this.future=[];}
  commit(before){this.past.push(structuredClone(before));if(this.past.length>this.limit)this.past.shift();this.future.length=0;}
  undo(current){if(!this.past.length)return current;this.future.push(structuredClone(current));return this.past.pop();}
  redo(current){if(!this.future.length)return current;this.past.push(structuredClone(current));return this.future.pop();}
}
```

Group slider drags as a single command. Add IndexedDB schema version 2 with drafts and blobs stores without deleting existing characters; atomic writes, quota handling, draft selection, clear draft only after successful explicit save/discard. Implement recovery after reload and stale worker cancellation. Tests tools/test-history.mjs, browser tests for undo/redo, recovery with invalid/oversized data, keyboard focus, worker races, switching style/outfit, accessible labels and reduced motion.

## 4. Execution sequence and integration handoff

Use individual small changes with independent test gates; don't deliver a monolithic PR or add all dependencies at once. No workstream is complete merely because a UI control exists. Every control must change the intended compiled or runtime data, reset correctly, and survive save/load.

| Phase | Workstreams | Dependency and release gate |
|---|---|---|
| A: safety/baseline | 12 provenance; 16 schema/state | Tests for imported restrictions and old v1 fixtures; baseline all current tests |
| B: anatomy | 01, 02 | Rig landmark and topology audit; worker/live equivalence and wardrobe fit matrix |
| C: runtime foundation | 08, 04 collision portions | Deterministic solver + standard spring ownership, shape-change reset, stable contact checks |
| D: materials/asset authoring | 03, 04, 05, 06, 09, 11 | Authorized asset manifests, capability registry, MToon baseline and portable fallback |
| E: animation | 07 | Bone-map/clip import, stable IK, export and reimport, wing regressions |
| F: delivery | 12 remaining, 13, 14 | Validate every format and profile separately; engine installs in disposable projects |
| G: generation/automation | 10, 15, 16 remaining | Recipe schema + permissions, batch export without overwrites, recovery and accessibility |

### First sprint checklist (do these in order)

1. Read AGENTS.md and relevant .agents/skills. Verify branch SHA, Node and asset lock. Capture baseline tests and build logs.
2. Fix avatar provenance policy: examine minimalMeta, projectSource, packAvatar, replaceTextures, export and CLI; test restrictive imported model remains restrictive, preserve author and credits. Keep user-owned model metadata editable, not silently reset.
3. Add src/schema/numeric.js and optional validated settings; use catalog.validate from worker/CLI. Expose same schema in agent options. Add legacy project round-trip tests.
4. Refactor sculpt fields without changing outputs; test old templates and v1 project fixtures against baseline bytes or geometry hashes (thumbnail may vary). Add actual authored landmark masks on two supported adult base fixtures. Verify bind-space conventions by querying source arrays and matrices.
5. Implement new shape parameters and UI through existing sculptLabels/sculptGroups and editor.change. Ensure PS2 rebuild pathways and Chibi feature gating. Existing source snapshot must include every altered accessor and joint; do not extend live reshape to changed topology until associations remain valid.
6. Add independent runtime scheduler, spring ownership map, pause/T-pose resets and physics diagnostics; sliders affect preview without full worker rebuild. Persist only validated settings and rebind after worker output.
7. Validate clothing using stock tops/bottoms, onepiece, armor, layered items and both supported bodies; include animation pose matrix; update docs. Add other workstreams in phases.

### Exact data flow integration

- Recipe load: editor.openProject calls normalizeHair(normalizeOutfit(p)), validates then assigns recipe, initial and viewer. Introduce schema normalization after those calls and before validate, or centralize both in shared utility consumed by compose and CLI.
- Shape edit: controls.panel uses change(apply, control). Use stable IDs e.g. sculpt.values.torsoLength; existing change checks sculpt. prefix and uses viewer.reshape only for Sculpt. For non-Sculpt let worker rebuild. Never directly write export binary from UI outside liveSculpt.
- Build: worker calls compose(recipe, lib, load, beforeSculpt); compose fits pieces, maps materials, calls shape, fitDrape then sculpt; callback saves source for Sculpt; PS2/mobile processing occurs after packing. New mesh-altering code must call syncBounds and preserve source representation. Ensure the worker callback captures correct mesh/skin source state.
- Frame: preview.draw calls motion.frame(dt) then renderer.render. playback.frame drives normalized bones, expressions and wings, then model.update() and manual Fcl_ morphs. Use one explicit scheduler per avatar. For new custom deformation, sample final bone transforms after model.update, apply only custom-owned nodes/targets, update world matrices, render. For standard springs let model.update drive them. On resetPose and setModel, clear custom solver state. No runtime offsets in output doc.
- Save: editor.save serializes recipe and stores recent; add optional autosave project schema and asset manifest, no transient velocities. Editor export currently repacks output doc/binary; preserve static baked shape, portable spring data and authored clips. New export profiles should consume compiled bytes and validated recipe. Keep original VRM and source texture files separate.
- Engine: kit selects already compiled VRM and generates reference images/installers. Preserve the same SHA across engine kits for one avatar. Extend manifest with per-feature support and output profile, not an unconditional “works everywhere”.
- MCP: tools/create.mjs currently validates/compiles and writes new recipe and VRM files under exports. Every new user-facing parameter must reach this path or be explicitly preview-local; new agent commands should share validation, not invent alternate parameter grammar.
- Asset compiler: custom assets use staged private catalog; library-lock checks reviewed distributed tree. Add import pipeline to validate geometry and manifest, regenerate lock via existing tooling after review. Never add personal files to public/library.

## 5. Compatibility and export contract

Source: repository [compatibility report](https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/docs/compatibility.md). It reports historical rendering on Windows with RTX 4090, Godot/Unity/Unreal/Blender and Three with narrow fixtures. That is useful evidence but not current tests of new work.

| Capability | VRM 1.0 | Plain GLB | FBX (optional Blender) |
|---|---|---|---|
| Static mesh proportions and surface details | baked | baked | verify conversion |
| Skin weights and skeleton | VRM humanoid mapping + glTF skin | glTF skin | verify skeleton axes/binds |
| Morph targets | glTF targets + expression metadata when mapped | glTF targets | verify shape keys |
| MToon | native VRMC_materials_mtoon | extension may be ignored | material approximation |
| PBR | renderer/VRM compatibility must be tested | standard glTF PBR | approximate |
| Basic spring bones | VRMC_springBone, compatible nodes/colliders | extension may be ignored | custom engine setup |
| Custom cloth/tissue/ragdoll | not native; optional runtime sidecar | custom runtime | custom runtime |
| Wing/body clips | glTF clips possible; importer-dependent | glTF clips | verify clip sampling |
| VRMA | separate file, verify target | separate format | bake supported clips |
| Custom shaders/postfx/HDRI | preview or baked fallback | custom shader unsupported generally | approximation only |
| Project edit history/recipe | external .avatar.json | external | external |
| Nonhumanoid | unsupported as VRM humanoid | suitable | suitable after testing |
| LODs | separate files + manifest | separate files | separate files |

### Target test matrix (recommended, NOT verified by this audit)

| Target | Existing baseline | Additional release check |
|---|---|---|
| Godot | 4.6 Forward+, pinned godot-vrm commit e15199f | user's target Godot version separately; GLB import, animation, skeleton, skin/cloth, runtime spring support |
| Unreal | 5.5.4, VRM4U historical version | test exact user's engine version; FBX skeleton retarget, normals, materials and map; no promise later versions work |
| Unity | 6000.3.12f1 URP and UniVRM 0.131.5 | test target installed version and build (not only editor) |
| Three.js | r180 + three-vrm 3.6.0 in kit | VRMLoaderPlugin, expressions, skin, outline, custom runtime |
| Blender | 4.3.2 + VRM format extension | save/reopen .blend; optional FBX round-trip, compare basis and shape keys |
| Mixamo | not verified | approved rig/FBX, reimport animated clip, weight and units check |
| Babylon.js | not verified | GLB skin/morph/clip fallback; VRM support through compatible importer |
| Roblox / VRChat | not verified | platform-specific requirements and permissions; separate profiles |
| OBJ | not verified | static mesh only, no bones, expressions or physics |

### License and dependencies

Use versions pinned by the project's lock. For new packages, review exact release/package/license/peer requirements, run isolated tests, and lock approved version rather than installing latest blindly. These are recommended open-source options, not required dependencies in every build.

| Dependency | Use | License / review |
|---|---|---|
| three / @pixiv/three-vrm | current primary renderer, VRM loading/springs | existing; inspect installed notices |
| meshoptimizer | current simplification / vertex optimization | existing, MIT upstream; keep remaps |
| fast-png / fflate / zod | existing image, archive, validation | existing; collect installed notices |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | optional geometry queries | MIT; rebuild/refit for deforming geometry, not automatic signed SDF |
| [glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) | dev/CI glTF validation | Apache-2.0 upstream; verify chosen npm package and notices |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | optional GLB conversions | core MIT; inspect each package (view package has distinct license); unknown VRM extensions may not round-trip |
| [Rapier](https://github.com/dimforge/rapier/tree/master/typescript) | optional rigid-body/ragdoll WASM | Apache-2.0; old rapier.js repository archived; test version, WASM distribution and browser CSP |
| [MediaPipe](https://github.com/google-ai-edge/mediapipe) | optional local landmark tracking | Apache-2.0 code; review model weights separately, consent/camera restrictions |
| [Blender](https://www.blender.org/about/license/) | optional standalone CLI conversion | GPL v2-or-later upstream; respect distribution rules and separate process, audit scripts/addons |
| [UniVRM](https://github.com/vrm-c/UniVRM), [godot-vrm](https://github.com/V-Sekai/godot-vrm), [VRM4U](https://github.com/ruyo/VRM4U) | existing integration importers | preserve pinned configurations and review individual plugin licenses and binaries |

Dependency approval process: npm view PACKAGE version license peerDependencies dist.integrity; inspect exact published tarball license and transitive notices; create license inventory; install with exact version in a local work branch only after review. Dev-only validators stay out of browser bundles. Never publish personal source assets or include licensed assets without permissions. Public/library has a motion CREDITS.txt; this audit did not verify every asset's author, license or redistribution rights. Build a per-asset provenance record (source URI, author, license, permitted uses, redistribution permission, SHA-256, changes, required attribution); unknown assets default to blocked distribution. Current README's royalty-free exported character assertion does not override separately imported third-party assets. VRM permissions are specified in meta and must not be upgraded automatically.

## 6. Measurable performance and validation

These are proposed targets to establish after collecting current baseline, not measured results. Set per-device budgets and report deviations before changing targets. Target Doc's RTX 3060 desktop and Iris Xe laptop, plus a representative mobile browser; compare same avatar, build mode, scene, viewport and device-pixel ratio across versions.

| Metric | Desktop target | Laptop/mobile target |
|---|---:|---:|
| Studio preview steady frame p95 | <=16.7 ms at 1080p | <=33.3 ms at 720p, quality adjusted |
| Custom secondary motion CPU p95 | <=2 ms per avatar | <=3 ms per avatar, lower quality |
| Slider input to visible geometry p95 | <=65 ms for live Sculpt | <=120 ms |
| Full avatar rebuild p95 | <=2 seconds warm | <=4 seconds warm |
| Per-frame allocation | near-zero in solver | near-zero |
| Source cache | measured byte cap e.g. 256 MiB | e.g. 96 MiB |
| Texture limit | 2K typical, 4K optional | 1K–2K profile |
| Model target budgets | 75k triangles, <=35 draw calls as starting gameplay budget | 25k triangles, <=20 draws as starting budget |

Report triangles, material primitives vs actual draw calls, skinned vertices, morph count, bone count, GPU textures, peak JS heap where available, FPS and frame p50/p95/p99, worker build and export time. Measure 10-second warmup and 60-second sample with idle and locomotion. Compare with features disabled. Treat these numbers as tuning objectives rather than universal limits; high detail and existing assets can exceed them. Workers should use byte-bounded LRU, transfer typed arrays, discard stale ticket results, release references on disposal. Use render.info after render, Chrome performance tools, and browser-supported memory instrumentation; do not rely on optional memory APIs across platforms.

### Test architecture and actual commands

Existing npm test enumerates six files explicitly; add each new test file to package.json script or introduce a narrow glob covering only *.mjs unit tests (do not accidentally include interactive CJS scripts). Keep existing tests: test-reports, test-metadata, test-locales, test-wardrobe-fit, test-wings, test-upgrades. Check test-editor/test-site/test-library runner requirements. Test all templates, two base bodies and three builds, every new feature's min/default/max and combined extremes. Assert legacy old recipes stay unchanged when extension disabled. Use source control fixture data only if redistribution authorized.

```sh
npm ci
npm run library:check
npm test
npm run build
node --test tools/test-anatomy.mjs tools/test-physics.mjs tools/test-generation.mjs
```

Last command is intended after creating those NEW tests. Baseline npm test must pass before and after every phase. Add browser tests that drag each control, query actual geometry or solver state, reset, undo/redo, save/reopen, export/reimport; use real clothed fixtures. Assert runtime bounds deterministically instead of relying on visual screenshots alone. Screenshots serve as supporting regression evidence, never only proof.

### Example regression tests (NEW tools/test-roadmap-core.mjs)

The following tests use the exact proposed modules above. The standalone smoke run for this roadmap extracts functions into temporary files; integration tests should import actual modules.

```js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finiteRange,numericRecord} from '../src/schema/numeric.js';
import {localDisplacement} from '../src/anatomy/fields.js';
import {FixedStepper,stepSpring} from '../src/physics/scheduler.js';
import {rng,blendValues} from '../src/generation/seed.js';
import {attachmentOrder} from '../src/rig/attachment-graph.js';
import {preserveImportedMeta} from '../src/exports/provenance.js';
import {compositeRGBA} from '../src/materials/layers.js';
import {History} from '../src/state/history.js';
test('validation rejects nonfinite and unrecognized values',()=>{
  assert.throws(()=>finiteRange(NaN,0,1,'x'));
  assert.throws(()=>numericRecord({bad:1},{x:{min:0,max:1,default:0}}));
});
test('deformation is local and returns to zero outside region',()=>{
  assert.deepEqual(localDisplacement([2,0,0],[0,0,0],[1,1,1],[0,0,1],0.1),[2,0,0]);
});
test('fixed step stable across rates',()=>{
  function sim(hz){
    let s=[0,0];const stepper=new FixedStepper();
    for(let i=0;i<hz*2;i++)stepper.advance(1/hz,dt=>stepSpring(s,0.01,dt,{frequency:3,damping:0.7,limit:0.03}));
    return s;
  }
  assert.ok(Math.abs(sim(30)[0]-sim(120)[0])<1e-9);
  assert.ok(Math.abs(sim(60)[0]-0.01)<1e-3);
});
test('deterministic generation and lock',()=>{
  let a=rng(42),b=rng(42);
  assert.deepEqual(Array.from({length:10},a),Array.from({length:10},b));
  assert.deepEqual(blendValues({x:0,y:2},{x:2,y:4},.5,new Set(['y'])),{x:1,y:2});
});
test('attachments detect cycles',()=>{
  assert.throws(()=>attachmentOrder([{id:'a',parent:'b'},{id:'b',parent:'a'}]));
});
test('imported restrictive metadata survives rename',()=>{
  const original={name:'Original',authors:['Artist'],licenseUrl:'https://vrm.dev/licenses/1.0/',commercialUsage:'personalNonProfit',thirdPartyLicenses:'https://example.org/license'};
  const out=preserveImportedMeta(original,'Renamed');
  assert.deepEqual(out.authors,original.authors);
  assert.equal(out.commercialUsage,original.commercialUsage);
  assert.equal(out.thirdPartyLicenses,original.thirdPartyLicenses);
  assert.equal(original.name,'Original');
});
test('transparent layer leaves base color intact',()=>{
  assert.deepEqual([...compositeRGBA([20,40,60,255],[255,0,0,0])],[20,40,60,255]);
});
test('history undo and redo preserves independent values',()=>{
  const h=new History(2);h.commit({v:1});
  assert.deepEqual(h.undo({v:2}),{v:1});
  assert.deepEqual(h.redo({v:1}),{v:2});
});
```

Place stepSpring in scheduler.js initially for the above tests, or move it into spring.js and adjust that import. Likewise keep blendValues beside rng initially or split with import update. Do not duplicate implementations.

### Review matrix for each merge

- Unit tests and existing fixture tests green. Baseline and actual numbers recorded, not fabricated.
- Runtime checks: no NaNs, stable quaternion norms and skin weights, no cumulative drift, bound updates correct; pause/reset and model swaps stable.
- Artifact checks: export/read-back using readAvatar and VRM loader; glTF validation plus VRM schema checks; unchanged source restrictions; texture alpha and offsets valid; no external image URI; correct humanoid and spring references.
- UI: meaningful controls only when supported; labels localized; keyboard and touch; all reset paths work; browser build, desktop archive and CLI invoke same validation.
- Engine: actual import tests with target versions; logs/screenshots; verify animated clip, skeleton, material and expression; record preview-only features, conversion losses and untested platforms.
- Security: cap import file size, image dimensions, decoded mesh sizes and batch limits; no remote asset fetching unless allowed, no arbitrary path or shell execution; prevent zip traversal in installers; inspect existing kit setup before changing destinations; backups and rollback.
- Licensing: source credits, asset permission and provenance manifest; review dependencies; do not redistribute personal or unauthorized files.

## 7. References and further inspection

Primary snapshot:
- https://github.com/DocDamage/mazat/tree/d91276c0509d4442a7cea6abe01dbb5e05150bd3
- https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/package.json
- https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/AGENTS.md
- https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/docs/compatibility.md
- https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/tools/test-metadata.mjs
- https://github.com/DocDamage/mazat/blob/d91276c0509d4442a7cea6abe01dbb5e05150bd3/src/avatar.js

Specifications and dependency evidence:
- https://github.com/vrm-c/vrm-specification/tree/master/specification/VRMC_vrm-1.0 — VRM humanoid format and metadata.
- https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/meta.md — model metadata, attribution and usage.
- https://github.com/vrm-c/vrm-specification/tree/master/specification/VRMC_springBone-1.0 — springs, parameters and colliders.
- https://github.com/KhronosGroup/glTF-Validator — validator scope.
- https://github.com/gkjohnson/three-mesh-bvh/blob/master/LICENSE — MIT.
- https://github.com/donmccurdy/glTF-Transform/blob/main/LICENSE.md — MIT root.
- https://github.com/dimforge/rapier/tree/master/typescript — maintained Rapier JS location.
- https://github.com/google-ai-edge/mediapipe — tracking project.
- https://www.blender.org/about/license/ — Blender licensing.

## 8. Final agent instruction

Implement one phase at a time in the user's local checkout. Do not modify the repository until the user requests implementation. Respect existing work, library lock, privacy and agent instructions. Use the real code examples as testable primitives, not as a substitute for imported asset validation or complete integration. All proposed high-level features must result in functional UI, saved schema, runtime/compiled behavior, tests and honest export reports; where data or platform support is missing, identify the exact asset or environment needed and stop that feature rather than inventing it. No placeholders, fabricated test results or hidden fallback claims.


## Appendix A — Pinned source retrieval manifest

All 79 listed files returned UTF-8 content successfully from the pinned GitHub commit. Counts are lines in retrieved text (including a trailing empty line if present), not code complexity metrics. Binary assets were not materialized.

| Path | Retrieved text lines |
|---|---:|
| `.agents/skills/create-avatar/SKILL.md` | 67 |
| `.agents/skills/edit-avatar-item/SKILL.md` | 15 |
| `.agents/skills/import-mazat/SKILL.md` | 59 |
| `.github/workflows/agent-bugs.yml` | 37 |
| `.github/workflows/pages.yml` | 73 |
| `AGENTS.md` | 7 |
| `LICENSE` | 21 |
| `README.md` | 72 |
| `docs/compatibility.md` | 58 |
| `package.json` | 41 |
| `src/avatar.js` | 207 |
| `src/catalog.js` | 273 |
| `src/cel.js` | 173 |
| `src/chibi.js` | 388 |
| `src/compose.js` | 701 |
| `src/controls.js` | 1042 |
| `src/dyes.js` | 71 |
| `src/editor.js` | 982 |
| `src/fit.js` | 436 |
| `src/footwear.js` | 97 |
| `src/geometry.js` | 83 |
| `src/hair.js` | 87 |
| `src/hairstyles.json` | 471 |
| `src/hero.js` | 151 |
| `src/i18n.js` | 83 |
| `src/integration/MazatPS2.shader` | 60 |
| `src/integration/MazatVerify.cs` | 157 |
| `src/integration/blender_preview.py` | 180 |
| `src/integration/godot.gd` | 30 |
| `src/integration/integrate.py` | 262 |
| `src/integration/kit.js` | 246 |
| `src/integration/loader.mjs` | 288 |
| `src/integration/panel.js` | 175 |
| `src/integration/ps2.hlsl` | 46 |
| `src/integration/unreal.py` | 235 |
| `src/integration/verify.gd` | 77 |
| `src/lab-wings.json` | 63 |
| `src/layers.js` | 254 |
| `src/library.js` | 112 |
| `src/live-sculpt.js` | 64 |
| `src/markings.js` | 138 |
| `src/mobile.js` | 390 |
| `src/motion.js` | 43 |
| `src/ornaments.js` | 420 |
| `src/physiques.js` | 183 |
| `src/pieces.js` | 789 |
| `src/playback.js` | 413 |
| `src/preview.js` | 258 |
| `src/projects.js` | 47 |
| `src/ps2-occlusion.js` | 169 |
| `src/ps2.js` | 282 |
| `src/rig.js` | 54 |
| `src/sculpt.js` | 510 |
| `src/shading.js` | 174 |
| `src/strands.js` | 233 |
| `src/templates.js` | 434 |
| `src/traits.js` | 116 |
| `src/wardrobe.js` | 513 |
| `src/wardrobe.json` | 431 |
| `src/wings.js` | 583 |
| `src/worker.js` | 54 |
| `tools/capture-park.cjs` | 37 |
| `tools/check-library.mjs` | 146 |
| `tools/create.mjs` | 278 |
| `tools/library-lock.mjs` | 35 |
| `tools/mcp.js` | 241 |
| `tools/package_studio.py` | 34 |
| `tools/record-compatibility.mjs` | 22 |
| `tools/report-bug.mjs` | 250 |
| `tools/social.cjs` | 18 |
| `tools/test-editor.cjs` | 150 |
| `tools/test-library.cjs` | 92 |
| `tools/test-locales.mjs` | 38 |
| `tools/test-metadata.mjs` | 116 |
| `tools/test-reports.mjs` | 155 |
| `tools/test-site.cjs` | 86 |
| `tools/test-upgrades.mjs` | 126 |
| `tools/test-wardrobe-fit.mjs` | 370 |
| `tools/test-wings.mjs` | 214 |

## Appendix B — Roadmap snippet verification

In the isolated scratch environment, Node v24.24.0 syntax-checked all 19 JavaScript blocks with `node --check`. Eight standalone Node smoke tests passed against the extracted dependency-free primitives: numeric validation, local field falloff, fixed-step convergence across rates, deterministic seed and locked blend, attachment cycles, restrictive metadata preservation, alpha compositing, and history. Third-party-dependent Three.js/validator examples were syntax checked only. The source repository was not modified or executed; npm test/build, actual asset deformation, browser rendering, and engine import remain implementation gates.
