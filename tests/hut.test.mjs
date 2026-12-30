import test from 'node:test';
import assert from 'node:assert/strict';
import {PIECES, HUT, off, raise, batter, loose, tumble} from '../viewer/hut.mjs';
test('it comes apart bit by bit, the last piece with the last point', () => {
  assert.equal(off(HUT.hp), 0); assert.equal(off(1), PIECES - 1); assert.equal(off(0), PIECES); let was = 0; for (let hp = HUT.hp; hp >= 0; hp--) { assert.ok(off(hp) >= was); was = off(hp); }
});
test('every piece comes loose exactly once, however hard the blows', () => {
  for (const n of [1, 2, 5, 13, 99]) { const h = raise(0, 0, 0), all = []; for (let i = 0; i < 40; i++) all.push(...batter(h, n)); assert.deepEqual(all, [...Array(PIECES).keys()]); assert.equal(h.hp, 0); }
});
test('a loose piece flies outwards, lands on the ground, lies there and is gone', () => {
  const b = loose(0, [0, 1.2, 0], Math.PI / 2, () => .5); let high = 0, low = 9; for (let t = 0; t < 2.5; t += .05) { tumble(b, .05, .1); high = Math.max(high, b.at[1]); low = Math.min(low, b.at[1]); }
  assert.ok(high > 1.3 && low > .3); assert.ok(b.at[0] > .8 && Math.abs(b.at[2]) < 1e-9); assert.ok(b.rest > 0 && !b.gone); for (let t = 0; t < 9; t += .05) tumble(b, .05, .1); assert.ok(b.gone);
});
