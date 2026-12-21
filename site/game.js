import { scene, clock, T, V, finish, path, ambientShade } from "./park/kit.js";
import { atmosphere } from "./park/horizon.js";
import { deck } from "./park/garden.js";
import { trees } from "./park/trees.js";
import { architecture } from "./park/architecture.js";
import { details } from "./park/botanical.js";
import { fixtures } from "./park/fixtures.js";
import { composite } from "./park/paint.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { readAvatar } from "../src/avatar.js";
import "./game.css";
import { applyMazatStyle } from "../src/integration/loader.mjs";
import { demoCast } from "./demo-cast.js";

const cast = demoCast.map(({ id, style }) => [style, "./demo/" + id + ".vrm"]);
const clamp = T.MathUtils.clamp,
  damp = T.MathUtils.damp;
let park;
function createPark() {
  atmosphere();
  deck();
  trees();
  architecture();
  details();
  const cabin = fixtures();
  finish();
  ambientShade(0, 0.046, 0, 1.47, 0.82, 0.73);
  const shadow = scene.children.at(-1);
  const light = new T.MeshBasicMaterial({ color: 0xffed88 });
  const markers = [14, 7, 0, -8, -17, -27, -39].map((z, i) => {
    const g = new T.Group();
    const diamond = new T.Mesh(new T.OctahedronGeometry(0.18), light);
    diamond.scale.y = 1.48;
    g.add(diamond);
    g.add(
      new T.Mesh(
        new T.TorusGeometry(0.34, 0.024, 6, 28),
        new T.MeshBasicMaterial({ color: 0xffb036 }),
      ),
    );
    g.position.set(path(z) + [0, 1.4, -1, 0, 1, -1, 0][i], 1, z);
    scene.add(g);
    return g;
  });
  return { cabin, shadow, markers };
}
function pose(vrm, t, stride, speed, air) {
  const bone = (n, x, y, z) =>
    vrm.humanoid.getNormalizedBoneNode(n)?.rotation.set(x, y, z);
  const wave = Math.sin(stride),
    idle = Math.sin(t * 2.55);
  for (const [side, s] of [
    ["left", 1],
    ["right", -1],
  ]) {
    const kick = wave * s;
    bone(
      side + "UpperLeg",
      speed * (kick * 0.68 - 0.22) - air * (0.56 + s * 0.31),
      0,
      s * 0.024,
    );
    bone(
      side + "LowerLeg",
      speed * (0.24 + 0.95 * Math.max(0, Math.sin(stride - 1.16) * s)) +
        0.5 * air,
      0,
      0,
    );
    bone(side + "Foot", -0.16 * speed - 0.18 * air, 0, 0);
    bone(
      side + "UpperArm",
      0.04 + speed * (0.42 - kick * 0.79),
      0,
      -s * (1.28 + idle * 0.029 - 0.61 * air),
    );
    bone(
      side + "LowerArm",
      0,
      -s * (0.16 + speed * 1.04 + 0.21 * air),
      -s * 0.04,
    );
  }
  bone(
    "spine",
    speed * 0.16 - 0.012 * idle,
    wave * 0.12 * speed,
    -0.018 * idle,
  );
  bone(
    "head",
    -0.074 * speed + 0.025 * idle,
    0.09 * Math.sin(t * 1.15) * (1 - speed),
    0.023 * idle,
  );
  const expr = vrm.expressionManager;
  if (expr?.getExpression("blink"))
    expr.setValue("blink", Math.max(0, 1 - Math.abs((t % 3.5) - 0.31) / 0.09));
}
// The park uses long instance batches. On CPU renderers, drawing even the
// off-camera foliage can block UI events. Keep nearby instances in the front
// of each buffer, revising only when the camera leaves a 4 m neighborhood.
// Preserve each original buffer for the next update and when leaving the park.
function localPark(scene) {
  const batches = [], origin = new T.Vector3(Infinity, 0, 0);
  const originalFog = scene.fog.density;
  scene.fog.density = .055;
  for (const mesh of scene.children) {
    if (!mesh.isInstancedMesh) continue;
    batches.push({mesh, count:mesh.count, matrices:mesh.instanceMatrix.array.slice(),
      colors:mesh.instanceColor?.array.slice(), cull:mesh.frustumCulled});
    mesh.frustumCulled = false;
  }
  return function update(position) {
    if (position && origin.distanceToSquared(position) < 16) return;
    if (position) origin.copy(position);
    else scene.fog.density = originalFog;
    for (const {mesh, count, matrices, colors, cull} of batches) {
      const output = mesh.instanceMatrix.array;
      let n = 0;
      if (!position) {
        output.set(matrices);
        if (colors) mesh.instanceColor.array.set(colors);
        mesh.frustumCulled = cull;
        n = count;
      } else {
        for (let i = 0; i < count; i++) {
          const k = 16*i, dx = matrices[k+12]-position.x, dz = matrices[k+14]-position.z;
          const d2 = dx*dx + dz*dz;
          const width = matrices[k]**2 + matrices[k+1]**2 + matrices[k+2]**2;
          const height = matrices[k+4]**2 + matrices[k+5]**2 + matrices[k+6]**2;
          const depth = matrices[k+8]**2 + matrices[k+9]**2 + matrices[k+10]**2;
          const extent = Math.max(width, height, depth);
          if (d2 > 1024 + extent || extent < d2 * .00018) continue;
          for (let a = 0; a < 16; a++) output[n*16+a] = matrices[k+a];
          if (colors) for (let a = 0; a < 3; a++) mesh.instanceColor.array[3*n+a] = colors[3*i+a];
          n++;
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (colors) mesh.instanceColor.needsUpdate = true;
    }
  };
}
export function start(stage) {
  const renderer = new T.WebGLRenderer({
    powerPreference: "high-performance",
    antialias: false,
  });
  const canvas = renderer.domElement;
  const camera = new T.PerspectiveCamera(45, 1, 0.07, 800);
  // CPU rasterizers can spend seconds per frame on the park's 4x MSAA,
  // shadow and depth passes. Keep the same scene and actors on a single pass.
  const gl = renderer.getContext();
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const adapter = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(adapter);
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const { cabin, shadow, markers } = (park ??= createPark());
  const local = software ? localPark(scene) : null;
  const render = software ? () => renderer.render(scene, camera) : composite(renderer, camera, scene);
  const player = new T.Group();
  scene.add(player);
  stage.innerHTML = `<div class="hud"><span class="gem">◆</span><strong>0 / 7</strong><button class="retry" aria-label="Restart run" title="Restart (R)">↻</button></div>
 <div class="lineup" role="group" aria-label="Character">${cast.map(([name], i) => `<button data-slot="${i}">${name}</button>`).join("")}<button class="file" title="Open local VRM 1.0" aria-label="Open local VRM 1.0">＋ VRM</button><input hidden type="file" accept=".vrm"></div>
 <div class="hint">WASD / arrows · Space to jump · Drag to look</div><div class="stick"><i></i></div><button class="jump" aria-label="Jump">↑</button>
 <div class="notice" role="status"></div>`;
  stage.prepend(canvas);
  const $ = (q) => stage.querySelector(q);
  const controller = new AbortController(),
    listen = (el, name, fn) =>
      el.addEventListener(name, fn, { signal: controller.signal });
  const loading = new T.LoadingManager();
  loading.setURLModifier((url) => {
    if (!url.startsWith("blob:") && !url.startsWith("data:"))
      throw Error("Use a self-contained VRM.");
    return url;
  });
  const loader = new GLTFLoader(loading).register(
    (parser) => new VRMLoaderPlugin(parser),
  );
  const keys = new Set();
  let vrm,
    stale = 0,
    now = performance.now(),
    elapsed = 0,
    stride = 0,
    turn = 0,
    pitch = 0.18,
    dx = 0,
    dz = 0,
    vY = 0,
    height = 0,
    speed = 0,
    noticeTimer,
    lag = 0;
  const center = V(),
    stick = new T.Vector2();
  function say(msg, ms = 0) {
    clearTimeout(noticeTimer);
    $(".notice").textContent = msg;
    if (ms) noticeTimer = setTimeout(() => say(""), ms);
  }
  function reset() {
    center.set(path(20), 0, 20);
    player.position.copy(center);
    player.rotation.y = 0;
    markers.forEach((g) => (g.visible = true));
    $(".hud strong").textContent = "0 / 7";
    dx = dz = height = vY = turn = speed = 0;
    pitch = 0.18;
    lag = 0;
    keys.clear();
    stick.set(0, 0);
    say("Collect the seven sunstones", 2500);
  }
  reset();
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    const maxWidth = software ? 640 : 1600, maxHeight = software ? 400 : 1100;
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio, maxWidth / w, maxHeight / h));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 56 : 45;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  function release(model) {
    player.remove(model.scene);
    VRMUtils.deepDispose(model.scene);
  }
  let loadingActor = false;
  async function select(i, file) {
    loadingActor = true;
    const ticket = ++stale;
    say("Loading " + (file ? file.name : cast[i][0]) + "…");
    try {
      if (file?.size > 64 * 1024 * 1024)
        throw Error("Choose a VRM under 64 MB.");
      const buf = file
        ? await file.arrayBuffer()
        : await (
            await fetch(cast[i][1], { signal: controller.signal })
          ).arrayBuffer();
      if (ticket !== stale) return;
      const { doc } = readAvatar(new Uint8Array(buf));
      if (doc.images?.some((img) => img.uri))
        throw Error("Use a VRM with embedded image buffers.");
      const model = (await loader.parseAsync(buf, "")).userData.vrm;
      if (!model?.humanoid) throw Error("A VRM 1.0 humanoid is required.");
      if (ticket !== stale) {
        release(model);
        return;
      }
      applyMazatStyle(model, doc);
      pose(model, 0, 0, 0, 0);
      model.update(0);
      const bounds = new T.Box3().setFromObject(model.scene, true),
        factor = (doc.asset.extras?.mazatBuild === "Chibi" ? 1.40 : 1.70) / (bounds.max.y - bounds.min.y);
      if (!Number.isFinite(factor) || factor <= 0) {
        release(model);
        throw Error("Invalid model height.");
      }
      model.scene.scale.multiplyScalar(factor);
      model.scene.position.y -= bounds.min.y * factor;
      model.scene.updateMatrixWorld(true);
      if (vrm) release(vrm);
      vrm = model;
      player.add(vrm.scene);
      player.updateMatrixWorld(true);
      vrm.springBoneManager?.reset();
      stage
        .querySelectorAll(".lineup button")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            b.classList.contains("file")
              ? !!file
              : Number(b.dataset.slot) === i,
          ),
        );
      say(file ? file.name : "Collect the seven sunstones", 2100);
    } catch (e) {
      if (ticket === stale) {
        console.warn(e);
        say(
          file
            ? "Use a self-contained humanoid VRM 1.0 under 64 MB."
            : "Couldn’t open this character. Try another.",
          4000,
        );
      }
    } finally {
      if (ticket === stale) loadingActor = false;
    }
  }
  stage.querySelectorAll("[data-slot]").forEach(
    (b) =>
      (b.onclick = () => {
        select(+b.dataset.slot);
        b.blur();
      }),
  );
  $(".file").onclick = () => $("input").click();
  $("input").onchange = (e) => {
    const f = e.target.files[0];
    if (f) select(null, f);
    e.target.value = "";
  };
  $(".retry").onclick = () => {
    reset();
    $(".retry").blur();
  };
  function jump() {
    if (height === 0 && vrm) vY = 6.1;
  }
  $(".jump").onpointerdown = jump;
  listen(window, "keydown", (e) => {
    if (
      e.code === "Space" &&
      e.target.matches(".lineup button:focus-visible,.retry:focus-visible")
    )
      return;
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      !/^((Key[WASDR])|Arrow(Up|Left|Right|Down)|Space)$/.test(e.code)
    )
      return;
    e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) {
      if (e.code === "Space") jump();
      if (e.code === "KeyR") reset();
    }
  });
  listen(window, "keyup", (e) => keys.delete(e.code));
  listen(window, "blur", () => {
    keys.clear();
    stick.set(0, 0);
  });
  let drag;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, turn, pitch, e.pointerId];
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId === drag?.[4]) {
      turn = drag[2] - (e.clientX - drag[0]) * 0.008;
      pitch = clamp(drag[3] + (e.clientY - drag[1]) * 0.005, -0.07, 0.72);
    }
  };
  canvas.onlostpointercapture = () => (drag = null);
  const pad = $(".stick");
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    movePad(e);
  };
  function movePad(e) {
    const r = pad.getBoundingClientRect();
    stick
      .set(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2)
      .divideScalar(r.width * 0.33)
      .clampLength(0, 1);
    $(".stick i").style.transform =
      `translate(${stick.x * 30}px,${stick.y * 30}px)`;
  }
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) movePad(e);
  };
  pad.onlostpointercapture = () => {
    stick.set(0, 0);
    $(".stick i").style.transform = "";
  };
  const down = (a, b) => Number(keys.has(a) || keys.has(b));
  function frame() {
    if (software && loadingActor) { now = performance.now(); return; }
    const next = performance.now(),
      dt = Math.min(0.055, (next - now) / 1000);
    now = next;
    elapsed += dt;
    clock.value = elapsed;
    cabin(elapsed);
    const sx = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft") + stick.x;
    const sz = down("KeyS", "ArrowDown") - down("KeyW", "ArrowUp") + stick.y;
    const norm = Math.max(1, Math.hypot(sx, sz)),
      c = Math.cos(turn),
      s = Math.sin(turn);
    if (vrm) {
      dx = damp(dx, (sx * c + sz * s) / norm, 12, dt);
      dz = damp(dz, (sz * c - sx * s) / norm, 12, dt);
      if (Math.abs(dx) + Math.abs(dz) < 0.008) dx = dz = 0;
      const x = center.x,
        z = center.z;
      center.z = clamp(z + dz * 6.7 * dt, -69, 68);
      const mid = path(center.z);
      // Follow the winding paving by default. Left and right adjust the player's lane.
      center.x = clamp(
        x + (mid - path(z)) * Math.max(0, Math.cos(turn) ** 2) + dx * 6.7 * dt,
        mid - 2.5,
        mid + 2.5,
      );
      const mx = center.x - x,
        mz = center.z - z;
      speed = damp(
        speed,
        Math.min(1, Math.hypot(mx, mz) / (6.7 * dt || 1)),
        16,
        dt,
      );
      if (Math.hypot(mx, mz) > 0.001) {
        const diff = Math.atan2(mx, mz) - player.rotation.y;
        player.rotation.y +=
          Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-17 * dt));
      }
      vY -= 17 * dt;
      height = Math.max(0, height + vY * dt);
      if (!height) vY = 0;
      stride += dt * speed * 12.1;
      player.position.copy(center);
      player.position.y =
        0.025 + height + 0.042 * speed * Math.abs(Math.cos(stride));
      shadow.position.set(center.x, 0.046, center.z);
      shadow.material.opacity = 0.72 - 0.32 * height;
      pose(vrm, elapsed, stride, speed, Math.min(1, height * 5));
      vrm.update(dt);
      for (const [i, g] of markers.entries()) {
        g.rotation.y = elapsed * 1.44 + i;
        g.position.y = 0.91 + 0.15 * Math.sin(elapsed * 2.8 + i);
        if (
          g.visible &&
          Math.hypot(center.x - g.position.x, center.z - g.position.z) < 0.95
        ) {
          g.visible = false;
          const total = markers.filter((m) => !m.visible).length;
          $(".hud strong").textContent = total + " / 7";
          if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
            $(".gem").animate(
              [
                { transform: "scale(1)" },
                { transform: "scale(1.8) rotate(90deg)" },
                { transform: "scale(1) rotate(180deg)" },
              ],
              { duration: 360 },
            );
          }
          if (total === 7) say("All seven collected!  ↻  Run again", 5000);
        }
      }
    }
    lag = damp(lag, height * 0.46, 6, dt);
    const distance = (camera.aspect < 1 ? 4.6 : 4.22) + speed * 0.64;
    camera.position.set(
      center.x + distance * s * Math.cos(pitch),
      1.04 + lag + distance * Math.sin(pitch),
      center.z + distance * c * Math.cos(pitch),
    );
    camera.lookAt(center.x, 0.97 + lag, center.z);
    local?.(camera.position);
    render();
  }
  select(0);
  renderer.setAnimationLoop(frame);
  return () => {
    stale++;
    controller.abort();
    clearTimeout(noticeTimer);
    observer.disconnect();
    renderer.setAnimationLoop(null);
    if (vrm) release(vrm);
    local?.(null);
    scene.remove(player);
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
