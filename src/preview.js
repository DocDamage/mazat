import { liveSculpt } from "./live-sculpt.js";
import { softTissue } from "./tissue-preview.js";
import { readTissueMeta } from "./soft-tissue.js";
import { applyMazatStyle, studioLights } from "./integration/loader.mjs";
import { monochrome, surface } from "./shading.js";
import { fitDistance, orbitPositions } from "./render/camera-poses.js";
import { labCloth } from "./cloth.js";
import { energy } from "./energy.js";
import { playback } from "./playback.js";
import { CreaturePreview } from "./creatures/three/runtime.js";
import { companionPanel, resetCompanions } from "./creatures/three/panel.js";
import { still } from "./motion.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

export function preview(canvas, clipFailed) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(27, 1, 0.015, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.29;
  controls.maxDistance = 7;
  controls.enableDamping = true;
  controls.autoRotateSpeed = 1.8;
  const loader = new GLTFLoader().register(
    (parser) => new VRMLoaderPlugin(parser),
  );
  const ground = new T.Mesh(
    new T.PlaneGeometry(14, 14),
    new T.ShadowMaterial({
      transparent: true,
      depthWrite: false,
      opacity: 0.36,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.visible = false;
  scene.add(ground);
  // Scenery changes only the backdrop and ground shadow. Keep all avatar
  // lighting and material uniforms under the user's Shading controls.
  const shadows = { day: 0x243451, golden: 0x49253f, night: 0x071244 };
  let settings, environment, model, reshape, tissue, lights, look, light;
  const cloth = labCloth(renderer),
    aura = energy(renderer, scene, camera);
  // Manga, Noir and Clay color their own clothes, and PS2 has its own shader.
  let dressed = false;
  const labLook = () =>
    !!settings &&
    settings.lighting !== "Classic" &&
    !monochrome(settings.preset) &&
    !model?.userData?.setPS2Light;
  function setCloth() {
    const charged = settings?.lighting === "Energy";
    if (charged) aura.set(settings);
    const wanted = !!model && labLook() && (charged ? "Energy" : "Lab");
    if (wanted === dressed) {
      if (wanted === "Energy") cloth.reflect(aura.room(settings));
      return;
    }
    cloth.restore();
    if (wanted) cloth.apply(model, charged ? aura.room(settings) : undefined);
    dressed = wanted;
  }
  let energized = false;
  function setEnergy() {
    const wanted = !!model && settings?.lighting === "Energy";
    if (wanted === energized) return;
    if (wanted) {
      aura.apply(model);
      aura.set(settings);
    } else aura.restore();
    energized = wanted;
    // Its own backdrop fills the stage.
    canvas.parentElement?.toggleAttribute("data-energy", wanted);
  }
  function setLook() {
    const grey = settings?.preset === "Noir";
    const next = (settings?.lighting ?? "Classic") + (grey ? " grey" : "");
    setEnergy();
    setCloth();
    const fresh = studioLights(settings ?? undefined);
    // Colored lights would tint a black and white picture.
    if (grey)
      for (const lamp of fresh)
        for (const c of [lamp.color, lamp.groundColor])
          c?.setScalar(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
    if (next === look) {
      // Moving a slider keeps the lights and their shadow map.
      light.position.copy(fresh[1].position);
      light.intensity = fresh[1].intensity;
      return;
    }
    for (const old of lights ?? []) {
      scene.remove(old);
      old.dispose();
    }
    look = next;
    lights = fresh;
    light = fresh[1];
    light.shadow.mapSize.set(2048, 2048);
    Object.assign(light.shadow.camera, {
      left: -2,
      right: 2,
      bottom: -2,
      top: 2,
      near: 0.1,
      far: 16,
    });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.00025;
    // Garment normals point inward.
    light.shadow.normalBias = -0.006;
    light.shadow.radius = 3;
    scene.add(...lights);
  }
  function relight() {
    model?.userData?.setPS2Light?.(settings);
    setLook();
    const intensity = settings?.intensity ?? 100;
    const bright = light.position.y > 0.05 && intensity > 0;
    ground.visible = bright && Object.hasOwn(shadows, environment);
    light.castShadow = renderer.shadowMap.enabled =
      ground.visible || (bright && dressed);
    if (ground.visible) {
      ground.material.color.setHex(shadows[environment]);
      ground.material.opacity = Math.min(0.45, 0.004 * intensity);
    }
  }
  relight();
  const motion = playback(clipFailed);
  const creatures = new CreaturePreview(scene);
  function frameCreature() {
    const structure = creatures.structures.root;
    if (!creatures.asset && !structure) return false;
    const box = new T.Box3();
    if (creatures.asset) box.expandByObject(creatures.asset.root);
    if (structure) box.expandByObject(structure);
    if (model) box.expandByObject(model.scene);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const distance = fitDistance(size.toArray(), camera.fov, camera.aspect);
    move = null;
    controls.maxDistance = Math.max(7, distance * 3);
    camera.far = Math.max(60, distance * 5);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    camera.position.copy(center).add(new T.Vector3(0, distance * 0.18, distance));
    controls.update();
    return true;
  }
  let height = 1.65,
    chibi = false,
    frame = "full",
    revision = 0;
  const clock = new T.Clock();
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  let move;
  controls.addEventListener("start", () => (move = null));
  // Center tall ears with the face in both the live crop and saved portraits.
  const earRoom = () => (chibi ? Math.max(0, height - 1.265) : 0);
  function cameraView(type = frame, instant = false) {
    frame = type;
    resize();
    const y =
      type === "face"
        ? chibi
          ? 1.035 + earRoom() * 0.5
          : height - 0.183
        : type === "torso"
          ? height * 0.68
          : height * 0.485;
    const distance =
      type === "face"
        ? chibi
          ? (1.2 + earRoom() * 2.4) / Math.min(1, camera.aspect / 0.8)
          : 1.13
        : type === "torso"
          ? height * 1.39
          : height *
            Math.max(2.52, (motion.tpose() ? 2.02 : 1.01) / camera.aspect);
    const target = new T.Vector3(0, y, 0);
    const to = new T.Vector3(0, y + 0.025, distance);
    if (instant || still()) {
      move = null;
      controls.target.copy(target);
      camera.position.copy(to);
      controls.update();
    } else {
      const start = performance.now();
      const origin = controls.target.clone();
      const angle = new T.Spherical().setFromVector3(
        camera.position.clone().sub(origin),
      );
      const end = new T.Spherical().setFromVector3(to.sub(target));
      move = () => {
        const t = still() ? 1 : Math.min(1, (performance.now() - start) / 620);
        const u = t * t * t * (10 + t * (-15 + 6 * t));
        controls.target.lerpVectors(origin, target, u);
        camera.position
          .setFromSphericalCoords(
            T.MathUtils.lerp(angle.radius, end.radius, u),
            T.MathUtils.lerp(angle.phi, end.phi, u),
            angle.theta * (1 - u),
          )
          .add(controls.target);
        if (t >= 1) move = null;
      };
    }
    document
      .querySelectorAll("[data-camera]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.camera === type),
      );
  }
  function draw() {
    const dt = Math.min(clock.getDelta(), 0.25);
    if (move) move();
    controls.update();
    if (!motion.paused() && !still()) creatures.advance(dt);
    motion.frame(dt, still() ? undefined : () => creatures.pose());
    // After the pose and springs, so it follows this frame's final bones.
    tissue?.update(dt, motion.snaps());
    if (!motion.paused() && !still()) creatures.deform(Math.min(dt, 0.05));
    render(camera, still() ? 0 : dt);
  }
  function render(view, dt = 0) {
    if (energized) aura.render(view, dt, settings);
    else renderer.render(scene, view);
  }
  function dispose() {
    if (model) {
      reshape = tissue = undefined;
      cloth.restore();
      aura.restore();
      dressed = energized = false;
      creatures.setModel(null);
      motion.setModel(null);
      scene.remove(model.scene);
      VRMUtils.deepDispose(model.scene);
      model = null;
    }
  }
  return {
    background(name) {
      environment = name;
      relight();
    },
    shade(next) {
      settings = next;
      relight();
      // Preview continuous edits directly on the loaded MToon uniforms. The
      // worker also bakes the matching settings into the next export.
      for (const m of model?.materials ?? []) {
        if (!m.isMToonMaterial) continue;
        const values = surface(m.name, settings);
        if (!values) continue;
        m.shadeColorFactor.fromArray(values.shadeColorFactor);
        m.shadingShiftFactor = values.shadingShiftFactor;
        m.shadingToonyFactor = values.shadingToonyFactor;
        if (m.outlineWidthMode === "worldCoordinates")
          m.outlineWidthFactor = values.outlineWidthFactor;
      }
    },
    reshape(body, settings, meta) {
      if (creatures.physics.blocking("rider")) return false;
      const done = reshape?.(body, settings);
      if (done) { tissue?.rebind(meta); creatures.collision.clear(); creatures.refitPhysics(); }
      return done;
    },
    // Apply edited soft-tissue controls to the running simulation.
    tissue(meta, region) {
      tissue?.tune(meta);
      if (!still()) tissue?.test(region, true);
    },
    testTissue: (region) => tissue?.test(region),
    tissueStats: () => tissue?.stats() ?? null,
    async show(bytes, first, isCurrent, editable, source) {
      const ticket = ++revision;
      const gltf = await loader.parseAsync(bytes.buffer, "");
      if (ticket !== revision || !isCurrent()) {
        VRMUtils.deepDispose(gltf.scene);
        return;
      }
      if (!gltf.userData.vrm)
        throw Error("The selected file has no VRM avatar.");
      dispose();
      model = gltf.userData.vrm;
      if (source) reshape = liveSculpt(gltf, editable, source);
      chibi = gltf.parser.json.asset.extras?.mazatBuild === "Chibi";
      applyMazatStyle(model, gltf.parser.json);
      model.userData?.setPS2Light?.(settings);
      resize();
      scene.add(model.scene);
      motion.setModel(model, chibi);
      creatures.setModel(model);
      // Initialize MToon texture transforms and alpha cutouts even when paused.
      model.update(0);
      tissue = softTissue(gltf, readTissueMeta(gltf.parser.json));
      model.scene.traverse((mesh) => {
        if (mesh.isMesh) mesh.castShadow = true;
      });
      relight();
      const bounds = new T.Box3().setFromObject(model.scene, true);
      ground.position.y = Math.max(-0.075, Math.min(0, bounds.min.y)) - 0.001;
      const oldHeight = height;
      height = new T.Box3().setFromObject(model.scene).max.y;
      if (first || Math.abs(oldHeight - height) > 0.07)
        cameraView(first ? "full" : frame, first);
      draw();
      renderer.setAnimationLoop(draw);
    },
    // The viewport as shown, for the local workshop's agents.
    snapshot() {
      if (!model) return null;
      draw();
      return canvas.toDataURL("image/png");
    },
    portrait(square = false) {
      const cam = new T.PerspectiveCamera(26, square ? 1 : 0.9, 0.01, 50);
      const focus = chibi ? 1.03 + earRoom() * 0.5 : height - 0.23;
      cam.position.set(0.17, focus + 0.02, 1.25 + earRoom() * 2.4);
      cam.lookAt(0, focus, 0);
      const ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      const size = 360;
      renderer.setSize(square ? size : Math.round(size * 0.9), size, false);
      render(cam);
      const url = canvas.toDataURL(square ? "image/png" : "image/webp", 0.9);
      renderer.setPixelRatio(ratio);
      resize();
      draw();
      return url;
    },
    // Views from all around in the current pose, as PNG bytes by name.
    async turnaround(count = 8, width = 1024, tall = 1536) {
      const box = new T.Box3().setFromObject(model.scene, true);
      const size = box.getSize(new T.Vector3()),
        middle = box.getCenter(new T.Vector3());
      const cam = new T.PerspectiveCamera(27, width / tall, 0.01, 60);
      const places = orbitPositions(
        middle.toArray(),
        fitDistance(size.toArray(), cam.fov, cam.aspect),
        count,
      );
      const shots = [];
      const ratio = renderer.getPixelRatio(),
        shadow = ground.visible;
      try {
        ground.visible = false;
        renderer.setPixelRatio(1);
        renderer.setSize(width, tall, false);
        for (const place of places) {
          cam.position.fromArray(place);
          cam.lookAt(middle);
          render(cam);
          shots.push(canvas.toDataURL("image/png"));
        }
      } finally {
        ground.visible = shadow;
        renderer.setPixelRatio(ratio);
        resize();
        draw();
      }
      return Object.fromEntries(
        shots.map((url, i) => [
          String(Math.round((i * 360) / count)).padStart(3, "0") + ".png",
          Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0)),
        ]),
      );
    },
    cameraView,
    ...motion,
    creatures,
    frameSharedScene: frameCreature,
    companions(el, section, options) {
      companionPanel(el, section, creatures, { frame: frameCreature, ...options });
    },
    resetCompanions: (section) => resetCompanions(section, creatures),
    pose() {
      motion.pose();
      cameraView();
    },
    toggle() {
      motion.toggle();
      cameraView();
    },
    rotate() {
      return (controls.autoRotate = !controls.autoRotate);
    },
    close() {
      move = null;
      revision++;
      creatures.destroy();
      renderer.setAnimationLoop(null);
      dispose();

      controls.autoRotate = false;
    },
  };
}
