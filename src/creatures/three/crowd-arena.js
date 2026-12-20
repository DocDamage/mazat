import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { compose } from "../../compose.js";
import { fromTemplate } from "../../templates.js";
import { findModel } from "../../catalog.js";
import { wardrobeCatalog } from "../../wardrobe.js";
import { playback } from "../../playback.js";
import { softTissue } from "../../tissue-preview.js";
import { readTissueMeta } from "../../soft-tissue.js";
import { applyMazatStyle, studioLights } from "../../integration/loader.mjs";
import { fitDistance } from "../../render/camera-poses.js";
import { blank, STATES } from "../../kinds/structure/schema.js";
import { fetchStructureLibrary, MixedStructureScene } from "../../kinds/structure/mixed-scene.js";
import { createAcceleratedCrowd } from "../gpu/create-crowd.js";
import { arena } from "../world.js";
import { CreaturePreview } from "./runtime.js";
import { fetchCatalogAsset, fetchCreatureCatalog } from "./catalog.js";
import { pairPhysics } from "./crowd-pair.js";

const presets = {
  cpu: { backend: "local", gpuMode: "off" },
  workers: { backend: "workers", gpuMode: "off" },
  gpu: { backend: "workers", gpuMode: "force", gpuOptions: { verifyPairs: true } },
  hybrid: { backend: "auto", gpuMode: "auto" },
};
const query = new URLSearchParams(location.search);
for (const select of document.querySelectorAll("form select")) {
  if ([...select.options].some(option => option.value === query.get(select.name)))
    select.value = query.get(select.name);
}
const form = new FormData(document.querySelector("form"));
const config = form.get("profile"), scenario = form.get("scenario");
const avatarMatrix = ["Sculpt", "PS2", "Chibi"].flatMap(build =>
  ["mika", "elio"].map(id => ({ id, build })));
const specs = Array.from({ length: Number(form.get("pairs")) },
  (_, i) => avatarMatrix[i % avatarMatrix.length]);
const workers = config === "cpu" ? 0 : Number(form.get("workers"));
const canvas = document.querySelector("#arena"), status = document.querySelector("#status");
const selection = document.querySelector("#actor");
const pairs = [], commands = [];
const scene = new T.Scene();
scene.background = new T.Color(0xaea7b1);
const base = arena({ bounds: 100, water: scenario === "water" ? 1 : null });
const assetLoader = new GLTFLoader().register(parser => new VRMLoaderPlugin(parser));
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
const pixelRatio = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
const camera = new T.PerspectiveCamera(42, 1, .1, 140);
const controls = new OrbitControls(camera, canvas);
controls.target.set(2.5, 1, 0);
camera.position.set(5, 11, 21);
controls.update();
scene.add(...studioLights());
const floor = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshStandardMaterial({
  color: scenario === "water" ? 0x537a87 : 0x797589,
}));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
let frameId = null, pending = null, stopped = false, previous = null, elapsedFrames = 0;
let host, structures, maximumDebt = 0, lostVisibility = false, visibilityInterrupted = false;
const origins = new Map();
const quality = new Map();
const gl = renderer.getContext();
const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
const renderQueries = [], renderTimes = [];

function readRenderTimers() {
  if (!timer) return;
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
    for (const query of renderQueries.splice(0)) gl.deleteQuery(query);
    renderTimes.length = 0;
  }
  while (renderQueries.length && gl.getQueryParameter(renderQueries[0], gl.QUERY_RESULT_AVAILABLE)) {
    const query = renderQueries.shift();
    renderTimes.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
    gl.deleteQuery(query);
  }
}

function drawScene(measure) {
  readRenderTimers();
  const query = timer && measure && renderQueries.length < 12 ? gl.createQuery() : null;
  if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
  try { renderer.render(scene, camera); }
  finally {
    if (query) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      renderQueries.push(query);
    }
  }
}

async function libraryFile(path) {
  const response = await fetch("./library/" + path);
  if (!response.ok) throw Error("Missing library file " + path);
  return response;
}

function prepareTick(dt) {
  const finish = pairs.map(({ runtime, motion, vrm }) => {
    if (!runtime.physics.blocking("rider")) {
      motion.frame(dt, undefined, { updateVrm: false });
      vrm.scene.updateMatrixWorld(true);
    }
    const complete = runtime.prepareStep(dt);
    if (!runtime.controlRider || runtime.physics.blocking("creature"))
      runtime.physics.observe("rider", dt, runtime.world);
    return complete;
  });
  return () => { for (const complete of finish) complete?.(); };
}

