// Every sound is made here from noise and a few tones: no recordings, nothing to download.
// Each one is (ctx, out, t, o): it starts at t, plays into out; o.pitch is how high the voice is, o.power how hard the blow (0 to 1).
let hiss = null;
function noise(ctx) {
  if (!hiss || hiss.sampleRate !== ctx.sampleRate) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; } }
  const n = ctx.createBufferSource(); n.buffer = hiss; n.loop = true; return n;
}
const env = (ctx, out, t, points) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); for (const [at, v] of points) g.gain.linearRampToValueAtTime(Math.max(v, .0001), t + at); g.connect(out); return g; };
const run = (n, t, long, skip = 0) => { n.start(t, ...(skip ? [skip] : [])); n.stop(t + long); return n; };
function tone(ctx, out, t, from, to, long, loud, type = 'sine') { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long); o.connect(env(ctx, out, t, [[.004, loud], [long, 0]])); run(o, t, long + .02); }
function rush(ctx, out, t, type, from, to, q, points) { const n = noise(ctx), f = ctx.createBiquadFilter(), long = points.at(-1)[0]; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long); n.connect(f); f.connect(env(ctx, out, t, points)); run(n, t, long + .02, .1 + (t * 7.3) % .7); }
const ring = (ctx, out, t, base, long, loud) => [1, 1.51, 2.32, 2.93, 4.17, 5.43].forEach((r, i) => tone(ctx, out, t, base * r, base * r * .995, long / (1 + i * .45), loud / (1 + i * .5)));

/** Shapes of the mouth: where its three resonances lie, and how loud. */
export const MOUTH = {o: [500, 900, 2700, 1], u: [360, 780, 2500, .8], a: [820, 1350, 2800, 1], e: [580, 1850, 2800, 1], i: [330, 2400, 3200, .85], n: [270, 1300, 2500, .45], h: [560, 1700, 2800, 0]};
const FINE = 200;                                                      // steps a second
const smooth = (v, n) => v.map((_, i) => { let s = 0, w = 0; for (let k = -n; k <= n; k++) { const g = 1 + Math.cos(Math.PI * k / (n + 1)); s += g * v[Math.max(0, Math.min(v.length - 1, i + k))]; w += g; } return s / w; });
/** What a voice does over time, with nothing that jumps: pitch, the three resonances, how much voice, how much breath.
 *  parts are [breath 0..1, mouth at the start, mouth at the end, seconds, pitch at the start, pitch at the end]. A part with breath begins with an h. */
