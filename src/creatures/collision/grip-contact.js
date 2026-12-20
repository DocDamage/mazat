import { Vector3 } from "three";
import { weaponGripSurface, weaponMesh } from "../../weapons.js";

// Only the authored handle of an identifiable stock weapon may contact its
// gripping hand. Other skin, the blade or shield face, and the creature remain
// ordinary collision surfaces.
export function heldGrip(mesh, model) {
  const item = mesh.userData?.mazatWeapon ?? mesh.parent?.userData?.mazatWeapon;
  const side = item?.hand;
  const surface = weaponGripSurface(item?.id);
  if (!surface || !["left", "right"].includes(side)) return null;
  const hand = model.humanoid?.getRawBoneNode(side + "Hand");
  const socket = mesh.skeleton?.bones[0];
  const inverse = mesh.skeleton?.boneInverses[0];
  if (!hand || socket?.parent !== hand || mesh.skeleton.bones.length !== 1 || !inverse) return null;
  const source = weaponMesh(item.id).pos;
  const position = mesh.geometry.attributes.position;
  if (source.length !== position.count * 3) return null;
  const local = new Vector3();
  let top = 0, fittedTop = 0;
  for (let i = 0; i < position.count; i++) {
    top = Math.max(top, source[i * 3 + 1]);
    fittedTop = Math.max(fittedTop, local.fromBufferAttribute(position, i).applyMatrix4(inverse).y);
  }
  const scale = fittedTop / top;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const authored = new Vector3(), handle = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    authored.fromArray(source, 3 * i);
    const { x, y, z } = authored;
    if (y < surface.min || y > surface.max || Math.hypot(x, z) > surface.radius) continue;
    local.fromBufferAttribute(position, i).applyMatrix4(inverse).divideScalar(scale);
    if (side === "left") authored.z *= -1;
    if (authored.distanceToSquared(local) < 1e-8) handle[i] = 1;
  }
  const handBones = new Set();
  hand.traverse(node => handBones.add(node));
  const triangles = new WeakMap();
  const isHand = triangle => {
    if (triangles.has(triangle)) return triangles.get(triangle);
    const { mesh: skin, indices } = triangle;
    const { skinWeight, skinIndex } = skin?.geometry.attributes ?? {};
    const own = skinWeight && skinIndex && skin.skeleton && indices.every(index => {
      let weight = 0;
      for (let k = 0; k < 4; k++) {
        if (handBones.has(skin.skeleton.bones[skinIndex.getComponent(index, k)]))
          weight += skinWeight.getComponent(index, k);
      }
      return weight >= .99;
    });
    triangles.set(triangle, Boolean(own));
    return Boolean(own);
  };
  return { handle, isHand };
}
