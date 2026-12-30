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

/** Vowels and the like, as the three bands a mouth lets through: [first, second, third, how loud]. */
export const MOUTH = {o: [480, 880, 2500, 1], u: [340, 720, 2400, .8], a: [800, 1350, 2600, 1], e: [560, 1750, 2600, 1], i: [320, 2300, 3000, .8], n: [260, 1250, 2300, .4]};
/** Say something: parts are [breath 0..1, mouth at the start, mouth at the end, seconds, pitch at the start, pitch at the end]; pitch times o.pitch. */
function speak(ctx, out, t, parts, {pitch = 200, shake = 0, rough = .35, loud = 1} = {}) {
  const total = parts.reduce((a, p) => a + p[3], 0), voice = ctx.createOscillator(), air = noise(ctx), throat = ctx.createGain(), wind = ctx.createGain(), mouth = ctx.createGain(); voice.type = 'sawtooth'; throat.gain.setValueAtTime(0.0001, t); wind.gain.setValueAtTime(0.0001, t);
  const growl = ctx.createOscillator(), depth = ctx.createGain(); growl.type = 'square'; growl.frequency.value = pitch * .27; depth.gain.value = rough; growl.connect(depth); const gate = ctx.createGain(); gate.gain.value = 1 - rough / 2; depth.connect(gate.gain);      // the rasp in a goblin's throat
  if (shake) { const w = ctx.createOscillator(), k = ctx.createGain(); w.frequency.value = 11; k.gain.value = pitch * shake; w.connect(k); k.connect(voice.frequency); run(w, t, total + .1); }
  const bands = [0, 1, 2].map(i => { const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = [5, 9, 10][i]; g.gain.value = [1.5, 1.15, .5][i]; mouth.connect(f); f.connect(g); g.connect(out); return f; });
  voice.connect(gate); gate.connect(throat); throat.connect(mouth); air.connect(wind); wind.connect(mouth); let at = t;
  for (const [breath, a, b, long, high, low] of parts) {
    const A = MOUTH[a], B = MOUTH[b], end = at + long; voice.frequency.setValueAtTime(pitch * high, at); voice.frequency.linearRampToValueAtTime(pitch * low, end); bands.forEach((f, i) => { f.frequency.setValueAtTime(A[i], at); f.frequency.linearRampToValueAtTime(B[i], at + long * .8); });
    const h = breath * long * .45; wind.gain.linearRampToValueAtTime(.5 * breath * loud + .0001, at + h * .5); wind.gain.linearRampToValueAtTime(.03 * loud, at + h + .02); throat.gain.setValueAtTime(Math.max(.0001, breath ? .0001 : .5 * A[3] * loud), at + h * .6); throat.gain.linearRampToValueAtTime(.9 * Math.max(A[3], B[3]) * loud, at + h + .03); throat.gain.linearRampToValueAtTime((breath ? .02 : .6 * B[3]) * loud, end); at = end;
  }
  for (const g of [throat, wind]) g.gain.linearRampToValueAtTime(.0001, at + .05); for (const n of [voice, air, growl]) run(n, t, total + .08);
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
  crossbow: (c, o, t) => { SOUNDS.block(c, o, t); SOUNDS.bow(c, o, t + .01); },
  spell: (c, o, t) => [660, 990, 1320].forEach((f, i) => tone(c, o, t + i * .05, f, f * 1.02, .3, .2)),
  chuckle: (c, o, t, {pitch = 200}) => speak(c, o, t, [[.9, 'e', 'e', .15, 1, .92], [.9, 'e', 'e', .14, .95, .87], [.9, 'e', 'e', .14, .9, .82], [.9, 'e', 'a', .26, .86, .66]], {pitch: pitch * .8, rough: .6, loud: 2.6}),
  jeer: (c, o, t, {pitch = 200}) => speak(c, o, t, [[0, 'n', 'n', .06, 1.3, 1.3], [0, 'i', 'a', .24, 1.35, 1.3], [0, 'n', 'n', .06, 1.1, 1.1], [0, 'i', 'a', .32, 1.12, 1.02]], {pitch, rough: .45, loud: 1.5}),
  ohno: (c, o, t, {pitch = 200}) => speak(c, o, t, [[0, 'o', 'u', .22, 1.45, 1.7], [0, 'n', 'n', .08, 1.6, 1.75], [0, 'o', 'u', .48, 2.05, 1.35]], {pitch, shake: .09, rough: .15}),
  yelp: (c, o, t, {pitch = 200}) => speak(c, o, t, [[.2, 'a', 'e', .17, 1.9, 1.25]], {pitch, rough: .3, loud: 1.6}),
  groan: (c, o, t, {pitch = 200}) => speak(c, o, t, [[.2, 'a', 'o', .3, 1.4, 1], [0, 'o', 'u', .5, 1, .45]], {pitch, shake: .04, rough: .5, loud: 1.7}),
  oof: (c, o, t) => speak(c, o, t, [[.2, 'o', 'u', .2, 1.3, .85]], {pitch: 250, rough: .1, loud: 1.7}),
};
/** The speaker. It can only start once you have touched something: browsers insist. */
export function speaker(store = globalThis.localStorage) {
  let ctx = null, main = null, off = false; const KEY = 'code-characters.quiet', heard = []; try { off = store.getItem(KEY) === '1'; } catch { /* not kept */ }
  const wake = () => { if (!ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; ctx = new C(); main = ctx.createDynamicsCompressor(); main.threshold.value = -14; main.ratio.value = 6; const g = ctx.createGain(); g.gain.value = .5; main.connect(g); g.connect(ctx.destination); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
  return {
    heard, wake, get quiet() { return off; }, state: () => ctx?.state, rest() { ctx?.suspend().catch(() => {}); },
    mute(v = !off) { off = v; try { store.setItem(KEY, v ? '1' : '0'); } catch { /* until you leave */ } return off; },
    /** near: 1 is right here, 0 out of earshot; pan: -1 left to 1 right. */
    play(name, {near = 1, pan = 0, wait = 0, ...o} = {}) { heard.push(name); if (heard.length > 60) heard.shift(); if (off || !ctx || ctx.state !== 'running' || near < .02) return; const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = near; p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(main); SOUNDS[name](ctx, g, ctx.currentTime + .005 + wait, o); setTimeout(() => p.disconnect(), 2500 + wait * 1000); },
  };
}