async function openScene() {
  host = await createAcceleratedCrowd({
    ...presets[config], workers, world: base, beforeTick: prepareTick,
    links: () => pairs.filter(({ runtime }) => runtime.rider && runtime.rider.mode !== "free")
      .map(({ id }) => [id("rider"), id("creature")]),
    eventHandlers: Object.fromEntries(["onEvent", "onFall", "onRecovered"].map(name => [
      name, event => {
        const owner = origins.get(event.actor);
        owner?.handlers[name]({ ...event, actor: owner.role });
      },
    ])),
  });
  structures = new MixedStructureScene(scene, {
    canPlace: manifest => pairs.every(({ runtime }) => runtime.canPlaceStructure(manifest)),
    changed: () => {
      const world = structures.world(base);
      host.crowd.setWorld(world);
      for (const { runtime } of pairs) runtime.useWorld(world);
    },
  });
  const [library, pieces, creatures] = await Promise.all([
    libraryFile("index.json").then(r => r.json()),
    libraryFile("pieces/index.json").then(r => r.json()),
    fetchCreatureCatalog(),
  ]);
  library.pieces = wardrobeCatalog(pieces);
  for (const [i, { id: template, build }] of specs.entries()) {
    if (stopped) return;
    const x = (i % 3 - 1) * 6, z = Math.floor(i / 3) * 7 - 3;
    const disambiguator = i >= avatarMatrix.length ? "-" + (i + 1) : "";
    const id = role => template + "-" + build + disambiguator + "-" + role;
    const recipe = { ...fromTemplate(template), build, weapon: "sword", offhand: "shield" };
    const bytes = await compose(recipe,
      library, path => libraryFile(path).then(r => r.arrayBuffer()).then(b => new Uint8Array(b)));
    const gltf = await assetLoader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
    const vrm = gltf.userData.vrm;
    if (!vrm) throw Error("Missing avatar " + id("rider"));
    applyMazatStyle(vrm, gltf.parser.json);
    vrm.scene.position.set(x, scenario === "all-active" ? 1.25 : 0, z);
    scene.add(vrm.scene);
    vrm.update(0);
    const motion = playback();
    motion.setModel(vrm, build === "Chibi");
    await motion.reset(findModel(recipe.base)?.body);
    const tissue = softTissue(gltf, readTissueMeta(gltf.parser.json));
    const runtime = new CreaturePreview(scene, {
      world: base, strictTiming: true, actorId: id, spawn: [x + 2, 0, z],
      physicsFactory(handlers, pair) {
        for (const role of ["rider", "creature"]) origins.set(id(role), { role, handlers });
        return pairPhysics(host.crowd, id, pair);
      },
    });
    pairs.push({ runtime, id, vrm, motion, tissue });
    const { bytes: creatureBytes, manifest } = await fetchCatalogAsset(creatures[i % creatures.length]);
    await runtime.load(creatureBytes, manifest);
    runtime.setModel(vrm);
    if (!host.crowd.actors.has(id("rider")) || !host.crowd.actors.has(id("creature")))
      throw Error("Physics binding failed for " + id("rider"));
    selection.add(new Option(template + " · " + build + disambiguator, String(i)));
  }
  if (scenario === "structure") {
    const { index, load } = await fetchStructureLibrary();
    await structures.loadProject(blank(index), index, load, { offset: [0, 0, 4] });
  }
  const bounds = new T.Box3();
  for (const { runtime, vrm } of pairs) {
    bounds.expandByObject(vrm.scene);
    bounds.expandByObject(runtime.asset.root);
  }
  if (structures.root) bounds.expandByObject(structures.root);
  camera.aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
  const distance = fitDistance(bounds.getSize(new T.Vector3()).toArray(), camera.fov, camera.aspect);
  bounds.getCenter(controls.target);
  camera.position.copy(controls.target).add(new T.Vector3(.18, .27, 1).multiplyScalar(distance));
  camera.far = Math.max(140, distance * 5);
  camera.updateProjectionMatrix();
  controls.update();
  document.querySelector('[data-command="structure"]').disabled = !structures.manifest;
  status.value = host.gpuAvailable || presets[config].gpuMode === "off"
    ? "Arena ready" : "CPU fallback · " + host.gpuUnavailableReason;
}

const actions = {
  mount: runtime => runtime.mount(),
  dismount: runtime => runtime.dismount(),
  fall: runtime => runtime.triggerFall(),
  recover: runtime => runtime.recoverFall(),
  move: runtime => runtime.setInput({ throttle: runtime.input.throttle ? 0 : .55 }),
  structure: () => {
    const piece = structures.status()?.pieces[0];
    if (piece) return structures.setState(piece.id, STATES[(STATES.indexOf(piece.state) + 1) % STATES.length]);
  },
};
for (const button of document.querySelectorAll("[data-command]")) button.onclick = () => {
  const runtime = pairs[Number(selection.value)]?.runtime;
  if (runtime) commands.push(() => actions[button.dataset.command](runtime));
};

