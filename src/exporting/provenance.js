// Who made a model and what its license allows. Characters built from Mazat's
// own library start with neutral metadata. Anything opened from a file keeps
// its credits and permissions through every edit and export.
const licenseUrl = "https://vrm.dev/licenses/1.0/";

// VRM 1.0 requires a name, a nonempty author entry and this license URL.
// A single space leaves the display blank. Omitted permissions use VRM
// defaults, which are the most restrictive ones. Existing values always win.
export function completeMeta(meta) {
  return {
    ...meta,
    authors: meta.authors?.length ? meta.authors : [" "],
    licenseUrl: meta.licenseUrl || licenseUrl,
  };
}

// For characters composed from the bundled library, which needs no credit.
export function generatedMeta({ name, thumbnailImage }) {
  return completeMeta({
    name,
    ...(thumbnailImage != null ? { thumbnailImage } : {}),
  });
}

// Rename an opened model. Everything else stays as its author wrote it. Blank
// authors are valid here, since Mazat's own exports have them.
export function preserveImportedMeta(original, name, thumbnailImage = original?.thumbnailImage) {
  if (!original || typeof original !== "object" || Array.isArray(original))
    throw Error("This VRM has no metadata.");
  if (typeof name !== "string" || !name.trim()) throw Error("Missing export name");
  const meta = structuredClone(original);
  meta.name = name.trim();
  if (thumbnailImage !== undefined) meta.thumbnailImage = thumbnailImage;
  return meta;
}

// Limits the author stated. VRM defaults are left out, because every file
// without permissions, including Mazat's own, would otherwise be flagged.
const limits = {
  avatarPermission: ["onlyAuthor", "onlySeparatelyLicensedPerson"],
  commercialUsage: ["personalNonProfit", "personalProfit"],
  creditNotation: ["required"],
  modification: ["prohibited", "allowModification"],
  allowRedistribution: [false],
};
export function statedLimits(meta = {}) {
  return Object.keys(limits).filter((k) => limits[k].includes(meta[k]));
}

const creditKey = /^(authors?|copyright(Information)?|creator|artist|credits?)$/i;
function credits(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return {};
  return Object.fromEntries(Object.entries(record).filter(([k]) => creditKey.test(k)));
}

// A copy of the terms for handoff manifests, so they can be read without
// parsing the VRM. The file itself stays the authority.
export function provenance(doc) {
  const { name, thumbnailImage, ...terms } = doc.extensions.VRMC_vrm.meta ?? {};
  const gltf = {
    ...credits(doc.extras),
    ...credits(doc.asset?.extras),
    ...credits(doc.asset),
  };
  return {
    ...terms,
    authors: (terms.authors ?? []).filter((a) => typeof a === "string" && a.trim()),
    ...(Object.keys(gltf).length ? { gltf } : {}),
  };
}
