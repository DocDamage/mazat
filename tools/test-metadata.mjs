import assert from "node:assert/strict";
import test from "node:test";
import { packAvatar, readAvatar, replaceTextures } from "../src/avatar.js";
import { project } from "../src/catalog.js";
import { compose } from "../src/compose.js";
import {
  generatedMeta,
  preserveImportedMeta,
  provenance,
  statedLimits,
} from "../src/exporting/provenance.js";
import { encode } from "fast-png";

const licenseUrl = "https://vrm.dev/licenses/1.0/";
const original = {
  name: "Orange",
  authors: ["Old Studio", "Previous artist"],
  licenseUrl,
  thumbnailImage: 0,
  contactInformation: "old@example.invalid",
  copyrightInformation: "Prior export",
  references: ["source"],
  thirdPartyLicenses: "https://example.invalid/license",
  allowRedistribution: false,
  avatarPermission: "onlyAuthor",
  creditNotation: "required",
  commercialUsage: "personalNonProfit",
  modification: "prohibited",
};
const doc = {
  asset: {
    version: "2.0",
    generator: "Test exporter",
    copyright: "Previous studio",
    extras: { author: "Artist", scale: 1 },
  },
  extras: { authors: ["Previous artist"], scale: 1 },
  buffers: [{ byteLength: 4 }],
  extensions: {
    VRMC_vrm: {
      specVersion: "1.0",
      meta: original,
      humanoid: { humanBones: {} },
    },
    VRMC_springBone: { specVersion: "1.0" },
  },
};
const payload = Uint8Array.of(0, 14, 255, 2);

test("packing keeps credits, permissions, rig and binary as they were", () => {
  const copy = structuredClone(doc);
  const result = readAvatar(packAvatar(copy, [payload], payload.length));
  assert.deepEqual(copy, doc);
  assert.deepEqual(result.doc, doc);
  assert.deepEqual(result.binary, payload);
});

test("a new portrait changes nothing else in the metadata", () => {
  const { doc: result } = readAvatar(
    packAvatar(structuredClone(doc), [payload], payload.length, Uint8Array.of(1, 2, 3, 4)),
  );
  assert.deepEqual(result.extensions.VRMC_vrm.meta, original);
  assert.equal(result.images[0].name, "Thumbnail");
});

test("required VRM fields are filled in only when missing", () => {
  const copy = structuredClone(doc);
  copy.extensions.VRMC_vrm.meta = { name: "Orange" };
  const { doc: result } = readAvatar(packAvatar(copy, [payload], payload.length));
  assert.deepEqual(result.extensions.VRMC_vrm.meta, {
    name: "Orange",
    authors: [" "],
    licenseUrl,
  });
});

test("characters from the library start with neutral metadata", () => {
  assert.deepEqual(generatedMeta(original), {
    name: "Orange",
    authors: [" "],
    licenseUrl,
    thumbnailImage: 0,
  });
  assert.equal("thumbnailImage" in generatedMeta({ name: "A" }), false);
});

test("renaming an imported model leaves its terms and the original alone", () => {
  const before = structuredClone(original);
  const out = preserveImportedMeta(original, " Renamed ");
  assert.deepEqual(out, { ...original, name: "Renamed" });
  assert.deepEqual(original, before);
  // Mazat's own exports have a blank author and must still open.
  assert.deepEqual(preserveImportedMeta(generatedMeta({ name: "A" }), "B").authors, [" "]);
  assert.throws(() => preserveImportedMeta(null, "A"));
  assert.throws(() => preserveImportedMeta(original, " "));
});

test("only limits the author stated are reported", () => {
  assert.deepEqual(statedLimits(generatedMeta({ name: "A" })), []);
  assert.deepEqual(statedLimits(original).sort(), [
    "allowRedistribution",
    "avatarPermission",
    "commercialUsage",
    "creditNotation",
    "modification",
  ]);
  const listed = provenance(doc);
  assert.deepEqual(listed.authors, original.authors);
  assert.equal(listed.commercialUsage, "personalNonProfit");
  assert.deepEqual(listed.gltf, {
    authors: ["Previous artist"],
    author: "Artist",
    copyright: "Previous studio",
  });
  assert.equal("thumbnailImage" in listed, false);
});

test("an imported model keeps its restrictions through edits and reopening", async () => {
  const png = encode({ width: 2, height: 2, channels: 3, data: new Uint8Array(12).fill(90) });
  const input = {
    ...structuredClone(doc),
    nodes: [],
    meshes: [{ primitives: [{ attributes: {}, material: 0 }] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: png.length }],
    images: [{ mimeType: "image/png", bufferView: 0 }],
    textures: [{ source: 0 }],
    materials: [
      { name: "Coat", pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
    ],
  };
  const pad = new Uint8Array((4 - (png.length % 4)) % 4);
  let bytes = packAvatar(input, [png, pad], png.length + pad.length);
  for (const name of ["First edit", "Second edit"]) {
    const recipe = {
      ...project("import"),
      source: Buffer.from(bytes).toString("base64"),
      name,
      tints: { 0: "#336699" },
    };
    bytes = await compose(recipe, { skins: [], hair: [] });
    bytes = replaceTextures(bytes, new Map([[0, png]]));
    const result = readAvatar(bytes).doc;
    assert.deepEqual(result.extensions.VRMC_vrm.meta, { ...original, name });
    assert.deepEqual(result.asset, doc.asset);
    assert.deepEqual(result.extras, doc.extras);
  }
});
