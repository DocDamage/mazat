import { t } from "./i18n.js";
import { Quaternion } from "three";
import { still } from "./motion.js";
import { wingModes } from "./traits.js";
import { wingRig } from "./wings.js";
import { weaponClearance } from "./clearance.js";
import { fingerBones, gripLabels, gripPose } from "./grips.js";
const maleIdle = "studio-243"; // Change wait m
const automatic = ["relaxed", "happy", "surprised", "sad", "angry"];
const catalog = globalThis.document?.documentElement?.matches("[data-import-only]")
  ? Promise.resolve([])
  : fetch("./library/motion/index.json")
      .then((r) => r.json())
      .catch(() => []);
const wingIndex = catalog.then(() =>
  fetch("./library/wings/index.json")
    .then((r) => r.json())
    .catch(() => null),
);
const wingData = new Map();
function wingMotion(style) {
  if (!wingData.has(style))
    wingData.set(
      style,
      wingIndex.then(async (index) => {
        const entry = index?.styles.find((s) => s.id === style);
        if (!entry) throw Error("Missing wings");
        const r = await fetch("./library/wings/" + entry.modes.file);
        if (!r.ok) throw Error("Missing wing modes");
        return { index: wingRig(index, entry), entry, data: new Float32Array(await r.arrayBuffer()) };
      }).catch((e) => {
        wingData.delete(style);
        throw e;
      }),
    );
  return wingData.get(style);
}
const q = new Quaternion(),
  neutral = new Quaternion(),
  following = new Quaternion(),
  basis = new Quaternion();
