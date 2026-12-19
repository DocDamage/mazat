// Copy plain project data but share its strings. They never change, and an
// embedded model or texture can be tens of megabytes of base64.
export function cloneShared(value) {
  if (Array.isArray(value)) return value.map(cloneShared);
  if (!value || typeof value !== "object") return value;
  const copy = {};
  for (const key of Object.keys(value)) copy[key] = cloneShared(value[key]);
  return copy;
}

const large = 4096;
// Memory held by the large strings of several states, each counted once.
export function sharedBytes(states) {
  const seen = new Set();
  let total = 0;
  (function visit(value) {
    if (typeof value === "string") {
      if (value.length < large || seen.has(value)) return;
      seen.add(value);
      total += value.length;
    } else if (value && typeof value === "object")
      for (const key of Object.keys(value)) visit(value[key]);
  })(states);
  return total;
}

// Undo and redo over whole recipes. The oldest steps go once either limit is
// reached, but the latest one always stays.
export class History {
  constructor(limit = 45, maxBytes = 256 * 2 ** 20) {
    if (!Number.isInteger(limit) || limit < 1) throw Error("Invalid history limit");
    this.limit = limit;
    this.maxBytes = maxBytes;
    this.clear();
  }
  clear() {
    this.past = [];
    this.future = [];
  }
  commit(before) {
    this.past.push(cloneShared(before));
    this.future.length = 0;
    if (this.past.length > this.limit) this.past.shift();
    while (this.past.length > 1 && sharedBytes(this.past) > this.maxBytes)
      this.past.shift();
  }
  undo(current) {
    if (!this.past.length) return current;
    this.future.push(cloneShared(current));
    return this.past.pop();
  }
  redo(current) {
    if (!this.future.length) return current;
    this.past.push(cloneShared(current));
    return this.future.pop();
  }
}
