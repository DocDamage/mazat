# Infinity Puzzle Background

An animated, zero-gap interlocking infinity-sign (`∞`) WebGL background modeled after the isometric simplex-wave background on [kingandqueenlion.com/books](https://www.kingandqueenlion.com/books).

## Files

- **`infinityPuzzleBackground.js`** — Drop-in Three.js ES module (compatible with Three.js r150–r180+, tested with `three@0.180.0`). Uses a single GPU-instanced `THREE.InstancedBufferGeometry` draw call for 1,320 tiles.
- **`infinity-puzzle-three-demo.html`** — Standalone Three.js demo with the module inlined so it plays directly over `file://` (with camera mode and pause controls).
- **`infinity-puzzle-background.html`** — Zero-dependency raw WebGL version (no CDN required) with a full collapsible **Controls** panel for palettes, custom colors, camera views, wave settings, zoom, puzzle gap, and loop depth/contrast.

## Three.js Integration

Copy `infinityPuzzleBackground.js` into your project and import it:

```js
import * as THREE from "three";
import {
  createInfinityPuzzleBackground,
  createInfinityPuzzleCamera,
  resizeInfinityPuzzleCamera,
  setInfinityPuzzleCameraView
} from "./infinityPuzzleBackground.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const bg = createInfinityPuzzleBackground({
  shadowColor: "#000000",
  lightColor: "#05d7ff",
  speed: 20,
  noiseScale: 86,
  noiseRange: 39,
  gap: 0.0
});
scene.add(bg.mesh);

const camera = createInfinityPuzzleCamera(window.innerWidth, window.innerHeight, {
  viewSize: 15,
  viewMode: "iso" // "iso" | "tilt" | "top"
});

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeInfinityPuzzleCamera(camera, window.innerWidth, window.innerHeight, 15);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  bg.update(clock.getDelta());
  renderer.render(scene, camera);
});

// When unmounting/destroying:
// bg.dispose();
```

### API Reference

| Method / Property | Description |
| --- | --- |
| `bg.mesh` | `THREE.Mesh` ready to add to any `THREE.Scene` (`frustumCulled = false`). |
| `bg.update(deltaSeconds)` | Advances the wave animation (delta-normalized to 60fps; matches the reference `0.00016 * speed` per frame). |
| `bg.paused` | Boolean getter/setter to pause or resume motion. |
| `bg.setColors({ shadowColor, lightColor })` | Updates shadow/light colors in `THREE.SRGBColorSpace` (`toneMapped: false` so hex colors stay exact). |
| `bg.setParams({ speed, noiseScale, noiseRange, waveHeight, gap, eyeDepthScale, eyeFloorShade, lightDirection, lightIntensity })` | Live-updates animation, lighting, and tile relief parameters. |
| `setInfinityPuzzleCameraView(camera, mode)` | Switches between `"iso"`, `"tilt"`, and `"top"`. |
| `resizeInfinityPuzzleCamera(camera, w, h, viewSize)` | Updates the orthographic frustum on viewport resize. |
| `bg.dispose()` | Frees GPU geometry and shader material. |

### Layering Behind a 3D Game Scene

If your game uses a separate perspective camera:

```js
renderer.autoClear = false;
renderer.clear();
renderer.render(bgScene, bgCamera);
renderer.clearDepth();
renderer.render(gameScene, gameCamera);
```

## Configuration Defaults

Calibrated to match the reference site:

- `shadowColor`: `"#000000"` *(Tip: try `"#021016"` if you want dark wave troughs to stay faintly visible.)*
- `lightColor`: `"#05d7ff"`
- `lightDirection`: `[82, 50, 25]`
- `speed`: `20`
- `noiseScale`: `86`
- `noiseRange`: `39`
- `gap`: `0.0` (tight zero-gap interlocking fit)
- `cols` / `rows`: `22` × `60` (1,320 tiles)

## Raw WebGL Standalone Controls

In `infinity-puzzle-background.html`:

- **`Space`** — Pause / Play
- **`H`** — Hide / Show UI
- **Query string overrides:** `?ui=0&view=tilt&light=ff9f43&shadow=050200&speed=28&zoom=14`

## How the Tessellation Works

Each tile spans width `W = 3.2` and row height `H = 1.0`, with outer boundaries:

$$z(x) = \pm\left(\frac{H}{2} - A\cos\left(\frac{4\pi x}{W}\right)\right)$$

Odd rows shift horizontally by `Δx = W / 4`, shifting the cosine wave by `π` so every row's lobes lock seamlessly into the adjacent row's pinched waist with zero gaps or overlaps. Twin teardrop cutouts are placed closer together within each tile than between neighboring tiles, framed with smooth cylindrical walls and chamfered bevel rims so individual `∞` pieces read clearly even on flat wave crests.