export function playback(failed = () => {}) {
  let model,
    clip,
    track = [],
    morphs = [],
    rest,
    compact = false,
    paused = false,
    tPose = false,
    seq = 0,
    selected,
    face,
    blink,
    time = 0,
    elapsed = 0,
    snaps = 0,
    next = 4,
    activeMorph,
    wings,
    wingMode,
    wingChosen = false,
    wingTime = 0,
    wingBlend = 1,
    wingSeq = 0,
    wingsReady = Promise.resolve(),
    imported;
  // Grips replace the clip's finger poses, one hand at a time. A held item
  // closes its hand until another pose is chosen.
  const hands = {
    left: { chosen: null, bones: [] },
    right: { chosen: null, bones: [] },
  };
  let held = {};
  // Arm adjustments that keep a weapon off the body, solved once per clip.
  let clearance, adjust;
  const gripFor = (side) =>
    hands[side].chosen ?? held[side]?.grip ?? "animation";
  function bindHands() {
    held = {};
    model.scene.traverse((o) => {
      const item = o.userData?.mazatWeapon;
      if (item) held[item.hand] ??= item;
    });
    for (const side of ["left", "right"]) {
      const hand = hands[side];
      hand.bones = fingerBones(side).map((k) => [
        k,
        model.humanoid.getNormalizedBoneNode(k),
      ]);
      hand.from = null;
      aimHand(side);
    }
  }
  function aimHand(side) {
    const id = gripFor(side);
    hands[side].pose = Object.hasOwn(gripLabels, id) 
      ? held[side]?.grip === id
        ? gripPose(id, side, held[side].curl, held[side].thumb)
        : gripPose(id, side)
      : null;
  }
  function setGrip(side, id) {
    const hand = hands[side];
    hand.chosen = id;
    hand.from = hand.bones.map(([, bone]) => bone?.quaternion.clone());
    hand.blend = 0;
    aimHand(side);
  }
  function poseHands(dt) {
    for (const hand of Object.values(hands)) {
      if (!hand.pose && !hand.from) continue;
      if (hand.from) hand.blend = Math.min(1, hand.blend + dt / 0.25);
      const u = hand.from ? hand.blend * hand.blend * (3 - 2 * hand.blend) : 1;
      hand.bones.forEach(([name, bone], i) => {
        if (!bone) return;
        // Without a grip, ease back to the clip, or to straight fingers when
        // the clip has none.
        if (hand.pose) q.copy(hand.pose.get(name));
        else if (clip?.bones.includes(name)) q.copy(bone.quaternion);
        else q.identity();
        if (hand.from) bone.quaternion.copy(hand.from[i]).slerp(q, u);
        else bone.quaternion.copy(q);
      });
      if (hand.blend === 1) hand.from = null;
    }
  }
  // Flight modes drive the wing bones before the springs update. Switching
  // crossfades from the current pose.
  function bindWings() {
    wings = null;
    const holder = model?.scene.getObjectByName("Wings");
    const info = holder?.userData?.mazatWings;
    if (!info) return;
    const token = ++wingSeq;
    wingsReady = wingMotion(info.style)
      .then(({ index, entry, data }) => {
        if (token !== wingSeq) return;
        const bones = index.animated.map((name) =>
          model.scene.getObjectByName(name),
        );
        if (bones.some((b) => !b)) return;
        wings = {
          info,
          index,
          entry,
          data,
          bones,
          roots: index.animated.map(
            (name) => index.parents[index.bones.indexOf(name)] < 0,
          ),
          rest: bones.map((b) => b.quaternion.clone()),
          from: bones.map((b) => b.quaternion.clone()),
        };
        // Follow the saved rest pose until a flight mode is chosen.
        if (!wingChosen) wingMode = info.pose;
        wingBlend = 1;
      })
      .catch((e) => console.warn(e));
  }
  function restWings() {
    if (wings)
      wings.bones.forEach((b, i) => b.quaternion.copy(wings.rest[i]));
  }
  function setWingMode(mode) {
    wingChosen = true;
    wingMode = mode;
    wingTime = 0;
    wingBlend = 0;
    if (wings) wings.bones.forEach((b, i) => wings.from[i].copy(b.quaternion));
  }
  function flyWings(dt) {
    const mode = wings?.entry.modes[wingMode];
    if (!mode) return;
    wingTime += dt;
    wingBlend = Math.min(1, wingBlend + dt / 0.35);
    const ease = wingBlend * wingBlend * (3 - 2 * wingBlend);
    const stride = wings.bones.length * 4;
    const f =
      ((wingTime % mode.duration) / mode.duration) * (mode.frames - 1);
    const a = (mode.offset + Math.floor(f)) * stride,
      b = Math.min(a + stride, (mode.offset + mode.frames - 1) * stride),
      u = f % 1;
    basis.fromArray(wings.info.basis);
    wings.bones.forEach((bone, i) => {
      q.fromArray(wings.data, a + 4 * i).slerp(
        following.fromArray(wings.data, b + 4 * i),
        u,
      );
      if (wings.roots[i]) q.premultiply(basis);
      bone.quaternion.copy(wings.from[i]).slerp(q, ease);
    });
  }
  function resetPose() {
    snaps++;
    if (!model) return;
    model.humanoid.resetNormalizedPose();
    model.expressionManager?.resetValues();
    clearMorph();
    for (const side of ["left", "right"]) {
      const arm = model.humanoid.getNormalizedBoneNode(side + "UpperArm");
      if (arm) arm.rotation.z = tPose ? 0 : (side === "left" ? -1 : 1) * 0.86;
    }
    clearance?.keep();
    if (!tPose) poseHands(1);
    model.humanoid.update();
    model.expressionManager?.update();
    if (tPose) restWings();
    model.scene.updateMatrixWorld(true);
    model.springBoneManager?.reset();
  }
  function clearMorph() {
    if (activeMorph)
      for (const [obj, i] of activeMorph) obj.morphTargetInfluences[i] = 0;
    activeMorph = null;
  }
  function bind() {
    adjust = undefined;
    track =
      clip?.bones.map((k) => model?.humanoid.getNormalizedBoneNode(k)) || [];
  }
  async function load(id) {
    const token = ++seq;
    selected = id;
    if (imported?.id === id) {
      clip = imported;
      time = 0;
      bind();
      resetPose();
      return;
    }
    const entry = (await catalog).find((x) => x.id === id);
    if (token !== seq) return;
    if (!entry) return id === maleIdle ? load("kawaii-idle-01") : undefined;
    try {
      const r = await fetch("./library/motion/" + entry.id + ".bin");
      if (!r.ok) throw Error("Missing motion file");
      const data = new Float32Array(await r.arrayBuffer());
      if (token !== seq) return;
      if (
        data.length !==
        entry.frames * (entry.bones.length + Number(entry.offset)) * 4
      )
        throw Error("Invalid motion");
      clip = { ...entry, data };
      time = 0;
      bind();
      resetPose();
    } catch (e) {
      console.warn(e);
      if (token !== seq) return;
      // Keep the last clip playing, and let the picker show that one again.
      selected = clip?.id;
      failed();
    }
  }
  function setModel(value, chibi = false) {
    compact = chibi;
    model = value;
    morphs = new Map();
    activeMorph = null;
    if (!model) {
      track = [];
      wings = clearance = null;
      return;
    }
    model.scene.traverse((o) => {
      for (const [name, i] of Object.entries(o.morphTargetDictionary || {})) {
        if (!name.startsWith("Fcl_")) continue;
        if (!morphs.has(name)) morphs.set(name, []);
        morphs.get(name).push([o, i]);
      }
    });
    rest = model.humanoid.getNormalizedBoneNode("hips")?.position.clone();
    bind();
    bindWings();
    bindHands();
    model.humanoid.resetNormalizedPose();
    clearance = weaponClearance(model);
    resetPose();
  }
  function poseClip(at) {
    clearance?.restore();
    const stride = (track.length + Number(clip.offset)) * 4;
    const f = clip.duration
      ? ((at % clip.duration) / clip.duration) * (clip.frames - 1)
      : 0;
    const a = Math.floor(f) * stride,
      b = Math.min(a + stride, clip.data.length - stride),
      u = f % 1;
    for (let i = 0; i < track.length; i++) {
      const joint = track[i];
      if (joint) {
        joint.quaternion
          .fromArray(clip.data, a + i * 4)
          .slerp(q.fromArray(clip.data, b + i * 4), u);
        // The default crossed stance closes the gap between oversized shoes.
        // Ease back to parallel legs and leave the sleeves a little clearance.
        if (compact && clip.id === "kawaii-idle-01") {
          const bone = clip.bones[i];
          const side = bone.startsWith("left") ? 1 : -1;
          if (/Leg$|Foot$|Toes$/.test(bone))
            joint.quaternion.slerp(neutral, 0.67);
          if (bone.endsWith("UpperArm")) joint.rotation.z += side * 0.104;
          if (bone.endsWith("Hand")) joint.rotateX(-0.38);
        }
      }
    }
    if (clip.offset && rest && clip.bones[0] === "hips") {
      const j = track.length * 4 + 1;
      track[0].position.y =
        rest.y +
        // Opened clips say how tall their own hips stand.
        (clip.height ? rest.y / clip.height : compact ? 0.68 : 1) *
          (clip.data[a + j] * (1 - u) + clip.data[b + j] * u);
    }
  }
  function frame(dt, poseOverride, { updateVrm = true } = {}) {
    if (!model || paused || tPose) return;
    time += dt;
    elapsed += dt;
    if (clip) {
      if (clearance && adjust === undefined)
        adjust = clearance.solve(poseClip, clip.duration);
      poseClip(time);
      if (clearance && adjust) clearance.apply(adjust, time);
    }
    poseHands(dt);
    const ex = model.expressionManager;
    clearMorph();
    if (ex) {
      ex.resetValues();
      const phase = elapsed % 30;
      const available = automatic.filter((k) => ex.getExpression(k));
      if (face === "auto" && available.length && elapsed >= 30 && phase < 3) {
        const weight = Math.min(1, phase / 0.45, (3 - phase) / 0.55);
        ex.setValue(
          available[(Math.floor(elapsed / 30) - 1) % available.length],
          weight,
        );
      } else if (face !== "auto" && ex.getExpression(face))
        ex.setValue(face, 1);
      if (elapsed > next + 0.21) next = elapsed + 3 + Math.random() * 3;
      if (
        blink &&
        elapsed > next &&
        !/blink|EYE_Close/.test(face) &&
        ex.getExpression("blink")
      )
        ex.setValue("blink", Math.sin((Math.PI * (elapsed - next)) / 0.21));
    }
    flyWings(dt);
    poseOverride?.();
    if (updateVrm) model.update(Math.min(dt, 0.05));
    else model.humanoid.update();
    if (morphs.has(face)) {
      activeMorph = morphs.get(face);
      for (const [o, i] of activeMorph) o.morphTargetInfluences[i] = 1;
    }
  }
  function reset(body) {
    elapsed = 0;
    next = 3.6;
    face = "auto";
    blink = true;
    paused = still();
    tPose = false;
    clip = null;
    wingMode = wings?.info.pose;
    wingChosen = false;
    for (const side of ["left", "right"]) {
      hands[side].chosen = hands[side].from = null;
      if (model) aimHand(side);
    }
    resetPose();
    return load(body === "Male" ? maleIdle : "kawaii-idle-01");
  }
  function panel(el, sync, items = []) {
    el.replaceChildren();
    function resume() {
      paused = tPose = false;
      sync();
    }
    function select(label, items, current, choose) {
      const h = document.createElement("h3");
      h.textContent = t(label);
      const s = document.createElement("select");
      s.className = "material";
      s.setAttribute("aria-label", t(label));
      const groups = new Map();
      for (const [id, text, group] of items) {
        let root = s;
        if (group) {
          if (!groups.has(group)) {
            const g = document.createElement("optgroup");
            g.label = t(group);
            groups.set(group, g);
            s.append(g);
          }
          root = groups.get(group);
        }
        // Numbered duplicates ("Crowd idle · 2") share their base label's translation.
        const [, base, number = ""] = text.match(/^(.*?)( · \d+)?$/);
        root.append(new Option(t(base) + number, id));
      }
      s.value = current;
      s.onchange = () => {
        choose(s.value);
        resume();
      };
      el.append(h, s);
    }
    Promise.all([catalog, wingsReady]).then(([rows]) => {
      if (!h.isConnected) return;
      const names = new Map();
      const motions = rows.map((x) => {
        const name = x.label
          .replaceAll("_", " ")
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/^./, (c) => c.toUpperCase());
        const n = (names.get(name) || 0) + 1;
        names.set(name, n);
        const stockGroup = x.id.startsWith("kawaii")
          ? "Kawaii"
          : /Hand /.test(name) && name.startsWith("L ")
            ? "Hand poses"
            : x.id.startsWith("rpg-") || /Idle|Wait|Standby|Idling/i.test(name)
              ? "Idle"
              : /spot|shot|pose/i.test(name)
                ? "Poses"
                : /walk|run|stroll/i.test(name)
                  ? "Locomotion"
                  : "Studio";
        const group = x.id.startsWith("npc-")
          ? "Character idles"
          : x.id.startsWith("crowd-")
            ? "Crowd idles"
            : stockGroup;
        return [x.id, name + (n > 1 ? " · " + n : ""), group];
      });
      if (imported) motions.unshift([imported.id, imported.label, "Opened file"]);
      if (motions.length) select("Animation", motions, selected, load);
      if (wings)
        select(
          "Wings",
          Object.keys(wings.entry.modes)
            .filter((k) => Object.hasOwn(wingModes, k))
            .map((k) => [k, wingModes[k]]),
          wingMode,
          setWingMode,
        );
      for (const [side, label] of [
        ["right", "Right hand pose"],
        ["left", "Left hand pose"],
      ])
        if (hands[side].bones.some(([, bone]) => bone))
          select(
            label,
            [["animation", "From animation"], ...Object.entries(gripLabels)],
            gripFor(side),
            (id) => setGrip(side, id),
          );
      const presets = (model?.expressionManager?.expressions || []).map((e) => [
        e.expressionName,
        e.expressionName.replace(/^./, (c) => c.toUpperCase()),
        "Expressions",
      ]);
      const labels = {
        HA: "Teeth",
        ALL: "Full face",
        BRW: "Brows",
        EYE: "Eyes",
        MTH: "Mouth",
      };
      const details = [...morphs.keys()].map((k) => [
        k,
        k.split("_").slice(2).join(" "),
        labels[k.split("_")[1]] || "Other",
      ]);
      select(
        "Expression",
        [["auto", "Automatic · every 30s"], ...presets, ...details],
        face,
        (v) => (face = v),
      );
      const toggle = document.createElement("label");
      toggle.className = "range";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = blink;
      input.onchange = () => {
        blink = input.checked;
        resume();
      };
      toggle.append(t("Blink"), input);
      el.append(toggle);
    });
    for (const item of items) {
      const label = document.createElement("h3");
      label.textContent = t(item.label);
      const s = document.createElement("select");
      s.className = "material";
      s.setAttribute("aria-label", t(item.label));
      for (const [id, text] of item.choices) s.append(new Option(t(text), id));
      s.value = item.current;
      s.onchange = () => item.choose(s.value);
      el.append(label, s);
    }
    const h = document.createElement("p");
    h.textContent = t("Preview only");
    el.append(h);
  }
  return {
    setModel,
    frame,
    panel,
    reset,
    // Plays an opened animation until another is chosen or the page closes.
    openClip(value, label) {
      imported = { ...value, id: "opened", label };
      paused = tPose = false;
      return load("opened");
    },
    paused: () => paused || tPose,
    tpose: () => tPose,
    // Counts pose jumps, so secondary motion can tell them from movement.
    snaps: () => snaps,
    toggle() {
      paused = !(paused || tPose);
      tPose = false;
      resetPose();
    },
    pose() {
      tPose = !tPose;
      resetPose();
      return tPose;
    },
  };
}
