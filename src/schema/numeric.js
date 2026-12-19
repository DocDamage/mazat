// Shared checks for numeric settings, so the editor, CLI and MCP agree.
export function finiteRange(value, min, max, name) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`${name}: expected ${min}..${max}`);
  return value;
}
// descriptors: { key: { min, max, default } }. Returns every key, filled in.
export function numericRecord(input, descriptors, prefix = "") {
  input ??= {};
  if (typeof input !== "object" || Array.isArray(input))
    throw new TypeError((prefix || "Settings") + " must be an object");
  for (const key of Object.keys(input))
    if (!Object.hasOwn(descriptors, key)) throw Error("Unknown " + prefix + key);
  return Object.fromEntries(
    Object.entries(descriptors).map(([k, d]) => [
      k,
      finiteRange(input[k] ?? d.default, d.min, d.max, prefix + k),
    ]),
  );
}
