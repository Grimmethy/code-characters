import test from 'node:test';
import assert from 'node:assert/strict';
import {KINDS, WIDE, WORST, pull, tired, spread, unsettle, might, scatter, bend, beside, lean, REST, FAR} from '../viewer/aim.mjs';
import {WEAPONS} from '../viewer/shop.mjs';
const plain = {dex: 10, str: 10}, bow = KINDS.shortbow, cross = KINDS['light crossbow'];

test('everything the shop sells that flies has its aim', () => { for (const w of Object.values(WEAPONS)) if (w.shot) { assert.ok(KINDS[w.name.toLowerCase()], w.name); assert.equal(!!KINDS[w.name.toLowerCase()].load, w.loading, w.name); } });
test('a bow tightens as it is drawn, stays, then tires', () => {
  const at = t => spread(bow, t, 0, plain); assert.equal(at(0), WIDE); for (let t = 0; t < bow.draw - .05; t += .05) assert.ok(at(t + .05) < at(t));
  assert.ok(Math.abs(at(bow.draw) - bow.best) < 1e-9); assert.equal(at(tired(bow, plain)), at(bow.draw)); assert.ok(at(tired(bow, plain) + 1) > at(bow.draw) * 2); assert.ok(at(99) <= WORST);
});
test('a crossbow can be held for ever', () => assert.equal(spread(cross, 60, 0, plain), spread(cross, cross.draw, 0, plain)));
test('the nimble aim finer, the strong hold longer', () => { assert.ok(spread(bow, 1, 0, {dex: 16, str: 10}) < spread(bow, 1, 0, plain)); assert.ok(tired(bow, {dex: 10, str: 16}) > tired(bow, plain)); assert.ok(tired(KINDS.longbow, {dex: 10, str: 1}) > KINDS.longbow.draw); });
test('moving and turning widen it, the more the faster, and it settles', () => {
  const run = (k, go, turn, n, from = 0, s = plain) => { let v = from; for (let i = 0; i < n; i++) v = unsettle(k, v, go, turn, .02, s); return v; };
  assert.ok(run(bow, .4, 0, 40) > .01); assert.ok(run(bow, .8, 0, 40) > run(bow, .4, 0, 40)); assert.ok(run(bow, 0, 2, 40) > run(bow, 0, 1, 40)); assert.ok(run(bow, 9, 9, 400) <= .14);
  assert.ok(run(bow, 0, 0, 100, .1) < .002); assert.ok(run(cross, 0, 0, 15, .1) < run(bow, 0, 0, 15, .1)); assert.ok(run(bow, 0, 0, 15, .1, {dex: 16, str: 10}) < run(bow, 0, 0, 15, .1));
});
test('a weak draw is a weak shot', () => { assert.equal(might(bow, 0), -.5); assert.equal(might(bow, bow.draw), 1); assert.equal(might(bow, 9), 1); assert.equal(pull(bow, bow.draw / 2), .5); });
test('every shot falls inside the circle, and they spread all round it', () => {
  let left = 0, up = 0; for (let i = 0; i < 2000; i++) { const [a, b] = scatter(.05); assert.ok(Math.hypot(a, b) <= .05); left += a < 0; up += b > 0; } assert.ok(left > 800 && left < 1200 && up > 800 && up < 1200);
});
test('bending a direction turns it by that angle', () => { const d = [.6, 0, .8], angle = (a, b) => Math.acos(Math.min(1, a.reduce((n, v, i) => n + v * b[i], 0))); for (const [a, u] of [[.05, 0], [0, .05], [-.03, .04]]) assert.ok(Math.abs(angle(d, bend(d, a, u)) - Math.hypot(a, u)) < .001); });
test('how far along and how far beside', () => { const [a, b] = beside([0, 0, 0], [0, 0, 1], [.3, .4, 7]); assert.ok(Math.abs(a - 7) < 1e-9 && Math.abs(b - .5) < 1e-9); });
test('the thumb: still in the middle, faster further out, never past full speed', () => {
  assert.deepEqual(lean(0, 0), [0, 0]); assert.deepEqual(lean(REST, 0), [0, 0]); const v = [15, 25, 40, FAR].map(x => lean(x, 0)[0]); for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1]);
  assert.ok(v[0] < .1); assert.equal(v.at(-1), 1); assert.ok(Math.abs(Math.hypot(...lean(-300, 400)) - 1) < 1e-9); assert.ok(lean(-300, 400)[0] < 0);
});
test('bend adds the aside angle to the heading and the up angle to the height', () => {
  const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 1e-9), s = Math.sin(.05), c = Math.cos(.05);
  assert.ok(near(bend([0, 0, 1], .05, 0), [s, 0, c]));
  assert.ok(near(bend([0, 0, 1], 0, .05), [0, s, c]));
  assert.ok(near(bend([0, 0, 1], .05, .05), [s * c, s, c * c]));
});
test('beside sums the three products along the line, and a point on the line lies beside it by nothing', () => {
  const [a, b] = beside([0, 0, 0], [.6, .48, .64], [1, 2, 3]); assert.ok(Math.abs(a - 3.48) < 1e-9);
  const [a2, b2] = beside([0, 0, 0], [.6, .48, .64], [1.2, .96, 1.28]); assert.ok(Math.abs(a2 - 2) < 1e-9 && Math.abs(b2) < 1e-9);
  const [a3, b3] = beside([0, 0, 0], [.6, .8, 0], [.8, -.6, 0]); assert.ok(Math.abs(a3) < 1e-9 && Math.abs(b3 - 1) < 1e-9);
});
test('a thumb inside the rest radius returns exactly zero in both directions, and past it moves', () => {
  assert.deepStrictEqual(lean(-REST, 0), [0, 0]); assert.deepStrictEqual(lean(0, -REST), [0, 0]); assert.deepStrictEqual(lean(REST - 1, 0), [0, 0]);
  assert.ok(lean(REST + 1, 0)[0] > 0);
});
