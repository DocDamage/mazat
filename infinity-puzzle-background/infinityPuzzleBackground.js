/**
 * Interlocking Infinity (∞) Puzzle Background for Three.js (r150–r180+)
 *
 * Recreates the isometric WebGL simplex-wave aesthetic of
 * https://www.kingandqueenlion.com/books using exact zero-gap interlocking
 * infinity-sign (∞) puzzle tiles driven by a single GPU-instanced draw call.
 *
 * Quick start:
 *   import * as THREE from "three";
 *   import {
 *     createInfinityPuzzleBackground,
 *     createInfinityPuzzleCamera,
 *     resizeInfinityPuzzleCamera
 *   } from "./infinityPuzzleBackground.js";
 *
 *   const bg = createInfinityPuzzleBackground();
 *   scene.add(bg.mesh);
 *
 *   const camera = createInfinityPuzzleCamera(window.innerWidth, window.innerHeight);
 *
 *   // In your render loop:
 *   bg.update(deltaSeconds);
 *
 *   // On resize:
 *   resizeInfinityPuzzleCamera(camera, window.innerWidth, window.innerHeight);
 *
 *   // On cleanup:
 *   bg.dispose();
 */

import * as THREE from "three";

export const INFINITY_PUZZLE_DEFAULTS = Object.freeze({
  // Colors (exact match to kingandqueenlion.com/books)
  shadowColor: "#000000",
  lightColor: "#05d7ff",
  lightDirection: [82, 50, 25],
  lightIntensity: 1.0,

  // Wave motion (calibrated to reference site: speed 20, noiseScale 86, noiseRange 39)
  speed: 20,
  noiseScale: 86,
  noiseRange: 39,
  waveHeight: 1.25,
  initialTime: 1.4,

  // Puzzle grid & tile sculpting
  cols: 22,
  rows: 60,
  tileWidth: 3.2,
  tileHeight: 1.0,
  waveAmplitude: 0.33,
  gap: 0.0,
  eyeDepthScale: 1.0,
  eyeFloorShade: 0.34,
  arcSteps: 18,
  endSteps: 2,

  // Camera defaults
  viewSize: 15.0,
  viewMode: "iso", // "iso" | "tilt" | "top"
  renderOrder: -10
});

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aGridPosition;
  attribute float aPartKind;

  uniform float uTime;
  uniform float uGridSize;
  uniform float uNoiseScale;
  uniform vec2 uNoiseClamp;
  uniform float uNoisePositionFactor;
  uniform float uTileScale;
  uniform float uEyeDepthScale;

  varying vec3 vNormal;
  varying float vNoiseFract;
  varying float vPartKind;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise2(vec2 v) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
      -0.577350269189626,
      0.024390243902439
    );
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float mapRange(float value, float inMin, float inMax, float outMin, float outMax) {
    return outMin + (value - inMin) * (outMax - outMin) / (inMax - inMin);
  }

  void main() {
    vec2 uv = (aGridPosition.xz / uGridSize) * uNoiseScale;
    float noiseValue = 0.0;
    noiseValue += snoise2(uv + vec2(uTime));
    noiseValue += snoise2(uv + vec2(sin(uTime), cos(uTime)));
    noiseValue *= 0.5;
    noiseValue = clamp(noiseValue, uNoiseClamp.x, uNoiseClamp.y);

    float noiseFract = mapRange(noiseValue, uNoiseClamp.x, uNoiseClamp.y, 0.0, 1.0);

    vec3 localPos = position;
    // Scale recessed eye well wall / floor depth independently of outer bevels
    if (aPartKind > 3.5) {
      localPos.y *= uEyeDepthScale;
    }
    localPos.xz *= uTileScale;

    vec3 instancePos = localPos + aGridPosition;
    instancePos.y += noiseValue * uNoisePositionFactor;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(instancePos, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vNoiseFract = noiseFract;
    vPartKind = aPartKind;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uShadowColor;
  uniform vec3 uLightColor;
  uniform vec3 uLightPosition;
  uniform float uLightIntensity;
  uniform float uEyeFloorShade;

  varying vec3 vNormal;
  varying float vNoiseFract;
  varying float vPartKind;

  void main() {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, uLightPosition);
    float lightFactor = max(ndl, 0.0) * uLightIntensity;

    if (vPartKind > 0.5 && vPartKind < 1.5) {
      // Outer puzzle chamfer bevel: crisp bright cyan rim on sunward edges,
      // subtle dark groove on shaded edges so every ∞ stays distinct
      float sideBias = clamp(ndl * 1.45, 0.0, 1.0);
      lightFactor = mix(0.06, 0.96, sideBias) * uLightIntensity;
    } else if (vPartKind > 1.5 && vPartKind < 2.5) {
      // Outer vertical riser wall
      lightFactor = mix(0.03, 0.98, max(ndl, 0.0)) * uLightIntensity;
    } else if (vPartKind > 2.5 && vPartKind < 3.5) {
      // Inner eye chamfer bevel lip
      lightFactor = mix(0.14, 1.0, clamp(ndl * 1.35 + 0.15, 0.0, 1.0)) * uLightIntensity;
    } else if (vPartKind > 3.5 && vPartKind < 4.5) {
      // Inner eye smooth cylindrical wall
      lightFactor = clamp(max(ndl, 0.0) * 1.15 + 0.05, 0.0, 1.0) * uLightIntensity;
    } else if (vPartKind > 4.5) {
      // Recessed eye floor
      lightFactor *= uEyeFloorShade;
    }

    vec3 color = mix(uShadowColor, uLightColor, clamp(lightFactor * vNoiseFract, 0.0, 1.0));
    gl_FragColor = vec4(color, 1.0);
  }
`;

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/** Convert a CSS hex color, numeric hex, or THREE.Color directly to sRGB [0..1] vec3
 *  so ShaderMaterial matches the exact website hex codes regardless of renderer.outputColorSpace. */
function toSRGBVec3(value, target = new THREE.Vector3()) {
  const c = value instanceof THREE.Color ? value : new THREE.Color(value);
  const rgb = { r: 0, g: 0, b: 0 };
  c.getRGB(rgb, THREE.SRGBColorSpace);
  return target.set(rgb.r, rgb.g, rgb.b);
}

/**
 * Builds the unit interlocking infinity-sign (∞) puzzle piece geometry.
 *
 * Zero-gap periodic tessellation proof:
 *   z_top(x) =  0.5*H - A*cos(4π*x/W)
 *   z_bot(x) = -0.5*H + A*cos(4π*x/W)
 *   Odd rows shifted by Δx = W/4 satisfy row(j+1).z_bot(x) === row(j).z_top(x).
 */
export function buildInfinityTileGeometry({
  tileWidth = INFINITY_PUZZLE_DEFAULTS.tileWidth,
  tileHeight = INFINITY_PUZZLE_DEFAULTS.tileHeight,
  waveAmplitude = INFINITY_PUZZLE_DEFAULTS.waveAmplitude,
  arcSteps = INFINITY_PUZZLE_DEFAULTS.arcSteps,
  endSteps = INFINITY_PUZZLE_DEFAULTS.endSteps
} = {}) {
  const TILE_W = tileWidth;
  const TILE_H = tileHeight;
  const AMP = waveAmplitude;
  const TILE_BOTTOM_Y = -2.8;
  const BEVEL_DROP = -0.068;
  const EYE_BEVEL_DROP = -0.042;
  const EYE_BASE_DEPTH = -0.44;

  // Gestalt-paired teardrop eye centers (pulled inward from W/4 so twin eyes pair unmistakably as ∞)
  const scaleW = TILE_W / 3.2;
  const scaleH = TILE_H / 1.0;
  const EYE_CX = 0.68 * scaleW;
  const EYE_RX = 0.39 * scaleW;
  const EYE_RZ = 0.30 * scaleH;

  const zTopAt = (x) => 0.5 * TILE_H - AMP * Math.cos((4 * Math.PI * x) / TILE_W);
  const zBotAt = (x) => -0.5 * TILE_H + AMP * Math.cos((4 * Math.PI * x) / TILE_W);

  const waveNormalTop = (x) => {
    const dzdx = AMP * ((4 * Math.PI) / TILE_W) * Math.sin((4 * Math.PI * x) / TILE_W);
    const len = Math.hypot(dzdx, 1) || 1;
    return [-dzdx / len, 1 / len];
  };

  const waveNormalBot = (x) => {
    const dzdx = -AMP * ((4 * Math.PI) / TILE_W) * Math.sin((4 * Math.PI * x) / TILE_W);
    const len = Math.hypot(dzdx, 1) || 1;
    return [dzdx / len, -1 / len];
  };

  const topLipPoint = (ox, oz) => {
    const cosVal = Math.cos((4 * Math.PI * ox) / TILE_W);
    const atWaist = Math.abs(ox) < 0.001;
    const insetZ = 0.062 * scaleH * (1.0 - 0.36 * cosVal * cosVal);
    const lz = oz > 0 ? Math.max(0.05 * scaleH, oz - insetZ) : Math.min(-0.05 * scaleH, oz + insetZ);

    let lx = ox;
    if (!atWaist) {
      const endFactor = Math.max(0, (Math.abs(ox) - TILE_W * 0.42) / (TILE_W * 0.08));
      const insetX = 0.065 * scaleW * endFactor * endFactor;
      lx = ox > 0 ? ox - insetX : ox + insetX;
    }
    return [lx, lz];
  };

  const innerEyePoint = (eyeCx, theta, expand) => {
    const sideSign = eyeCx > 0 ? 1 : -1;
    const taper = 1.0 - 0.14 * Math.cos(theta) * sideSign;
    const rx = EYE_RX + expand * scaleW;
    const rz = (EYE_RZ + expand * scaleH) * Math.max(0.76, taper);
    return [eyeCx + Math.cos(theta) * rx, Math.sin(theta) * rz];
  };

  const positions = [];
  const normals = [];
  const kinds = [];

  const pushVert = (p, n, kind) => {
    positions.push(p[0], p[1], p[2]);
    normals.push(n[0], n[1], n[2]);
    kinds.push(kind);
  };

  const pushTri = (a, na, b, nb, c, nc, kind) => {
    pushVert(a, na, kind);
    pushVert(b, nb, kind);
    pushVert(c, nc, kind);
  };

  const pushQuadSmooth = (p0, n0, p1, n1, p2, n2, p3, n3, kind) => {
    pushTri(p0, n0, p1, n1, p2, n2, kind);
    pushTri(p0, n0, p2, n2, p3, n3, kind);
  };

  const UP = [0, 1, 0];

  const buildLobe = (eyeCx, xMin, xMax) => {
    const outer = [];
    const outerNormals = [];

    for (let i = 0; i <= arcSteps; i++) {
      const x = xMin + (xMax - xMin) * (i / arcSteps);
      outer.push([x, zTopAt(x)]);
      const [nx, nz] = waveNormalTop(x);
      outerNormals.push([nx, 0, nz]);
    }
    for (let i = 1; i <= endSteps; i++) {
      const t = i / endSteps;
      outer.push([xMax, zTopAt(xMax) * (1 - t) + zBotAt(xMax) * t]);
      outerNormals.push([1, 0, 0]);
    }
    for (let i = 1; i <= arcSteps; i++) {
      const x = xMax - (xMax - xMin) * (i / arcSteps);
      outer.push([x, zBotAt(x)]);
      const [nx, nz] = waveNormalBot(x);
      outerNormals.push([nx, 0, nz]);
    }
    for (let i = 1; i < endSteps; i++) {
      const t = i / endSteps;
      outer.push([xMin, zBotAt(xMin) * (1 - t) + zTopAt(xMin) * t]);
      outerNormals.push([-1, 0, 0]);
    }

    const count = outer.length;
    const topOuter = outer.map(([ox, oz]) => topLipPoint(ox, oz));
    const eyeRim = [];
    const eyeInner = [];
    const eyeNorms = [];

    for (let i = 0; i < count; i++) {
      const [ox, oz] = topOuter[i];
      const theta = Math.atan2(oz, ox - eyeCx);
      eyeRim.push(innerEyePoint(eyeCx, theta, 0.045));
      eyeInner.push(innerEyePoint(eyeCx, theta, 0.0));

      const [ix, iz] = eyeInner[i];
      const [px, pz] = innerEyePoint(eyeCx, theta + 0.01, 0.0);
      const tx = px - ix;
      const tz = pz - iz;
      const tlen = Math.hypot(tx, tz) || 1;
      let nx = tz / tlen;
      let nz = -tx / tlen;
      if (nx * (eyeCx - ix) + nz * (0 - iz) < 0) {
        nx = -nx;
        nz = -nz;
      }
      eyeNorms.push([nx, 0, nz]);
    }

    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const o0 = outer[i], o1 = outer[j];
      const l0 = topOuter[i], l1 = topOuter[j];
      const r0 = eyeRim[i], r1 = eyeRim[j];
      const e0 = eyeInner[i], e1 = eyeInner[j];

      const on0 = outerNormals[i], on1 = outerNormals[j];
      const en0 = eyeNorms[i], en1 = eyeNorms[j];

      const isInternalSeam = Math.abs(o0[0]) < 1e-4 && Math.abs(o1[0]) < 1e-4;

      // 1. Flat top ∞ surface (kind = 0)
      const ax = l1[0] - l0[0], az = l1[1] - l0[1];
      const bx = r0[0] - l0[0], bz = r0[1] - l0[1];
      if (az * bx - ax * bz >= 0) {
        pushQuadSmooth(
          [l0[0], 0, l0[1]], UP,
          [l1[0], 0, l1[1]], UP,
          [r1[0], 0, r1[1]], UP,
          [r0[0], 0, r0[1]], UP,
          0
        );
      } else {
        pushQuadSmooth(
          [l0[0], 0, l0[1]], UP,
          [r0[0], 0, r0[1]], UP,
          [r1[0], 0, r1[1]], UP,
          [l1[0], 0, l1[1]], UP,
          0
        );
      }

      if (!isInternalSeam) {
        const isEndCap =
          (Math.abs(o0[0] - TILE_W * 0.5) < 1e-4 && Math.abs(o1[0] - TILE_W * 0.5) < 1e-4) ||
          (Math.abs(o0[0] + TILE_W * 0.5) < 1e-4 && Math.abs(o1[0] + TILE_W * 0.5) < 1e-4);

        const wn0 = isEndCap ? (o0[0] > 0 ? [1, 0, 0] : [-1, 0, 0]) : on0;
        const wn1 = isEndCap ? (o1[0] > 0 ? [1, 0, 0] : [-1, 0, 0]) : on1;

        const bn0 = normalize3([wn0[0] * 0.78, 0.62, wn0[2] * 0.78]);
        const bn1 = normalize3([wn1[0] * 0.78, 0.62, wn1[2] * 0.78]);

        // 2. Outer chamfer bevel lip (kind = 1)
        pushQuadSmooth(
          [l0[0], 0, l0[1]], bn0,
          [o0[0], BEVEL_DROP, o0[1]], bn0,
          [o1[0], BEVEL_DROP, o1[1]], bn1,
          [l1[0], 0, l1[1]], bn1,
          1
        );

        // 3. Outer vertical riser wall (kind = 2)
        pushQuadSmooth(
          [o0[0], BEVEL_DROP, o0[1]], wn0,
          [o0[0], TILE_BOTTOM_Y, o0[1]], wn0,
          [o1[0], TILE_BOTTOM_Y, o1[1]], wn1,
          [o1[0], BEVEL_DROP, o1[1]], wn1,
          2
        );
      }

      // 4. Inner eye chamfer bevel lip (kind = 3)
      const ibn0 = normalize3([en0[0] * 0.74, 0.67, en0[2] * 0.74]);
      const ibn1 = normalize3([en1[0] * 0.74, 0.67, en1[2] * 0.74]);
      pushQuadSmooth(
        [r0[0], 0, r0[1]], ibn0,
        [r1[0], 0, r1[1]], ibn1,
        [e1[0], EYE_BEVEL_DROP, e1[1]], ibn1,
        [e0[0], EYE_BEVEL_DROP, e0[1]], ibn0,
        3
      );

      // 5. Inner eye smooth cylindrical wall (kind = 4)
      pushQuadSmooth(
        [e0[0], EYE_BEVEL_DROP, e0[1]], en0,
        [e1[0], EYE_BEVEL_DROP, e1[1]], en1,
        [e1[0], EYE_BASE_DEPTH, e1[1]], en1,
        [e0[0], EYE_BASE_DEPTH, e0[1]], en0,
        4
      );

      // 6. Recessed eye floor (kind = 5)
      pushTri(
        [eyeCx, EYE_BASE_DEPTH, 0], UP,
        [e0[0], EYE_BASE_DEPTH, e0[1]], UP,
        [e1[0], EYE_BASE_DEPTH, e1[1]], UP,
        5
      );
    }
  };

  buildLobe(-EYE_CX, -TILE_W * 0.5, 0.0);
  buildLobe(EYE_CX, 0.0, TILE_W * 0.5);

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("aPartKind", new THREE.Float32BufferAttribute(kinds, 1));
  return geometry;
}

/**
 * Creates a drop-in Three.js interlocking infinity-sign (∞) puzzle background mesh.
 */
export function createInfinityPuzzleBackground(userOptions = {}) {
  const opts = { ...INFINITY_PUZZLE_DEFAULTS, ...userOptions };

  const geometry = buildInfinityTileGeometry({
    tileWidth: opts.tileWidth,
    tileHeight: opts.tileHeight,
    waveAmplitude: opts.waveAmplitude,
    arcSteps: opts.arcSteps,
    endSteps: opts.endSteps
  });

  const totalTiles = opts.cols * opts.rows;
  const gridOffsets = new Float32Array(totalTiles * 3);
  const gridNormSize = Math.max(opts.cols * opts.tileWidth, opts.rows * opts.tileHeight) * 0.44;

  let gIdx = 0;
  for (let r = 0; r < opts.rows; r++) {
    const zCenter = (r - (opts.rows - 1) * 0.5) * opts.tileHeight;
    const rowShift = (r & 1) ? opts.tileWidth * 0.25 : 0.0;
    for (let c = 0; c < opts.cols; c++) {
      const xCenter = (c - (opts.cols - 1) * 0.5) * opts.tileWidth + rowShift;
      gridOffsets[gIdx++] = xCenter;
      gridOffsets[gIdx++] = 0;
      gridOffsets[gIdx++] = zCenter;
    }
  }

  geometry.setAttribute("aGridPosition", new THREE.InstancedBufferAttribute(gridOffsets, 3));
  geometry.instanceCount = totalTiles;

  const lightDir = normalize3(opts.lightDirection);
  const nRange = 0.01 * opts.noiseRange;

  const uniforms = {
    uTime: { value: opts.initialTime },
    uGridSize: { value: gridNormSize },
    uNoiseScale: { value: 0.01 * opts.noiseScale * 2.0 },
    uNoiseClamp: { value: new THREE.Vector2(-nRange, nRange) },
    uNoisePositionFactor: { value: opts.waveHeight },
    uTileScale: { value: 1.0 - opts.gap },
    uEyeDepthScale: { value: opts.eyeDepthScale },
    uShadowColor: { value: toSRGBVec3(opts.shadowColor) },
    uLightColor: { value: toSRGBVec3(opts.lightColor) },
    uLightPosition: { value: new THREE.Vector3(lightDir[0], lightDir[1], lightDir[2]) },
    uLightIntensity: { value: opts.lightIntensity },
    uEyeFloorShade: { value: opts.eyeFloorShade }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    toneMapped: false
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "InfinityPuzzleBackground";
  mesh.frustumCulled = false; // Vertices are displaced in shader across all instances
  mesh.renderOrder = opts.renderOrder;

  let speed = opts.speed;
  let paused = false;

  return {
    mesh,
    geometry,
    material,
    uniforms,

    get speed() {
      return speed;
    },
    set speed(v) {
      speed = Number(v);
    },

    get paused() {
      return paused;
    },
    set paused(v) {
      paused = Boolean(v);
    },

    /** Advance wave animation using elapsed frame time in seconds (e.g. clock.getDelta()). */
    update(deltaSeconds = 1 / 60) {
      if (paused) return;
      const clampedFrames = Math.min(3.0, Math.max(0, deltaSeconds * 60));
      uniforms.uTime.value += 0.00016 * speed * clampedFrames;
    },

    setColors({ shadowColor, lightColor } = {}) {
      if (shadowColor !== undefined) toSRGBVec3(shadowColor, uniforms.uShadowColor.value);
      if (lightColor !== undefined) toSRGBVec3(lightColor, uniforms.uLightColor.value);
    },

    setParams({
      speed: nextSpeed,
      noiseScale,
      noiseRange,
      waveHeight,
      gap,
      eyeDepthScale,
      eyeFloorShade,
      lightDirection,
      lightIntensity
    } = {}) {
      if (nextSpeed !== undefined) speed = nextSpeed;
      if (noiseScale !== undefined) uniforms.uNoiseScale.value = 0.01 * noiseScale * 2.0;
      if (noiseRange !== undefined) {
        const r = 0.01 * noiseRange;
        uniforms.uNoiseClamp.value.set(-r, r);
      }
      if (waveHeight !== undefined) uniforms.uNoisePositionFactor.value = waveHeight;
      if (gap !== undefined) uniforms.uTileScale.value = 1.0 - gap;
      if (eyeDepthScale !== undefined) uniforms.uEyeDepthScale.value = eyeDepthScale;
      if (eyeFloorShade !== undefined) uniforms.uEyeFloorShade.value = eyeFloorShade;
      if (lightIntensity !== undefined) uniforms.uLightIntensity.value = lightIntensity;
      if (lightDirection !== undefined) {
        const ld = normalize3(lightDirection);
        uniforms.uLightPosition.value.set(ld[0], ld[1], ld[2]);
      }
    },

    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}

/**
 * Sets camera position & up vector for the three matching presets:
 * "iso" (exact site match), "tilt" (3/4 view), or "top" (straight top-down).
 */
export function setInfinityPuzzleCameraView(camera, viewMode = "iso") {
  if (viewMode === "top") {
    camera.up.set(0, 0, -1);
    camera.position.set(0, 60, 0);
  } else if (viewMode === "tilt") {
    camera.up.set(0, 1, 0);
    camera.position.set(0, 42, 34);
  } else {
    camera.up.set(0, 1, 0);
    camera.position.set(50, 50, 50);
  }
  camera.lookAt(0, -0.2, 0);
  camera.updateProjectionMatrix();
}

/** Updates an OrthographicCamera frustum to match viewport dimensions cleanly. */
export function resizeInfinityPuzzleCamera(
  camera,
  width,
  height,
  viewSize = INFINITY_PUZZLE_DEFAULTS.viewSize
) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  let orthoW, orthoH;
  if (w >= h) {
    orthoW = viewSize;
    orthoH = viewSize * (h / w);
  } else {
    orthoH = viewSize;
    orthoW = viewSize * (w / h);
  }
  camera.left = -orthoW * 0.5;
  camera.right = orthoW * 0.5;
  camera.top = orthoH * 0.5;
  camera.bottom = -orthoH * 0.5;
  camera.updateProjectionMatrix();
}

/** Creates a pre-configured OrthographicCamera matching kingandqueenlion.com/books. */
export function createInfinityPuzzleCamera(
  width,
  height,
  {
    viewSize = INFINITY_PUZZLE_DEFAULTS.viewSize,
    viewMode = INFINITY_PUZZLE_DEFAULTS.viewMode
  } = {}
) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 240);
  resizeInfinityPuzzleCamera(camera, width, height, viewSize);
  setInfinityPuzzleCameraView(camera, viewMode);
  return camera;
}
