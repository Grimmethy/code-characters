import test from 'node:test'; import assert from 'node:assert/strict'; import {tracks} from '../viewer/sound.mjs';
test('a voice never jumps: every step from one sound to the next is small', () => {
  const k = tracks([[0, 'o', 'u', .26, 1.15, 1.35], [0, 'n', 'n', .1, 1.35, 1.45], [1, 'o', 'u', .5, 1.7, 1.15]]), most = l => Math.max(...l.slice(1).map((v, i) => Math.abs(v - l[i])));
  assert.ok(most(k.voice) < .25, 'voice ' + most(k.voice)); assert.ok(most(k.air) < .2, 'air ' + most(k.air)); assert.ok(most(k.pitch) < .06, 'pitch ' + most(k.pitch)); for (const f of k.f) assert.ok(most(f) < 160, 'mouth ' + most(f));
  for (const l of [k.voice, k.air]) { assert.equal(l[0], 0); assert.equal(l.at(-1), 0); }
});
