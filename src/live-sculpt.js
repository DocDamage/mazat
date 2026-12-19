import { resculpt, bindMatrices, pivots } from "./sculpt.js";
import { stream } from "./fit.js";
import { topJoint } from "./wings.js";
import { heldNodes } from "./weapons.js";

// Keep the editor's export model and the loaded Three.js attributes in sync.
// When a loader changes the mapping, fall back to the normal worker rebuild.
export function liveSculpt(gltf, model, source) {
  const { doc } = model,
    vrm = gltf.userData.vrm;
  const body = doc.nodes.find((n) => n.name === "Body");
  const parts = doc.meshes[body.mesh].primitives;
  const wings = doc.nodes.find((n) => n.name === "Wings" && n.mesh != null);
  const weapons = heldNodes(doc);
  const geometry = new Map(),
    skeletons = new Map();
  const feathers = new Map(),
    held = new Map();
  vrm.scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const link = gltf.parser.associations.get(mesh);
    if (link?.meshes === body.mesh && parts[link.primitives])
      geometry.set(mesh.geometry, parts[link.primitives].attributes);
    if (wings && link?.meshes === wings.mesh)
      feathers.set(mesh.geometry, doc.meshes[wings.mesh].primitives[0].attributes);
    if (weapons.some((n) => n.mesh === link?.meshes))
      held.set(mesh.geometry, doc.meshes[link.meshes].primitives[0].attributes);
    const skin = doc.nodes.find(
      (n) => n.mesh === link?.meshes && n.skin != null,
    )?.skin;
    if (skin != null) skeletons.set(mesh.skeleton, doc.skins[skin]);
  });
  if (geometry.size !== parts.length || !skeletons.size) return;
  if ((wings && !feathers.size) || held.size < weapons.length) return;
  // Sculpt reseats the wing roots and moves their vertices with the back.
  const roots = wings
    ? doc.skins[wings.skin].joints
        .filter((i) => topJoint.test(doc.nodes[i].name))
        .map((i) => [i, vrm.scene.getObjectByName(doc.nodes[i].name)])
    : [];
  if (roots.some(([, bone]) => !bone)) return;
  for (const [skel, skin] of skeletons)
    if (skel.boneInverses.length !== skin.joints.length) return;
  return (bodyType, settings) => {
    resculpt(model, source, bodyType, settings);
    for (const [g, a] of [...geometry, ...feathers, ...held]) {
      const { position, normal } = g.attributes;
      position.array.set(stream(model, a.POSITION));
      normal.array.set(stream(model, a.NORMAL));
      position.needsUpdate = normal.needsUpdate = true;
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    for (const k of pivots) {
      const bone = doc.extensions.VRMC_vrm.humanoid.humanBones[k];
      vrm.humanoid
        .getRawBoneNode(k)
        .position.fromArray(doc.nodes[bone.node].translation);
    }
    for (const [i, bone] of roots) bone.position.fromArray(doc.nodes[i].translation);
    for (const [skel, skin] of skeletons) {
      const data = bindMatrices(model, skin);
      skel.boneInverses.forEach((m, i) => m.fromArray(data, i * 16));
    }
    vrm.scene.updateMatrixWorld(true);
    return true;
  };
}
