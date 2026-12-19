// Character Lab's clothing surfaces for the editor preview. Garments trade their
// flat toon shading for its standard materials: light falls off around folds, a
// small studio room reflects in them and the key light casts shadows on them.
// Skin, hair and the exported VRM keep their own materials.
import { DoubleSide, MeshStandardMaterial, PMREMGenerator } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { chargeCloth } from "./energy.js";
import { balance } from "./integration/loader.mjs";

// Roughness, metalness and reflection from Character Lab's wardrobe.
const finishes = {
  metal: [0.29, 0.76, 0.62],
  leather: [0.53, 0, 0.47],
  satin: [0.57, 0, 0.42],
  fabric: [0.76, 0, 0.26],
};
// The last word of a garment's or panel's name says what it is made of.
export function clothFinish(name) {
  const part = name
    .replace(/\s*_CLOTH.*$/, "")
    .split(" · ")
    .at(-1);
  if (
    /\b(bangle|ring|chain|clasp|buckles?|badge|jewels|pendant|guard)$/i.test(
      part,
    )
  )
    return "metal";
  if (
    /\bleather\b|\bbiker\b|\b(loafers|boots|shoes|heels|pumps|platforms|sandals|high tops|flats|slides|slip-ons|soles|straps|belt|pouch|harness|holster|gaiters|wrist guards|cincher)$/i.test(
      part,
    )
  )
    return "leather";
  if (
    /\bsatin\b|\b(sash|ribbons?|bows?|obi|ties?|bustier|bodysuit|gown)$/i.test(
      part,
    )
  )
    return "satin";
  return "fabric";
}

export function labCloth(renderer) {
  let room;
  const swapped = [];
  function restore() {
    for (const { mesh, index, original, material } of swapped.splice(0)) {
      if (index == null) mesh.material = original;
      else mesh.material[index] = original;
      mesh.receiveShadow = false;
      material.dispose();
    }
  }
  function dress(original, reflected) {
    const [roughness, metalness, reflection] =
      finishes[clothFinish(original.name)];
    const material = new MeshStandardMaterial({
      name: original.name,
      map: original.map,
      color: original.color,
      alphaTest: original.alphaTest,
      transparent: original.transparent,
      depthWrite: original.depthWrite,
      side: DoubleSide,
      roughness,
      metalness,
      envMap: reflected ?? room,
      envMapIntensity: reflected ? 0.8 : reflection * balance,
    });
    // The scene lights are dimmed for toon skin. Give cloth their full strength.
    // Bright cloth rolls off instead of clipping, so its folds stay visible.
    material.onBeforeCompile = (shader) => {
      if (reflected) return chargeCloth(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `outgoingLight *= ${(1 / balance).toFixed(4)};
outgoingLight = mix(outgoingLight, .62 + .36 * (1. - exp((.62 - outgoingLight) / .36)), step(.62, outgoingLight));
#include <opaque_fragment>`,
      );
    };
    material.customProgramCacheKey = () => "mazat-lab-cloth" + !!reflected;
    return material;
  }
  function apply(model, reflected) {
    restore();
    if (!room && !reflected) {
      const studio = new RoomEnvironment(),
        probe = new PMREMGenerator(renderer);
      room = probe.fromScene(studio, 0.025, 0.1, 60, { size: 128 }).texture;
      studio.dispose();
      probe.dispose();
    }
    model.scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      list.forEach((original, i) => {
        if (!original.isMToonMaterial || original.isOutline) return;
        if (!/_CLOTH/.test(original.name)) return;
        const index = Array.isArray(mesh.material) ? i : null;
        const material = dress(original, reflected);
        if (index == null) mesh.material = material;
        else mesh.material[index] = material;
        mesh.receiveShadow = true;
        swapped.push({ mesh, index, original, material });
      });
    });
  }
  // New energy colors only change what the clothes reflect.
  function reflect(texture) {
    for (const { material } of swapped) material.envMap = texture;
  }
  return { apply, restore, reflect };
}