async function draw(timestamp) {
  const { crowd, profiler } = host;
  const dt = previous === null ? 0 : (timestamp - previous) / 1000;
  previous = timestamp;
  const operations = commands.splice(0);
  if (!window.MAZAT_ARENA_RESULT && elapsedFrames % 60 === 0)
    status.value = "Profiling · " + profiler.samples.length + " / " + profiler.frames;
  if (++elapsedFrames === profiler.warmup + 1 && ["mixed", "all-active", "water", "structure"].includes(scenario)) {
    for (const [i, { runtime }] of pairs.entries()) if (!i || scenario === "all-active") {
      operations.push(() => runtime.triggerFall("rider"));
      operations.push(() => runtime.triggerFall("creature"));
    }
  }
  profiler.begin(timestamp);
  for (const operation of operations) operation();
  const timing = await profiler.stage("physics", () => crowd.advanceAsync(dt));
  for (const { vrm, runtime, motion, tissue } of pairs) {
    if (runtime.physics.blocking("rider")) runtime.physics.applyVisual("rider");
    vrm.update(Math.min(dt, .05));
    tissue?.update(dt, motion.snaps());
  }
  const gear = await profiler.stage("gear", () => crowd.deformAllAsync(dt,
    Object.fromEntries(pairs.map(({ id, runtime }) => [id("rider"), runtime.equipmentOptions()]))));
  await profiler.stage("render", () => {
    const width = canvas.clientWidth, height = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.floor(width * pixelRatio) || canvas.height !== Math.floor(height * pixelRatio)) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    controls.update();
    drawScene(profiler.seen >= profiler.warmup && !window.MAZAT_ARENA_RESULT);
  });
  const report = crowd.director.report();
  let issues = Object.keys(report.issues).length;
  for (const [id, actor] of Object.entries(report.actors)) {
    const row = quality.get(id) ?? { joint: 0, visual: 0, strain: 1, depth: 0, issues: new Set() };
    const deformation = gear[id];
    row.joint = Math.max(row.joint, actor.maxJoint);
    row.visual = Math.max(row.visual, actor.maxVisual);
    row.strain = Math.max(row.strain, actor.strain.after ?? 1);
    row.depth = Math.max(row.depth, deformation?.maxDepth ?? 0);
    const errors = [report.issues[id], actor.strain.issue, ...(deformation?.issues ?? [])]
      .filter(error => error && error !== "frame collision CPU target exceeded");
    for (const error of errors) row.issues.add(error);
    quality.set(id, row);
    if (actor.maxJoint > .08 || actor.maxVisual > .12 || actor.strain.after > 1.25
        || deformation?.maxDepth > .006 || errors.length) issues++;
  }
  maximumDebt = Math.max(maximumDebt, timing.backlogSeconds);
  if (lostVisibility) {
    profiler.reset();
    quality.clear();
    for (const query of renderQueries.splice(0)) gl.deleteQuery(query);
    renderTimes.length = 0;
    maximumDebt = 0;
    lostVisibility = false;
  } else if (!window.MAZAT_ARENA_RESULT && profiler.end({ ...timing, issues })) {
    const sorted = [...renderTimes].sort((a, b) => a - b);
    const percentile = p => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
    const result = profiler.report();
    window.MAZAT_ARENA_RESULT = {
      config, scenario, specs, workers, maximumDebt, ...result, backend: crowd.status(),
      visibilityInterrupted, pass: result.pass && !visibilityInterrupted,
      canvas: [canvas.width, canvas.height],
      gpuUnavailableReason: host.gpuUnavailableReason,
      renderGpuMs: { frames: sorted.length, p50: percentile(.5), p95: percentile(.95), p99: percentile(.99) },
      actors: Object.fromEntries([...quality].map(([id, row]) => [id, { ...row, issues: [...row.issues] }])),
    };
    status.value = result.interval.p95 === null ? "Profiling complete"
      : "Profiling complete · frame p95 " + result.interval.p95.toFixed(2) + " ms";
  } else if (window.MAZAT_ARENA_RESULT) profiler.end(timing);
}

function schedule() {
  if (stopped || document.hidden || pending || frameId !== null) return;
  frameId = requestAnimationFrame(timestamp => {
    frameId = null;
    pending = draw(timestamp).catch(fail).finally(() => { pending = null; schedule(); });
  });
}

function fail(error) {
  stopped = true;
  status.value = error.message;
  window.MAZAT_ARENA_RESULT = { config, scenario, error: error.message };
  console.error(error);
}

document.addEventListener("visibilitychange", () => {
  previous = null;
  if (document.hidden) {
    lostVisibility = true;
    visibilityInterrupted ||= elapsedFrames > 0;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  } else schedule();
});
addEventListener("pagehide", async event => {
  if (event.persisted) return;
  stopped = true;
  if (frameId !== null) cancelAnimationFrame(frameId);
  await pending;
  await opening;
  for (const { runtime, motion, vrm } of pairs) {
    runtime.destroy();
    motion.setModel(null);
    VRMUtils.deepDispose(vrm.scene);
  }
  structures?.clear();
  host?.dispose();
  controls.dispose();
  for (const query of renderQueries) gl.deleteQuery(query);
  floor.geometry.dispose();
  floor.material.dispose();
  renderer.dispose();
}, { once: true });
const opening = openScene().then(schedule, fail);
