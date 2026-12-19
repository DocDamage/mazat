import assert from "node:assert/strict";
import test from "node:test";
import { finiteRange, numericRecord } from "../src/schema/numeric.js";
import { assetIds, assetStore, attach } from "../src/state/assets.js";
import { ByteCache } from "../src/state/byte-cache.js";
import { History, cloneShared, sharedBytes } from "../src/state/history.js";

test("numeric settings reject unknown, missing-type and out-of-range values", () => {
  const fields = { x: { min: 0, max: 1, default: 0.5 } };
  assert.deepEqual(numericRecord(undefined, fields), { x: 0.5 });
  assert.deepEqual(numericRecord({ x: 0 }, fields), { x: 0 });
  for (const bad of [{ bad: 1 }, { x: NaN }, { x: 2 }, { x: "1" }, [], "x"])
    assert.throws(() => numericRecord(bad, fields));
  assert.throws(() => finiteRange(Infinity, 0, 1, "x"));
});

test("undo and redo keep independent states and share large strings", () => {
  const source = "a".repeat(100000);
  const h = new History(2);
  const first = { v: 1, source, list: { a: [1] } };
  h.commit(first);
  first.list.a.push(2);
  const second = { v: 2, source };
  const back = h.undo(second);
  assert.deepEqual(back, { v: 1, source, list: { a: [1] } });
  assert.deepEqual(h.redo(back), second);
  assert.equal(sharedBytes([back, second, cloneShared(second)]), source.length);
  const empty = new History();
  assert.equal(empty.undo(second), second);
  assert.equal(empty.redo(second), second);
  assert.throws(() => new History(0));
});

test("history drops its oldest steps at either limit and a new edit ends redo", () => {
  const h = new History(3);
  for (let v = 0; v < 5; v++) h.commit({ v });
  assert.deepEqual(h.past.map((s) => s.v), [2, 3, 4]);
  h.undo({ v: 5 });
  h.commit({ v: 6 });
  assert.equal(h.future.length, 0);
  const small = new History(45, 25000);
  for (const c of "abcd") small.commit({ c, png: c.repeat(10000) });
  assert.deepEqual(small.past.map((s) => s.c), ["c", "d"]);
  // A single state over the budget can still be undone.
  small.commit({ c: "e", png: "e".repeat(90000) });
  assert.deepEqual(small.past.map((s) => s.c), ["e"]);
});

test("the file cache stays under its byte limit and drops the oldest use", async () => {
  const loads = [];
  const cache = new ByteCache(100, async (key) => {
    loads.push(key);
    if (key === "bad") throw Error("missing");
    return new Uint8Array(key === "big" ? 500 : 40);
  });
  await cache.get("a");
  await cache.get("b");
  await cache.get("a");
  await cache.get("c");
  assert.deepEqual([...cache.entries.keys()], ["a", "c"]);
  assert.equal(cache.bytes, 80);
  // Parallel requests share one load, and a failure can be tried again.
  await Promise.all([cache.get("d"), cache.get("d")]);
  assert.equal(loads.filter((k) => k === "d").length, 1);
  for (let i = 0; i < 2; i++) await assert.rejects(cache.get("bad"));
  assert.equal(loads.filter((k) => k === "bad").length, 2);
  // One file over the limit is still returned, and leaves with the next.
  assert.equal((await cache.get("big")).length, 500);
  await cache.get("a");
  assert.ok(cache.bytes <= 100);
  // Clearing drops a file that is still loading, and the next request loads it again.
  const early = cache.get("e");
  cache.clear();
  await early;
  assert.equal(cache.bytes, 0);
  assert.equal(cache.entries.size, 0);
  await cache.get("e");
  assert.equal(loads.filter((k) => k === "e").length, 2);
});

test("drafts store large strings once and restore the same project", async () => {
  let hashed = 0;
  const { createHash } = await import("node:crypto");
  const store = assetStore(async (text) => {
    hashed++;
    return createHash("sha256").update(text).digest("hex");
  });
  const source = "m".repeat(200000);
  const recipe = { name: "A", source, textures: { 0: source, 1: "small" }, values: {} };
  const { draft, assets } = await store.detach(recipe);
  assert.equal(assets.size, 1);
  assert.ok(JSON.stringify(draft).length < 400);
  assert.deepEqual([...assetIds(draft)], [...assets.keys()]);
  assert.deepEqual(attach(draft, assets), recipe);
  assert.equal(recipe.source, source);
  const before = hashed;
  await store.detach({ ...recipe, name: "B" });
  assert.equal(hashed, before, "unchanged models are not hashed again");
  assert.throws(() => attach(draft, new Map()));
});
