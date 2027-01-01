import test from 'node:test'; import assert from 'node:assert/strict'; import {tracks, SOUNDS, speaker} from '../viewer/sound.mjs';
test('a voice never jumps: every step from one sound to the next is small', () => {
  const k = tracks([[0, 'o', 'u', .26, 1.15, 1.35], [0, 'n', 'n', .1, 1.35, 1.45], [1, 'o', 'u', .5, 1.7, 1.15]]), most = l => Math.max(...l.slice(1).map((v, i) => Math.abs(v - l[i])));
  assert.ok(most(k.voice) < .25, 'voice ' + most(k.voice)); assert.ok(most(k.air) < .2, 'air ' + most(k.air)); assert.ok(most(k.pitch) < .06, 'pitch ' + most(k.pitch)); for (const f of k.f) assert.ok(most(f) < 160, 'mouth ' + most(f));
  for (const l of [k.voice, k.air]) { assert.equal(l[0], 0); assert.equal(l.at(-1), 0); }
});

// A recording stand-in for the Web Audio context: every call that sets a time or a value is written to log as [node.param, what, ...args].
function makeCtx(rate = 100) {
  const log = [], made = [], count = {};
  const param = id => ({
    set value(v) { log.push([id, 'value', v]); },
    setValueAtTime: (v, t) => log.push([id, 'set', v, t]),
    linearRampToValueAtTime: (v, t) => log.push([id, 'lin', v, t]),
    exponentialRampToValueAtTime: (v, t) => log.push([id, 'exp', v, t]),
    setValueCurveAtTime: (a, t, d) => log.push([id, 'curve', Array.from(a), t, d]),
  });
  const node = kind => {
    const id = kind + (count[kind] = (count[kind] ?? -1) + 1);
    const n = {id, connect() {}, disconnect() {}, start: (...a) => log.push([id, 'start', ...a]), stop: (...a) => log.push([id, 'stop', ...a])};
    for (const p of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio']) n[p] = param(id + '.' + p);
    made.push(n); return n;
  };
  return {
    log, made, sampleRate: rate, currentTime: 0, state: 'running', destination: {},
    createBuffer: (ch, len, sr) => { const data = new Float32Array(len); return {sampleRate: sr, length: len, getChannelData: () => data}; },
    createBufferSource: () => node('src'), createGain: () => node('gain'), createOscillator: () => node('osc'), createBiquadFilter: () => node('filter'),
    createDynamicsCompressor: () => node('comp'), createStereoPanner: () => node('pan'),
    resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
  };
}
const close = (a, b, m = '', tol = 1e-6) => {
  if (Array.isArray(b)) { assert.equal(a?.length, b.length, m + ' length of ' + JSON.stringify(a)); b.forEach((x, i) => close(a[i], x, m, tol)); }
  else if (typeof b === 'number') assert.ok(Math.abs(a - b) < tol, `${m}: got ${a}, wanted ${b}`);
  else assert.equal(a, b, m);
};
const rows = (c, id, op) => c.log.filter(r => r[0] === id && (!op || r[1] === op));
const plain = c => c.log.filter(r => r[1] !== 'value');
const play = (name, t = 1, o = {}, rate) => { const c = makeCtx(rate); SOUNDS[name](c, {}, t, o); return c; };

test('the noise buffer is kept for one sample rate and rebuilt for another', () => {
  const buf = c => c.made.find(n => n.id === 'src0').buffer;
  const a = play('kick', 1, {}, 100), b = play('kick', 1, {}, 100), d = play('kick', 1, {}, 200);
  assert.equal(buf(a), buf(b), 'same rate, same buffer');
  assert.notEqual(buf(b), buf(d)); assert.equal(buf(d).sampleRate, 200); assert.equal(buf(d).length, 200);
  assert.equal(play('kick', 1, {}, 100).made.find(n => n.id === 'src0').buffer.sampleRate, 100);
});

test('a kick is a falling tone and a falling rush, with each time counted from its start', () => {
  close(plain(play('kick', 1)), [
    ['osc0.frequency', 'set', 130, 1], ['osc0.frequency', 'exp', 48, 1.18],
    ['gain0.gain', 'set', .0001, 1], ['gain0.gain', 'lin', 1, 1.004], ['gain0.gain', 'lin', .0001, 1.18],
    ['osc0', 'start', 1], ['osc0', 'stop', 1.2],
    ['filter0.frequency', 'set', 1200, 1], ['filter0.frequency', 'exp', 200, 1.07],
    ['gain1.gain', 'set', .0001, 1], ['gain1.gain', 'lin', .7, 1.003], ['gain1.gain', 'lin', .0001, 1.07],
    ['src0', 'start', 1, .1 + 7.3 % .7], ['src0', 'stop', 1.09],
  ]);
  close(rows(play('kick', 2), 'src0', 'start')[0], ['src0', 'start', 2, .1 + (2 * 7.3) % .7], 'the noise starts somewhere else in the hiss');
});

test('a swoosh lasts longer and is louder the harder the blow', () => {
  close(plain(play('swoosh', 1, {power: .5, pitch: 2})), [
    ['filter0.frequency', 'set', 1000, 1], ['filter0.frequency', 'exp', 3800, 1.25],
    ['gain0.gain', 'set', .0001, 1], ['gain0.gain', 'lin', 2.25, 1.125], ['gain0.gain', 'lin', .0001, 1.25],
    ['src0', 'start', 1, .1 + 7.3 % .7], ['src0', 'stop', 1.27],
  ]);
});

test('a hit thud is longer and louder the harder the blow', () => {
  close(plain(play('hit', 1, {power: .5})).slice(0, 7), [
    ['osc0.frequency', 'set', 190, 1], ['osc0.frequency', 'exp', 55, 1.2],
    ['gain0.gain', 'set', .0001, 1], ['gain0.gain', 'lin', .95, 1.004], ['gain0.gain', 'lin', .0001, 1.2],
    ['osc0', 'start', 1], ['osc0', 'stop', 1.22],
  ]);
});

test('a crit adds its high rush a little after the blow', () => {
  const c = play('crit', 1);
  close(rows(c, 'filter1.frequency', 'set')[0], ['filter1.frequency', 'set', 3000, 1.02]);
  close(rows(c, 'filter1.frequency', 'exp')[0], ['filter1.frequency', 'exp', 1500, 1.22]);
  close(rows(c, 'src1', 'start')[0], ['src1', 'start', 1.02, .1 + (1.02 * 7.3) % .7]);
});

test('a clank rings six partials, each shorter and quieter than the last', () => {
  const c = play('clank', 1);
  [1, 1.51, 2.32, 2.93, 4.17, 5.43].forEach((r, i) => {
    const long = .32 / (1 + i * .45), loud = .3 / (1 + i * .5), f = 620 * r;
    close(rows(c, `osc${i}.frequency`, 'set')[0], [`osc${i}.frequency`, 'set', f, 1], 'start pitch ' + i);
    close(rows(c, `osc${i}.frequency`, 'exp')[0], [`osc${i}.frequency`, 'exp', f * .995, 1 + long], 'end pitch ' + i);
    close(rows(c, `gain${i}.gain`, 'lin')[0], [`gain${i}.gain`, 'lin', loud, 1.004], 'loudness ' + i);
    close(rows(c, `gain${i}.gain`, 'lin')[1], [`gain${i}.gain`, 'lin', .0001, 1 + long], 'fade ' + i);
    close(rows(c, `osc${i}`, 'stop')[0], [`osc${i}`, 'stop', 1 + long + .02], 'stop ' + i);
  });
});

test('a crossbow is the block and then the bow a hundredth of a second later', () => {
  const c = play('crossbow', 1);
  close(rows(c, 'osc0.frequency', 'set')[0], ['osc0.frequency', 'set', 340, 1]);
  close(rows(c, 'osc7.frequency', 'set')[0], ['osc7.frequency', 'set', 310, 1.01]);
  close(rows(c, 'osc7', 'start')[0], ['osc7', 'start', 1.01]);
});

test('a spell is three rising tones, each fifty milliseconds after the one before', () => {
  const c = play('spell', 1);
  [660, 990, 1320].forEach((f, i) => {
    const t = 1 + i * .05;
    close(rows(c, `osc${i}.frequency`, 'set')[0], [`osc${i}.frequency`, 'set', f, t]);
    close(rows(c, `osc${i}.frequency`, 'exp')[0], [`osc${i}.frequency`, 'exp', f * 1.02, t + .3]);
    close(rows(c, `osc${i}`, 'start')[0], [`osc${i}`, 'start', t]);
  });
});

test('a step has its second, higher rush twelve milliseconds after the thud', () => {
  const c = play('step', 1, {pitch: 1});
  close(rows(c, 'filter0.frequency', 'set')[0], ['filter0.frequency', 'set', 900, 1]);
  close(rows(c, 'filter1.frequency', 'set')[0], ['filter1.frequency', 'set', 2600, 1.012]);
  close(rows(c, 'filter1.frequency', 'exp')[0], ['filter1.frequency', 'exp', 1700, 1.072]);
  close(rows(c, 'src1', 'start')[0], ['src1', 'start', 1.012, .1 + (1.012 * 7.3) % .7]);
});

test('smoothing uses the whole window, so a straight rise stays exactly straight', () => {
  const k = tracks([[0, 'o', 'o', 1, 1, 2]]);
  close(k.pitch[112], 1 + 100 / 199, 'pitch', 1e-9); close(k.pitch[90], 1 + 78 / 199, 'pitch', 1e-9);
});

test('a voice really is heard in the middle and only silent at the ends', () => {
  const k = tracks([[0, 'o', 'u', .26, 1, 1]]);
  assert.ok(Math.max(...k.voice) > .5, 'voice ' + Math.max(...k.voice)); assert.ok(Math.max(...k.air) > .01, 'air ' + Math.max(...k.air));
  assert.equal(k.voice[0], 0); assert.equal(k.voice.at(-1), 0); assert.equal(k.air[0], 0); assert.equal(k.air.at(-1), 0);
});

test('speech lasts the length of its curves, counted in steps of 1/200 second', () => {
  const c = play('oof', 1); // one part of .22 s: 44 steps and 12 more at each end
  const curve = rows(c, 'osc0.frequency', 'curve')[0];
  assert.equal(curve[2].length, 68); close(curve[3], 1); close(curve[4], 67 / 200, 'curve length');
  close(rows(c, 'osc0', 'stop')[0], ['osc0', 'stop', 1 + 67 / 200]);
  close(rows(c, 'src0', 'start')[0], ['src0', 'start', 1, .3]); close(rows(c, 'src0', 'stop')[0], ['src0', 'stop', 1 + 67 / 200]);
  close(rows(c, 'src1', 'start')[0], ['src1', 'start', 1, (250 * .013) % .8]);
});

test('a shaking voice swings the pitch both ways around its note, and the breath follows the rough throat', () => {
  const parts = [[0, 'o', 'u', .26, 1.15, 1.35], [0, 'n', 'n', .1, 1.35, 1.45], [0, 'o', 'o', .26, 1.7, 1.6], [0, 'o', 'u', .3, 1.6, 1.15]], k = tracks(parts);
  const c = play('ohno', 1, {pitch: 200});
  const got = rows(c, 'osc0.frequency', 'curve')[0][2], wind = rows(c, 'gain1.gain', 'curve')[0][2];
  assert.equal(got.length, k.pitch.length);
  k.pitch.forEach((p, i) => assert.ok(Math.abs(got[i] - 200 * p * (1 + .03 * Math.sin(i / 200 * 6.28 * 6))) < .01, `step ${i}: ${got[i]}`));
  k.air.forEach((a, i) => assert.ok(Math.abs(wind[i] - a * (.5 + .2)) < 1e-6, `breath ${i}: ${wind[i]}`));
});

// The speaker, with a stand-in AudioContext.
function withAudio(state, fn) {
  const made = [], prev = globalThis.AudioContext, timer = globalThis.setTimeout;
  globalThis.AudioContext = class { constructor() { Object.assign(this, makeCtx()); this.state = state; this.resumed = 0; this.resume = () => { this.resumed++; return Promise.resolve(); }; made.push(this); } };
  globalThis.setTimeout = () => 0;
  try { return fn(made); } finally { globalThis.AudioContext = prev; globalThis.setTimeout = timer; }
}
const store = v => ({getItem: () => v, setItem() {}});

test('the speaker starts quiet only when it was left quiet', () => {
  assert.equal(speaker(store('1')).quiet, true); assert.equal(speaker(store('0')).quiet, false); assert.equal(speaker(store(null)).quiet, false);
});

test('waking the speaker resumes a context that is not running, and leaves a running one alone', () => {
  withAudio('suspended', made => { const s = speaker(store(null)); s.wake(); assert.equal(made[0].resumed, 1); });
  withAudio('running', made => { const s = speaker(store(null)); s.wake(); assert.equal(made[0].resumed, 0); });
});

test('a sound is made only while the context is running', () => {
  const starts = made => made[0].log.filter(r => r[0].startsWith('osc') && r[1] === 'start');
  withAudio('running', made => { const s = speaker(store(null)); s.wake(); s.play('kick', {wait: .5}); assert.ok(starts(made).length > 0, 'it played'); close(starts(made)[0], ['osc0', 'start', .505]); assert.deepEqual(s.heard, ['kick']); });
  withAudio('suspended', made => { const s = speaker(store(null)); s.wake(); s.play('kick'); assert.equal(starts(made).length, 0, 'nothing played'); assert.deepEqual(s.heard, ['kick']); });
});