export function tracks(parts) {
  const out = {pitch: [], f: [[], [], []], voice: [], air: []}, add = (n, f) => { for (let i = 0; i < n; i++) f(i / Math.max(1, n - 1)); };
  for (const [breath, a, b, long, high, low] of parts) { const A = MOUTH[a], B = MOUTH[b], h = Math.min(.075, long * .4) * breath; add(Math.round(long * FINE), u => { const s = u * long, e = Math.min(1, u * 1.15), blow = s < h; out.pitch.push(high + (low - high) * u); out.f.forEach((f, i) => f.push(A[i] + (B[i] - A[i]) * e)); out.voice.push(blow ? .04 : A[3] + (B[3] - A[3]) * e); out.air.push(blow ? .5 : .015); }); }
  for (let i = 0; i < 12; i++) { out.pitch.push(out.pitch.at(-1)); out.pitch.unshift(out.pitch[0]); out.f.forEach(f => { f.push(f.at(-1)); f.unshift(f[0]); }); for (const l of [out.voice, out.air]) { l.push(0); l.unshift(0); } }      // it swells in and dies away
  return {pitch: smooth(out.pitch, 5), f: out.f.map(f => smooth(f, 6)), voice: smooth(out.voice, 4).map((v, i, l) => i === l.length - 1 || !i ? 0 : v), air: smooth(out.air, 3).map((v, i, l) => i === l.length - 1 || !i ? 0 : v)};
}
/** Say something. The whole sound of the throat goes through the mouth, one resonance after the other, so it keeps its body. */
function speak(ctx, out, t, parts, {pitch = 200, shake = 0, rough = .3, loud = 1, small = 1.12} = {}) {
  const k = tracks(parts), long = (k.pitch.length - 1) / FINE, curve = (param, v) => param.setValueCurveAtTime(Float32Array.from(v), t, long);
  const voice = ctx.createOscillator(), throat = ctx.createGain(), air = noise(ctx), wind = ctx.createGain(), dull = ctx.createBiquadFilter(); voice.type = 'sawtooth'; throat.gain.value = wind.gain.value = 0;
  curve(voice.frequency, k.pitch.map((p, i) => pitch * p * (1 + shake * Math.sin(i / FINE * 6.28 * 6)))); curve(throat.gain, k.voice.map(v => v * .5)); curve(wind.gain, k.air.map(v => v * (.5 + rough)));
  const waver = noise(ctx), slow = ctx.createBiquadFilter(), wide = ctx.createGain(); slow.type = 'lowpass'; slow.frequency.value = 12; wide.gain.value = pitch * rough * 2; waver.connect(slow); slow.connect(wide); wide.connect(voice.frequency);   // a rough throat never holds its note quite still
  dull.type = 'lowpass'; dull.frequency.value = 650; dull.Q.value = .3; voice.connect(dull); dull.connect(throat); let last = ctx.createGain(); throat.connect(last); air.connect(wind); wind.connect(last);
  k.f.forEach((f, i) => { const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.Q.value = [3.2, 5.5, 6][i]; b.gain.value = [13, 17, 15][i]; curve(b.frequency, f.map(v => v * small)); last.connect(b); last = b; });
  const top = ctx.createBiquadFilter(), level = ctx.createGain(); top.type = 'lowpass'; top.frequency.value = 6500; level.gain.value = .75 * loud; last.connect(top); top.connect(level); level.connect(out);
  run(voice, t, long); run(air, t, long, .3); run(waver, t, long, (pitch * .013) % .8);
}
export const SOUNDS = {
  swoosh: (c, o, t, {power = .3, pitch = 1}) => { const l = .2 + .1 * power; rush(c, o, t, 'bandpass', 500 * pitch, 1900 * pitch, 1.3, [[l * .5, 1.7 + 1.1 * power], [l, 0]]); },
  hit: (c, o, t, {power = .4}) => { tone(c, o, t, 190, 55, .16 + .08 * power, .8 + .3 * power); rush(c, o, t, 'lowpass', 2600, 300, .7, [[.003, .9], [.09, 0]]); },
  crit: (c, o, t) => { SOUNDS.hit(c, o, t, {power: 1}); tone(c, o, t, 90, 35, .4, .9); rush(c, o, t + .02, 'highpass', 3000, 1500, .7, [[.004, .4], [.2, 0]]); },
  clank: (c, o, t, {pitch = 1}) => { ring(c, o, t, 620 * pitch, .32, .3); rush(c, o, t, 'highpass', 4500, 3000, .7, [[.002, .5], [.03, 0]]); },
  block: (c, o, t) => { tone(c, o, t, 340, 170, .09, .8, 'triangle'); ring(c, o, t, 410, .16, .16); rush(c, o, t, 'bandpass', 1500, 800, 1.5, [[.002, .9], [.05, 0]]); },
  parry: (c, o, t) => { ring(c, o, t, 1050, .6, .22); SOUNDS.block(c, o, t); },
  wood: (c, o, t, {power = .4}) => { tone(c, o, t, 150, 70, .18, .9, 'triangle'); for (let i = 0; i < 4; i++) rush(c, o, t + i * .035, 'bandpass', 1800 - i * 300, 700, 2.5, [[.002, .8 - i * .15 + .2 * power], [.05, 0]]); },
  crash: (c, o, t) => { for (let i = 0; i < 9; i++) SOUNDS.wood(c, o, t + i * i * .013, {power: 1}); rush(c, o, t, 'lowpass', 1400, 90, .7, [[.05, .9], [1.1, 0]]); },
  kick: (c, o, t) => { tone(c, o, t, 130, 48, .18, 1); rush(c, o, t, 'lowpass', 1200, 200, .7, [[.003, .7], [.07, 0]]); },
  bow: (c, o, t) => { tone(c, o, t, 310, 120, .16, .6, 'triangle'); rush(c, o, t, 'bandpass', 2600, 900, 1.2, [[.02, .6], [.18, 0]]); },
  draw: (c, o, t) => { for (let i = 0; i < 7; i++) rush(c, o, t + i * .07 + (i % 3) * .012, 'bandpass', 700 + i * 90, 500 + i * 80, 7, [[.004, .5], [.035, 0]]); },
  crossbow: (c, o, t) => { SOUNDS.block(c, o, t); SOUNDS.bow(c, o, t + .01); },
  spell: (c, o, t) => [660, 990, 1320].forEach((f, i) => tone(c, o, t + i * .05, f, f * 1.02, .3, .2)),
  chuckle: (c, o, t, {pitch = 200}) => speak(c, o, t, [[1, 'h', 'e', .17, 1, .95], [1, 'e', 'e', .16, .97, .9], [1, 'e', 'e', .16, .92, .85], [1, 'e', 'a', .3, .88, .68]], {pitch: pitch * .85, rough: .4}),
  jeer: (c, o, t, {pitch = 200}) => speak(c, o, t, [[0, 'n', 'i', .1, 1.2, 1.3], [0, 'i', 'a', .26, 1.32, 1.28], [0, 'n', 'i', .1, 1.05, 1.08], [0, 'i', 'a', .36, 1.1, .98]], {pitch}),
  ohno: (c, o, t, {pitch = 200}) => speak(c, o, t, [[0, 'o', 'u', .26, 1.15, 1.35], [0, 'n', 'n', .1, 1.35, 1.45], [0, 'o', 'o', .26, 1.7, 1.6], [0, 'o', 'u', .3, 1.6, 1.15]], {pitch, shake: .03, rough: .2}),
  yelp: (c, o, t, {pitch = 200}) => speak(c, o, t, [[.3, 'a', 'e', .2, 1.75, 1.2]], {pitch, rough: .25}),
  groan: (c, o, t, {pitch = 200}) => speak(c, o, t, [[.3, 'a', 'o', .32, 1.25, .95], [0, 'o', 'u', .5, .95, .5]], {pitch, rough: .45}),
  oof: (c, o, t) => speak(c, o, t, [[.3, 'o', 'u', .22, 1.2, .85]], {pitch: 250, rough: .15, small: 1.05}),
  step: (c, o, t, {pitch = 1}) => { tone(c, o, t, 120 * pitch, 60 * pitch, .06, .10); rush(c, o, t, 'lowpass', 900 * pitch, 260, .5, [[.006, .11], [.07, 0]]); rush(c, o, t + .012, 'bandpass', 2600 * pitch, 1700, .8, [[.012, .035], [.06, 0]]); },
};
/** The speaker. It can only start once you have touched something: browsers insist. */
export function speaker(store = globalThis.localStorage) {
  let ctx = null, main = null, off = false; const KEY = 'code-characters.quiet', heard = []; try { off = store.getItem(KEY) === '1'; } catch { /* not kept */ }
  const wake = () => { if (!ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; ctx = new C(); main = ctx.createDynamicsCompressor(); main.threshold.value = -14; main.ratio.value = 6; const g = ctx.createGain(); g.gain.value = .5; main.connect(g); g.connect(ctx.destination); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
  return {
    heard, wake, get quiet() { return off; }, state: () => ctx?.state, rest() { ctx?.suspend().catch(() => {}); },
    mute(v = !off) { off = v; try { store.setItem(KEY, v ? '1' : '0'); } catch { /* until you leave */ } return off; },
    /** near: 1 is right here, 0 out of earshot; pan: -1 left to 1 right. */
    play(name, {near = 1, pan = 0, wait = 0, ...o} = {}) { heard.push(name); if (heard.length > 200) heard.shift(); if (off || !ctx || ctx.state !== 'running' || near < .02) return; const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = near; p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(main); SOUNDS[name](ctx, g, ctx.currentTime + .005 + wait, o); setTimeout(() => p.disconnect(), 2500 + wait * 1000); },
  };
}
