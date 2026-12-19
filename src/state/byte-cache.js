// Least recently used cache of loading files, limited by their total size.
export class ByteCache {
  constructor(maxBytes, load) {
    if (!(maxBytes > 0)) throw Error("Invalid cache size");
    this.maxBytes = maxBytes;
    this.load = load;
    this.entries = new Map();
    this.bytes = 0;
  }
  get(key) {
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit.promise;
    }
    const entry = { size: 0 };
    this.entries.set(key, entry);
    entry.promise = this.load(key).then(
      (data) => {
        // It may have been dropped while loading.
        if (this.entries.get(key) === entry) {
          entry.size = data.byteLength;
          this.bytes += entry.size;
          this.trim(entry);
        }
        return data;
      },
      (error) => {
        if (this.entries.get(key) === entry) this.entries.delete(key);
        throw error;
      },
    );
    return entry.promise;
  }
  clear() {
    this.entries.clear();
    this.bytes = 0;
  }
  // Files still loading have no size yet, so leave them alone.
  trim(keep) {
    for (const [key, entry] of this.entries) {
      if (this.bytes <= this.maxBytes) return;
      if (entry === keep || !entry.size) continue;
      this.entries.delete(key);
      this.bytes -= entry.size;
    }
  }
}
