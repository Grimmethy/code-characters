import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as A from '../viewer/arena.mjs';

const w = await A.rules(readFileSync(new URL('../viewer/arena.wasm', import.meta.url)));
const maps = [8, 14, 30].flatMap(size => [1, 2, 3].map(seed => ({size, seed})));

test('stored settings are made sensible', () => {
  assert.deepEqual(A.tidy(null), A.USUAL); assert.deepEqual(A.tidy({size: 'x', hills: NaN, seed: -4}), A.USUAL);
  const t = A.tidy({size: 99.4, hills: -1, bare: 2, trees: .1, seed: 7}); assert.deepEqual(t, {size: 30, hills: 0, bare: 1, trees: .1, seed: 7});
});
test('the page and the rules agree on the shape of a tile', () => {
  for (const o of maps) {
    const m = w.make({...A.USUAL, ...o}); assert.equal(m.tiles.length, 3 * o.size * (o.size + 1) + 1);
    for (const t of m.tiles.slice(0, 200)) { assert.ok(Math.abs(w.ground(t.x, t.z) - t.y) < 1e-5); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; assert.ok(Math.abs(w.ground(t.x + .999 * Math.cos(a), t.z + .999 * Math.sin(a)) - t.corners[i]) < .01, 'a corner is somewhere else'); } }
  }
});
test('the ground is whole: every side is shared by two triangles, and it lies where people walk', () => {
  const m = w.make({...A.USUAL, size: 9}), g = A.land(m), sides = new Map(), level = new Map();
  let last = -1e9, n = 0; for (const v of [...new Set(g)].sort((a, b) => a - b)) { if (v - last > 1e-4) n++; level.set(v, n); last = v; }      // numbers this close are the same place
  const k = i => [0, 1, 2].map(j => level.get(g[i * 5 + j])).join();
  assert.equal(g.length % 15, 0); assert.ok(g.every(Number.isFinite)); const inside = m.tiles.length * 18;
  for (let t = 0; t < inside; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const s = [k(t + a), k(t + b)].sort().join(' '); sides.set(s, (sides.get(s) || 0) + 1); }
  const open = [...sides.values()].filter(n => n !== 2); assert.ok(open.every(n => n === 1)); assert.equal(open.length, 6 * (2 * 9 + 1));      // only the outside of the wall is open, and the skirt hangs there
  assert.equal((g.length / 5 - inside - 6) / 6, open.length);
});
test('one house, one hovel, a rock on every wall tile, a post on every fence tile, all on the ground', () => {
  for (const o of maps) {
    const m = w.make({...A.USUAL, ...o}), s = A.stand(m, w.ground), n = k => s[k].length / 7, count = f => m.tiles.filter(f).length;
    assert.equal(n('house'), 1); for (const k of A.MODELS.filter(k => k.startsWith('hovel'))) assert.equal(n(k), 1); assert.equal(A.solids(m).length - A.solids(m, false).length, 1); assert.equal(n('scarecrow'), 1); assert.equal(n('rock-1') + n('rock-2') + n('rock-3'), 6 * o.size); assert.equal(n('post'), count(t => t.thing === A.FENCE)); assert.equal(n('rail'), m.rails.length);
    assert.equal(n('tree-1') + n('tree-2') + n('pine'), count(t => t.thing === A.TREE));
    for (const k of ['tuft', 'flower', 'mushroom', 'rail']) for (let i = 0; i < s[k].length; i += 7) assert.ok(Math.abs(s[k][i + 1] - w.ground(s[k][i], s[k][i + 2])) < 1e-6);
    assert.deepEqual(A.stand(m, w.ground), s);
  }
});
test('from the hovel to the farm and never through the wall', () => {
  for (const o of maps) {
    const m = w.make({...A.USUAL, ...o}); assert.ok(Math.hypot(...m.door) > 1.5 * (o.size - 3) - 1.5); let p = [...m.door], n = 0;
    while (Math.hypot(...p) > .2 && n++ < 3000) { const v = w.way(...p, 0, 0), d = Math.hypot(v[0] - p[0], v[1] - p[1]) || 1, s = Math.min(.06, d); p = w.walk(...p, p[0] + (v[0] - p[0]) / d * s, p[1] + (v[1] - p[1]) / d * s); } assert.ok(n < 3000, 'stuck');
    for (let a = 0; a < 6.28; a += .3) { const q = w.walk(0, 0, Math.sin(a) * 200, Math.cos(a) * 200); assert.ok(Math.hypot(...q) < Math.sqrt(3) * o.size); }
  }
});
test('the heights for shadows are the heights of the ground', () => {
  const m = w.make(A.USUAL), h = A.heights(m, w.ground); assert.equal(h.data.length, h.n * h.n);
  for (const [i, j] of [[50, 60], [120, 130], [200, 90]]) assert.ok(Math.abs(h.data[j * h.n + i] - w.ground(i * h.step - h.half, j * h.step - h.half)) < 1e-6);
});
test('the camera stops before something big, looks over it, and is free otherwise', () => {
  const list = [[5, 0, 1, 2]]; assert.ok(Math.abs(A.clear(list, [0, 1, 0], [10, 1, 0]) - .4) < 1e-9); assert.equal(A.clear(list, [0, 3, 0], [10, 3, 0]), 1); assert.equal(A.clear(list, [0, 1, 0], [3, 1, 0]), 1); assert.equal(A.clear(list, [0, 1, 0], [-10, 1, 0]), 1); assert.equal(A.clear(list, [0, 1, 2], [10, 1, 2]), 1);
});
