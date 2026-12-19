import { Matrix3, Matrix4, Vector3 } from "three";
import {
  deformTissue,
  isBustBone,
  tissueShape,
  tissueSimulation,
  tissueVertices,
} from "./soft-tissue.js";

// Runs the simulation on a loaded VRM. Bones stay untouched: the moving tissue
// is written into the Body mesh's own vertex buffers, always from a saved rest
// copy, so nothing accumulates.
export function softTissue(gltf, meta) {
  const proportions = gltf.parser.json.asset.extras?.mazatProportions;
  const vrm = gltf.userData.vrm,
    { json } = gltf.parser;
  const node = json.nodes.find((n) => n.name === "Body" && n.mesh != null);
  if (!node || !meta) return null;
  const meshes = [];
  vrm.scene.traverse((mesh) => {
    if (
      mesh.isSkinnedMesh &&
      gltf.parser.associations.get(mesh)?.meshes === node.mesh
    )
      meshes.push(mesh);
  });
  if (!meshes.length) return null;
  const skin = meshes.find((m) =>
    /_Body_\d+_SKIN/.test([m.material].flat()[0]?.name ?? ""),
  );
  // Parts of one mesh can share a buffer. Visit each buffer once.
  const streams = new Map();
  for (const { geometry } of meshes) {
    const { position, normal } = geometry.attributes;
    if (position && normal) streams.set(position, { position, normal });
  }
  const bones = vrm.humanoid;
  const { skeleton } = meshes[0];
  const bind = (bone) => {
    const i = skeleton.bones.indexOf(bone);
    return i < 0 ? null : { bone, inverse: () => skeleton.boneInverses[i] };
  };
  const anchors = {
    breast:
      bind(bones.getRawBoneNode("upperChest")) ?? bind(bones.getRawBoneNode("chest")),
    glutes: bind(bones.getRawBoneNode("hips")),
  };
  const arm = bind(bones.getRawBoneNode("leftUpperArm"));
  if (!skin || !arm) return null;

  // The rig's bust springs and this simulation would add up. Once a project
  // chooses either Simulated or Off, hold those joints still.
  if (meta.breast && meta.breast.mode !== "rig") {
    const manager = vrm.springBoneManager;
    for (const joint of [...(manager?.joints ?? [])])
      if (isBustBone(joint.bone.name)) {
        joint.reset();
        manager.deleteJoint(joint);
      }
  }

  let regions = [],
    full = true,
    snaps;
  const stats = { vertices: 0, steps: 0, ms: 0, awake: false };
  const m = new Matrix4(),
    turn3 = new Matrix3(),
    at = new Vector3(),
    dir = new Vector3();
  const points = [0, 1].map(() => ({
    point: [0, 0, 0],
    turn(g) {
      dir.fromArray(g).applyMatrix3(turn3).toArray(g);
    },
  }));
  function bindRest() {
    const scale =
      (proportions?.shoulder ??
        at.setFromMatrixPosition(m.copy(arm.inverse()).invert()).y) / 0.94;
    for (const s of streams.values()) {
      (s.rest ??= new Float32Array(s.position.array.length)).set(s.position.array);
      (s.normals ??= new Float32Array(s.normal.array.length)).set(s.normal.array);
    }
    const body = streams.get(skin.geometry.attributes.position);
    // Read the surface from drawn vertices only.
    const used = new Set(skin.geometry.index?.array ?? []);
    const surface = new Float32Array(used.size * 3);
    let n = 0;
    for (const i of used)
      for (let k = 0; k < 3; k++) surface[n++] = body.rest[3 * i + k];
    const old = new Map(regions.map((r) => [r.name, r.sim]));
    regions = [];
    stats.vertices = 0;
    for (const [name, anchor] of Object.entries(anchors)) {
      const own = meta[name];
      if (!anchor || own?.mode !== "simulated") continue;
      const shape = tissueShape(
        name,
        surface,
        scale,
        proportions?.[name === "breast" ? "chest" : "seat"],
      );
      if (!shape) continue;
      const sets = [];
      for (const s of streams.values()) {
        const set = tissueVertices(shape, s.rest);
        if (!set.index.length) continue;
        let low = Infinity,
          high = 0;
        for (const i of set.index) {
          low = Math.min(low, i);
          high = Math.max(high, i);
        }
        sets.push({ s, set, start: 3 * low, count: 3 * (high - low + 1) });
        stats.vertices += set.index.length;
      }
      const sim =
        old.get(name) ??
        tissueSimulation({
          ...own,
          quality: meta.quality,
          into: shape.into,
          gap: shape.gap,
        });
      sim.tune(own);
      sim.seat();
      regions.push({ name, shape, anchor, sets, sim, moved: true });
    }
    full = true;
  }
  bindRest();

  function write(region) {
    for (const { s, set, start, count } of region.sets) {
      deformTissue(
        set,
        region.shape,
        region.sim,
        s.rest,
        s.normals,
        s.position.array,
        s.normal.array,
      );
      for (const a of [s.position, s.normal]) {
        // A reshaped body still owes the GPU its whole buffer once.
        if (full) a.clearUpdateRanges();
        else a.addUpdateRange(start, count);
        a.needsUpdate = true;
      }
    }
  }
  return {
    // Call after the pose for this frame is final, springs included.
    update(dt, snap) {
      if (!regions.length) return;
      const began = performance.now();
      const jumped = snap !== snaps;
      snaps = snap;
      stats.steps = 0;
      if (!full)
        for (const s of streams.values()) {
          s.position.clearUpdateRanges();
          s.normal.clearUpdateRanges();
        }
      let wrote = false;
      for (const region of regions) {
        const { anchor, shape, sim } = region;
        anchor.bone.updateWorldMatrix(true, false);
        m.multiplyMatrices(anchor.bone.matrixWorld, anchor.inverse());
        // Rotation only, inverted: world vectors into the bind frame.
        turn3.setFromMatrix4(m).invert();
        points.forEach((p, i) => {
          at.fromArray(shape.centre);
          if (i) at.x *= -1;
          at.applyMatrix4(m).toArray(p.point);
        });
        if (jumped) sim.seat();
        stats.steps += sim.update(dt, points);
        const awake = sim.awake();
        // One last write after settling puts the exact rest shape back.
        if (awake || region.moved) {
          write(region);
          wrote = true;
        }
        region.moved = awake;
      }
      if (wrote) full = false;
      stats.awake = wrote;
      stats.ms += (performance.now() - began - stats.ms) * 0.05;
    },
    // The editor rewrote the rest shape. Start again from that.
    rebind(next) {
      meta = next ?? meta;
      bindRest();
    },
    tune(next) {
      meta = next;
      for (const r of regions) r.sim.tune(next[r.name]);
    },
    // quiet plays only when the character is too still to show a change.
    test(name, quiet = false) {
      for (const r of regions)
        if (r.name === name && !(quiet && r.sim.busy())) r.sim.bounce();
    },
    stats: () => ({ ...stats }),
  };
}
