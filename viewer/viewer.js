// Shows a character made by code_characters and lets you drive it. No libraries: it reads the .glb files itself.
import {casting, struck, MANA, channel, attack, die, shout, words, mod, sweet, power, force, touches, guarded, facing, stored, sight, breathe, parried, FULL, COST, OPEN, ROUND, WIND, HIT, OVER} from './rules.mjs';
import {speaker} from './sound.mjs';
import {shape, pieces, dye, stats as commonerStats} from './people.mjs';
import {menu as characterMenu} from './select.js';
import * as A from './arena.mjs';
import {pack, unpack} from './carry.mjs';
import {WEAPONS, twoHands, hold, after} from './shop.mjs';
import * as H from './hut.mjs';
import {KINDS, SLOW, QUICK, lean, pull, tired, spread, unsettle, might, scatter, bend, beside} from './aim.mjs';
const $ = id => document.getElementById(id), base = new URL(import.meta.url.replace(/v\/[0-9a-f]{10}\/[^/]*$/, '').replace(/[^/]*$/, ''));      // serve.py puts each version of the code under its own address; models stay where they are
const gl = $('view').getContext('webgl2', {antialias: true, stencil: true, alpha: false});
const say = t => { $('note').textContent = t; };

// ---- small maths: matrices are 16 numbers, column by column
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const look = (eye, to) => { const z = unit(sub(eye, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };
const lens = (angle, wide, near, far) => { const f = 1 / Math.tan(angle / 2); return new Float32Array([f / wide, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]); };
const pose = (q, t) => { const [x, y, z, w] = q; return new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1]); };
const mix = (a, b, f, turn) => { const s = turn && a.reduce((n, v, i) => n + v * b[i], 0) < 0 ? -1 : 1, o = a.map((v, i) => v * (1 - f) + s * b[i] * f); if (!turn) return o; const l = Math.hypot(...o); return o.map(v => v / l); };
const turned = (a, [x, y, z, w]) => { const s = Math.sin(a / 2), c = Math.cos(a / 2); return [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y]; };       // first q, then round the upright by a
const ease = (now, goal, rate, dt) => goal + (now - goal) * Math.exp(-rate * dt);

// ---- drawing programs
const HEAD = '#version 300 es\nprecision highp float;\n';
const LIGHT = `vec3 lit(vec3 c, vec3 n, vec3 v, float metal){ vec3 s=normalize(vec3(.55,.9,.6)); float d=dot(n,s); float sun=smoothstep(-.15,1.,d);
 vec3 sky=mix(vec3(.30,.33,.30),vec3(.52,.60,.72),n.y*.5+.5); vec3 o=c*(sky*.95+vec3(1.25,1.13,.94)*sun); float shine=pow(max(dot(n,normalize(s+v)),0.),mix(18.,60.,metal));
 o+=mix(vec3(.05),c*2.2+.25,metal)*shine*step(0.,d); o+=c*vec3(.5,.62,.8)*pow(1.-max(dot(n,v),0.),3.)*.55; return o; }
 vec3 show(vec3 c){ c=c*(1.+c*.12)/(1.+c*.55)*1.18; return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;
const FOG = 'uniform float haze;vec3 fog(vec3 c,float d){ return mix(c,vec3(.62,.79,.90),1.-exp(-pow(d*haze,2.5))); }';
function program(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, HEAD + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); at[n] = gl.getUniformLocation(p, n); }
  return {p, at};
}
let solid, ground, fx, strip;
function programs() {
  solid = program(`layout(location=0)in vec3 P;layout(location=1)in vec3 N;layout(location=2)in vec4 C;layout(location=3)in uvec4 J;layout(location=4)in vec4 W;layout(location=5)in vec4 S;layout(location=6)in vec3 K;
   uniform mat4 view,place,bones[20];uniform vec3 tint;uniform bool alive,shade;uniform highp sampler2D high;uniform vec4 field;out vec3 n,c,w;
   float low(vec2 p){ vec2 g=clamp((p+field.x)/field.y,vec2(0),vec2(field.z-1.001)),i=floor(g),f=g-i; ivec2 a=ivec2(i); return mix(mix(texelFetch(high,a,0).r,texelFetch(high,a+ivec2(1,0),0).r,f.x),mix(texelFetch(high,a+ivec2(0,1),0).r,texelFetch(high,a+ivec2(1,1),0).r,f.x),f.y); }
   void main(){ mat4 m=alive?bones[J.x]*W.x+bones[J.y]*W.y:mat4(1.); m=place*m; vec4 q=m*vec4(P,1.); float s_=sin(S.w),c_=cos(S.w); mat3 T=mat3(c_,0,-s_,0,1,0,s_,0,c_); q.xyz=T*(q.xyz*K)+S.xyz;                 // S and K: one of many that look the same
    if(shade){ vec2 d=vec2(.55,.6)/.9; float h=low(q.xz-d*max(0.,q.y-low(q.xz))); q.xz-=d*max(0.,q.y-h); q.y=low(q.xz)+.02; } w=q.xyz; n=T*(mat3(m)*N/K); c=C.rgb*tint; gl_Position=view*q; }`,
  `in vec3 n,c,w;uniform vec3 eye;uniform float metal,glow;uniform bool shade;out vec4 o;${LIGHT}${FOG}
   void main(){ if(shade){ o=vec4(.03,.07,.02,.38); return; } vec3 v=normalize(eye-w); vec3 r=glow>.5?c*1.9+.12:lit(c,normalize(n),v,metal); o=vec4(show(fog(r,distance(eye,w))),1.); }`);
  fx = program(`layout(location=0)in vec3 P;layout(location=1)in vec2 U;uniform mat4 view;out vec2 u;void main(){ u=U; gl_Position=view*vec4(P,1.); }`,
  `in vec2 u;uniform sampler2D word;uniform vec3 tint;uniform float kind,grow,fade,gone;uniform bool turned;out vec4 o;
   void main(){ if(kind>1.5){ float d=length(u); o=vec4(tint,fade*pow(max(0.,1.-d),2.)); return; }                    // a glow
    if(kind>.5){ float d=length(u),a=atan(u.y,u.x); float r=smoothstep(.06,.02,abs(d-.86))+smoothstep(.05,.02,abs(d-.66))*step(.2,fract(a*1.2732+grow))+step(.86,d)*step(d,1.)*step(abs(fract(a*.6366+.5)-.5),.05); o=vec4(tint,min(1.,r)*fade); return; }   // the mark on the ground
    float notch=.05*(1.-abs(u.y*2.-1.)); if(u.x>grow-notch*step(.97,grow)) discard;                                     // the banner
    float half_=mix(.04,.5,smoothstep(0.,.34,u.x)), e=half_-abs(u.y-.5); if(e<0.) discard;
    vec3 c=mix(tint*.45,tint,smoothstep(.035,.05,e)); float w=smoothstep(.34,.0,u.x); c=mix(c,vec3(1),w*.75);
    float a=mix(1.,.35+.65*step(.45,fract(u.y*7.+.3)),w)*smoothstep(0.,.12,u.x);
    float s=(u.x-.24)/.72; if(s>0.&&s<1.){ vec4 t=texture(word,vec2(turned?1.-s:s,1.-u.y)); c=mix(c,t.rgb,t.a); } o=vec4(c,a*fade*smoothstep(gone-.3,gone,u.x)); }`);
  strip = gl.createVertexArray(); gl.bindVertexArray(strip); strip.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, strip.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindVertexArray(null);
  ground = program(`layout(location=0)in vec3 P;layout(location=1)in vec2 E;uniform mat4 view;out vec3 w;out vec2 e;void main(){ w=P; e=E; gl_Position=view*vec4(P,1.); }`,
  `in vec3 w;in vec2 e;uniform vec3 eye;out vec4 o;${LIGHT}${FOG} float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
   float s(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
   void main(){ float d=distance(eye,w),a=s(w.xz*.9)*.6+s(w.xz*3.1)*.4; vec3 c=mix(vec3(.115,.275,.07),vec3(.20,.39,.10),a); c=mix(c,mix(vec3(.30,.20,.10),vec3(.42,.31,.18),a),smoothstep(.38,.62,e.y+.35*(s(w.xz*2.3)-.5))); c*=.92+.16*s(w.xz*24.);
    vec3 n=normalize(cross(dFdx(w),dFdy(w))); n*=sign(n.y+1e-6); float r=max(fwidth(e.x),1e-4); c*=1.-.20*smoothstep(1.-.035-r,1.-.02,e.x)*smoothstep(.6,.05,r);       // the edge of the tile
    o=vec4(show(fog(lit(c,normalize(n+vec3(0,.6,0)),normalize(eye-w),0.)*.86,d)),1.); }`);
}

// ---- reading a .glb file
async function parse(file) {
  const got = await fetch(new URL('models/' + file + '.glb', base), {cache: 'no-cache'}); if (!got.ok) throw Error(`${file}.glb: ${got.status}`);
  const buf = await got.arrayBuffer(), size = new DataView(buf).getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, size))), start = 28 + size;
  const kinds = {5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array}, wide = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};
  const read = i => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView]; return {a, n: wide[a.type], data: new kinds[a.componentType](buf, start + v.byteOffset, a.count * wide[a.type])}; };
  return {doc, read, bytes: buf.byteLength};
}
function moves(doc, read) {
  const clips = {};
  for (const a of doc.animations) { const c = {tracks: {}}; for (const ch of a.channels) { const s = a.samplers[ch.sampler]; c.time = read(s.input).data; c.tracks[ch.target.node + ch.target.path[0]] = read(s.output); } c.length = c.time.at(-1); clips[a.name] = c; }
  return clips;
}
async function load(file) {
  const {doc, read, bytes} = await parse(file);
  let grip = null, tip = null; if (doc.skins) { const m = read(doc.skins[0].inverseBindMatrices).data; grip = [-m[156], -m[157], -m[158]]; tip = grip; }
  const parts = doc.meshes[0].primitives.map(p => {
    if (grip) { const P = read(p.attributes.POSITION).data, J = read(p.attributes.JOINTS_0).data, W = read(p.attributes.WEIGHTS_0), one = W.a.componentType === 5126 ? 1 : 255; for (let i = 0; i < P.length / 3; i++) if (J[i * 4] === 9 && W.data[i * W.n] > .9 * one) { const v = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; if (Math.hypot(...sub(v, grip)) > Math.hypot(...sub(tip, grip))) tip = v; } }     // the far end of what the hand holds
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const made = [];
    ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].forEach((name, slot) => {
      if (!(name in p.attributes)) return; const r = read(p.attributes[name]), b = gl.createBuffer(); made.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, r.data, gl.STATIC_DRAW); gl.enableVertexAttribArray(slot);
      if (slot === 3) gl.vertexAttribIPointer(slot, 4, gl.UNSIGNED_BYTE, 0, 0); else gl.vertexAttribPointer(slot, r.n, r.a.componentType, !!r.a.normalized, 0, 0);
    });
    const r = read(p.indices), b = gl.createBuffer(); made.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.data, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const m = doc.materials[p.material]; return {vao, made, count: r.a.count, type: r.a.componentType, metal: m.pbrMetallicRoughness.metallicFactor, glow: m.emissiveFactor ? 1 : 0};
  });
  const box = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION], model = {parts, grip, tip, bytes, mid: doc.meshes[0].primitives.map(p => doc.accessors[p.attributes.POSITION]).reduce((m, a) => m.map((v, i) => i < 3 ? Math.min(v, a.min[i]) : Math.max(v, a.max[i - 3])), [...box.min, ...box.max]), triangles: parts.reduce((n, p) => n + p.count / 3, 0)};
  if (doc.skins) {
    const inv = read(doc.skins[0].inverseBindMatrices).data; model.inverse = doc.skins[0].joints.map((_, i) => inv.slice(i * 16, i * 16 + 16)); model.parent = [];
    doc.nodes.forEach((n, i) => (n.children || []).forEach(c => { model.parent[c] = i; })); model.rest = doc.skins[0].joints.map(j => doc.nodes[j].translation); model.clips = moves(doc, read);
  }
  return model;
}
const forget = m => m && m.parts.forEach(p => { gl.deleteVertexArray(p.vao); p.made.forEach(b => gl.deleteBuffer(b)); });

// ---- movement
function sample(clip, bone, what, t) { const k = clip.tracks[bone + what]; if (!k) return null; const f = t / clip.length * (clip.time.length - 1), i = Math.min(Math.floor(f), clip.time.length - 2), at = j => Array.from(k.data.subarray(j * k.n, j * k.n + k.n)); return mix(at(i), at(i + 1), f - i, what === 'r'); }
const legs = i => i === 0 || i > 12;
function bones(m, list, twist = 0) {                                   // list: [movement, moment, how much, how much in the legs]. twist: the legs point this far aside, the chest does not
  const world = [], out = new Float32Array(m.rest.length * 16);
  m.rest.forEach((rest, i) => {
    let q = null, t = null, sum = 0;
    for (const [name, at, all, below = all] of list) { const share = legs(i) ? below : all; if (share < .001) continue; const c = m.clips[name], a = sample(c, i, 'r', at), own_ = sample(c, i, 't', at), b = own_ ? m.basis ? own_.map((v, a) => rest[a] + (v - m.basis[i][a]) * (i ? m.size : m.stride)) : own_ : rest; sum += share; q = q ? mix(q, a, share / sum, true) : a; t = t ? mix(t, b, share / sum) : b; }
    if (twist && i === 1) q = turned(-twist, q); const own = pose(q, t); world[i] = m.parent[i] === undefined ? own : mul(world[m.parent[i]], own); out.set(mul(world[i], m.inverse[i]), i * 16);
  });
  return out;
}

const me = {x: 0, z: 0, way: 0, speed: 0, idle: 0, run: 0, act: null, t: 0, fear: 0, turn: 0, hp: 1, air: 100, rest: 0, sway: 0, loads: {}}, cam = {way: .5, tip: .16, far: 2.9, x: 0, y: 0, z: 0, over: 0, near: 1, aim: 0, low: 0}, play = {on: false, free: false, side: 'R', guard: null, pull: false, thumb: null}, keys = new Set(), stick = {x: 0, y: 0};
const RUN = 27.2 / 40 / .66 * 1.0;                                     // metres a second at which the feet do not slide
let hero, drawing = false, tall = 1;
function wish() {
  let x = stick.x, y = stick.y; const on = (...k) => k.some(n => keys.has(n));
  if (on('a', 'arrowleft')) x -= 1; if (on('d', 'arrowright')) x += 1; if (on('w', 'arrowup')) y -= 1; if (on('s', 'arrowdown')) y += 1;
  if (inMenu() || !$('arena').hidden) return [0, 0, 0]; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l, 1] : [x, y, l];
}
// ---- goblins: they come out of the hovel, gather round you, hop about, and scatter when you charge at them
const mob = [], models = new Map(), tallOf = r => r.tall || (r.kind === 'goblin' ? .82 : 1), chance = (a, b) => a + Math.random() * (b - a);
let wild = [], coming = 0;
const crowd = () => { const n = mob.filter(g => !g.leaving && g.hp > 0).length; say(n ? `${n} goblin${n > 1 ? 's' : ''} about.` : 'All quiet again.'); };
async function spawn(sent = true) {                                   // sent: this one comes straight for you. The others stay near the hovel until they see you
  if (inMenu() || !map || !hut.hp) return;
  if (!wild.length) return say('There are no goblins built yet.');
  const bows = wild.filter(w => w.stats.shot), some = bows.length && Math.random() < .35 && mob.filter(g => g.hp > 0 && g.stats.shot).length < 2 ? bows : wild.filter(w => !w.stats.shot), who = some[Math.floor(Math.random() * some.length)]; coming++; if (!models.has(who.file)) models.set(who.file, load(who.file));
  try {
    const m = await models.get(who.file); if (who.stats.shot) { for (const n of ['attack', 'attackL', 'attackH']) m.clips[n] = m.clips.attackB; if (!shots.models.arrow) shots.models.arrow = load('people/shot-arrow').then(a => { shots.models.arrow = a; }); }
    const [hx, hz] = map.den, [dx, dz] = map.door, x = hx + (dx - hx) * .45, z = hz + (dz - hz) * .45; if (inMenu() || !hut.hp) return;
    mob.push({m, tall: tallOf(who.recipe), x, z, y: arena.ground(x, z), way: Math.atan2(dx - hx, dz - hz), through: 'out', hunts: sent === true, sent: sent === true, speed: .6, idle: chance(0, 2), run: chance(0, .6), act: null, t: 0, fear: 0, sink: 0, name: who.recipe.name, stats: who.stats, hp: who.stats.hp, wait: 0, goal: null, rage: chance(2.5, 6), nerve: chance(.7, 1.3), air: FULL, rest: 0, open: 0, slow: .5}); if (sent) say(`${who.recipe.name} comes out of the hovel${who.stats.shot ? ' with a bow' : ''}.`);         // slow: goblins swing slowly enough for you to answer
  } catch (e) { models.delete(who.file); say('That goblin got lost: ' + e.message); } finally { coming--; }
}
const shoo = () => { for (const g of mob) if (g.hp > 0) { g.leaving = true; g.goal = null; } crowd(); };
const SEES = 8, LOST = 15, ABOUT = 3; let due = 4;                      // metres; how many come out by themselves; seconds until the next
function hovel(dt) {
  if (!play.on || !map || !wild.length || $('arena').hidden === false || !hut.hp || (due -= dt) > 0) return; due = chance(7, 14); if (mob.filter(g => g.hp > 0).length + coming < ABOUT) spawn(false);
}
/** Where to put your feet to get to the goal: straight there, or round the fence. Asked a few times a second. */
function route(g, to, dt) {
  if (g.through || Math.hypot(to[0] - g.x, to[1] - g.z) < .3) return to; if ((g.ask = (g.ask || 0) - dt) < 0 || !g.next) { g.ask = chance(.15, .3); g.next = arena.way(g.x, g.z, to[0], to[1], BODY); } return g.next;
}
const BODY = .2, spot = (x, z) => { const r = Math.hypot(x, z), k = r > map.inner ? map.inner / r : 1; return arena.walk(x * k, z * k, x * k, z * k, BODY + .05); };         // a place somebody can stand

// ---- the fight
const AIM = 1.7, effects = [], isSwing = o => !!o.act && o.act.startsWith('attack'), isBlock = o => !!o.act && o.act.startsWith('block');
let next = 'R';
const sound = speaker(), knows = () => !$('strike').hidden;            // who has True Strike
/** Play something where it happens: quieter further away, left or right as you look. */
const hear = (name, o = me, more = {}) => { if (inMenu()) return; const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz); sound.play(name, {near: 1 / (1 + (d / 3) ** 2), pan: d > .3 ? -Math.sin(Math.atan2(dx, dz) - cam.way - Math.PI) * .8 : 0, ...more}); };
/** What a goblin has to say. Everyone has their own voice, and nobody talks over themselves. */
const utter = (g, what, wait = 0) => { if (g.hush > before && what !== 'yelp' && what !== 'groan') return; g.hush = before + 900 + wait * 1000; hear(what, g, {pitch: g.voice ||= chance(170, 290), wait}); };
/** When each foot comes down in the running movement, as moments in the clip. */
function falls(m) {
  if (m.falls) return m.falls; const len = m.clips.run.length, N = 40; return m.falls = [15, 18].map(j => { const at = m.inverse[j], foot = [-at[12], -at[13], -at[14]], h = Array.from({length: N}, (_, i) => put(bones(m, [['run', len * i / N, 1]]).subarray(j * 16, j * 16 + 16), foot)[1]), low = Math.min(...h), line = low + .2 * (Math.max(...h) - low); for (let i = 0; i < N; i++) if (h[i] > line && h[(i + 1) % N] <= line) return len * ((i + 1) % N) / N; return 0; });
}
function tread(o, m, was, now, len) {
  if (was === now || o.hp <= 0 || !(o.speed > .3) || o.act === 'jump' || o.act === 'dodge' || (o !== me && far(o) > 6)) return; const gone = ((now - was) % len + len) % len, back = gone > len / 2;
  for (const f of falls(m)) if (back ? ((was - f) % len + len) % len < len - gone : ((f - was) % len + len) % len < gone) hear('step', o, {pitch: (o === me ? 1 : 1.25) * chance(.88, 1.12)});
}
function moods(dt) {
  for (const g of mob) {
    const m = g.hp <= 0 ? 'dead' : g.scared || g.leaving || g.flee ? 'flee' : g.hunts ? 'hunt' : 'idle', near = far(g), was = g.mood; g.mood = m;
    if (m !== was) { if (m === 'dead') utter(g, 'groan'); else if (m === 'flee') { g.hush = 0; utter(g, 'ohno', g.act === 'hurt' ? .28 : 0); } else if (m === 'hunt') { utter(g, Math.random() < .5 ? 'chuckle' : 'jeer'); g.talk = chance(4, 9); } }
    else if (m === 'hunt' && me.hp > 0 && near < 7 && !g.open && (g.talk = (g.talk ?? 5) - dt) < 0) { g.talk = chance(5, 11); utter(g, Math.random() < .5 ? 'chuckle' : 'jeer'); }
  }
}
const reach = v => { let d = v % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const act = (o, what) => { o.act = what; o.t = 0; };
const alive = () => mob.filter(g => g.hp > 0 && !g.leaving), far = g => Math.hypot(g.x - me.x, g.z - me.z), bearing = g => Math.atan2(g.x - me.x, g.z - me.z);
const off = g => { const d = Math.abs(bearing(g) - me.way) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
const nearest = (reach, score = far) => alive().filter(g => far(g) <= reach).sort((a, b) => score(a) - score(b))[0];
const tire = (o, n, rest = .7) => { o.air = Math.max(0, o.air - n); o.rest = rest; }, puffed = what => { say(`Too out of breath to ${what}. Wait a moment.`); return false; };
/** The hovel, when it is right in front of you and no goblin is. */
const wall = (r, wide) => hut && hut.hp > 0 && far(hut) < r && off(hut) < wide ? hut : null;
const CLIP = {R: '', L: 'L', H: 'H'}, ready = (o, from) => { act(o, 'attack' + CLIP[from]); Object.assign(o, {from, arc: null, hold: true, held: 0, power: 0, was: 0, hit: new Set(), step: 0, tell: 0}); };
const loose = (o, d, reach_) => { o.hold = false; o.rush = [o.vx || 0, o.vz || 0]; o.step = Math.max(0, Math.min(reach_, d - (o.close || .76))); };       // let go, with a step towards somebody d away
/** What you aim with, if it is something that flies; and how long it still takes to load. */
const kind = () => KINDS[me.stats?.shot && me.stats.weapon], loading = () => me.loads[me.stats?.weapon] || 0;
/** Start a swing from 'R'ight, 'L'eft or overhead ('H'): the way the mouse last went. It waits wound up until let go: the longer, the harder. */
function swing(from = play.side) {
  const s = hero && me.stats, k = kind(); play.pull = !!k; if (!hero || (me.act && !isBlock(me))) return false; if (k && loading()) { say(`Loading the ${s.weapon}. Keep still or walk slowly.`); return false; }
  const cost = COST.swing * (s.effort || 1); if (me.air < cost) { play.pull = false; return puffed(k ? 'draw' : 'swing'); } tire(me, cost); ready(me, from); me.said = me.sent = false; if (k) { me.aim = null; free(false); return true; }
  me.aim = nearest(AIM + Math.max(0, me.close - .76), g => far(g) + off(g)); if (me.aim && off(me.aim) > .9) me.aim = null; me.aim ||= wall(1.8, .9);
  for (const g of alive()) if (!g.scared && !g.flee && (!g.act || g.act === 'jump') && far(g) < 2.2 && (g === me.aim || off(g) < .9)) notice(g);
  return true;
}
/** Hold your guard up on one side; null lowers it. */
function guard(from) {
  play.guard = from; if (!from || !hero || me.hp <= 0) return; if (me.hold) { me.hold = false; me.act = null; }                     // a swing you have not let go of can still become a guard
  if (!me.act || (isBlock(me) && me.act !== 'block' + from)) { act(me, 'block' + from); tire(me, COST.raise, Math.max(me.rest, .2)); }
}
/** A quick hop out of the way: where you are walking to, or straight back. */
function dodge() {
  if (!hero || me.hp <= 0 || (me.act && !me.hold && !isBlock(me) && me.act !== 'jump')) return; if (me.air < COST.dodge) return puffed('dodge');
  begin(); tire(me, COST.dodge); if (loading()) { me.loads[me.stats.weapon] = kind().load; say('You drop the bolt. Loading again.'); } const [x, y, l] = wish(), a = (play.free ? me.way : cam.way + Math.PI) + (l > .15 ? Math.atan2(x, y) - Math.PI : Math.PI); me.hold = false; act(me, 'dodge'); me.slip = [Math.sin(a), Math.cos(a)];
}
/** The boot. It hardly hurts, but it opens a guard and stops a wind-up. */
function kick() {
  if (!hero || me.hp <= 0 || (me.act && !me.hold && !isBlock(me))) return; if (me.air < COST.kick) return puffed('kick');
  begin(); tire(me, COST.kick); me.hold = false; act(me, 'kick'); me.kicked = false; me.aim = nearest(1.3, g => far(g) + off(g)); if (me.aim && off(me.aim) > .9) me.aim = null;
}
function boot() {
  me.kicked = true; const g = nearest(1.12, g => far(g) + off(g)); if ((!g || off(g) > .7) && wall(1.6, .7)) return smash(1, HIT, {words: 'You kick the hovel.'}); if (!g || off(g) > .7) { hear('swoosh'); return banner(shout('miss'), [.55, .62, .70], 'H'); }
  const a = bearing(g), opened = isBlock(g); g.hp = Math.max(0, g.hp - 1); pop(g, 1); shove(g, a, .32); g.plan = null; g.hold = false; g.goal = null; g.way = a + Math.PI; g.speed = 0; if (opened) g.open = OPEN;
  hear('kick', g); utter(g, 'yelp'); banner(shout('kick'), [.45, .30, .62], 'H'); say(opened ? `You kick ${g.name}'s guard open. Quick, swing: you roll two dice.` : `You kick ${g.name} back.`); if (g.hp) act(g, 'hurt'); else { act(g, 'die'); g.sink = 0; }
}
/** A goblin sees the swing coming. Quick ones react sooner, wise ones read the side better. */
function notice(g) {
  if (g.open || g.stats.shot || g.air < COST.goblinBlock) return;                       // off balance, or too tired to lift it
  const m = n => Math.floor((g.stats[n] - 10) / 2); if (Math.random() > .72 + .05 * m('dex')) return;
  const right = facing[me.from], wrong = ['R', 'L', 'H'].filter(v => v !== right); g.plan = {in: Math.max(.02, chance(.03, .24) - .02 * m('dex')), side: Math.random() < .68 + .07 * m('wis') ? right : wrong[Math.floor(Math.random() * 2)]};
}
/** Still winding up: change your mind about the side. Whoever was watching has to look again. */
function side(from) {
  if (!me.hold || kind() || from === me.from) return; act(me, from === 'R' ? 'attack' : 'attack' + from); me.from = from; me.was = 0;
  for (const g of alive()) if (g.plan) { g.plan = null; notice(g); }
}
function release() {
  play.pull = false; if (!me.hold) return; const k = kind(); me.sure = false;
  if (me.point && knows() && me.stats.shot !== 'net') { [me.mana, me.sure] = channel(me.mana, true); if (me.sure) hear('spell', me, {near: .5}); else say('Not enough mana for True Strike. It comes back by itself.'); }
  if (k) { me.power = might(k, me.held); me.wide = spread(k, me.held, me.sway, me.stats); me.hold = false; me.rush = [0, 0]; me.step = 0; return; }
  me.power = power(me.held); tire(me, COST.heavy * me.power); loose(me, me.aim ? far(me.aim) : .86, .9);
  arc(me, hero, me.sure ? [.78, .50, .04] : [.55, .62, .70], me.aim ? null : shout('miss')); hear('swoosh', me, {power: me.power});
}
const put = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]);
const place = o => { const a = (o.way + (o.turn || 0)) / 2; return pose([0, Math.sin(a), 0, Math.cos(a)], [o.x, (o.y || 0) - (o.sink || 0), o.z]); };
function weapon(o, m, list) {                                          // from the hand to the end of what it holds, where it is in the world
  const h = bones(m, list, o.turn).subarray(144, 160), p = place(o); return [m.grip, m.tip].map(v => put(p, put(h, v)));
}
function sweep(o, m, targets, touch) {                                 // follow the weapon through the part of the swing that has just passed
  const len = m.clips[o.act].length, a = Math.max(o.was, WIND * len), b = Math.min(o.t, OVER * len), n = Math.ceil((b - a) * 125), at = o.act; o.was = o.t;
  for (let i = 1; i <= n && o.act === at; i++) { const t = a + (b - a) * i / n, w = weapon(o, m, [[at, t, 1]]).map(([x, y, z]) => [x, y - (o.y || 0), z]); for (const g of targets) if (!o.hit.has(g) && touches(...w, g)) { o.hit.add(g); touch(g, t / len); if (o.act !== at) break; } }
}
const STEP = .35;                                                       // the step is done before the weapon comes round
function carry(o, m, dt) {                                             // the step that goes with a swing
  if (o.hold) { o.held += dt; return; } const len = m.clips[o.act].length, d = Math.max(0, Math.min(o.t, STEP * len) - Math.max(o.was, WIND * len)) / ((STEP - WIND) * len) * o.step; o.x += Math.sin(o.way) * d; o.z += Math.cos(o.way) * d;
}
/** A goblin's weapon has reached you. */
function suffer(g, u) {
  const by = g.stats, a = bearing(g) + Math.PI;
  if (isBlock(me) && me.t > .1 && guarded(me.act.slice(5), g.from, reach(bearing(g) - me.way))) {
    const quick = parried(me.t); if (quick) g.open = OPEN; else tire(me, COST.stopped); hear(quick ? 'parry' : 'block', g); cry(g, shout(quick ? 'parry' : 'blocked'), quick ? [.10, .55, .50] : [.25, .42, .62], facing[g.from]); say(quick ? `Perfect timing: ${g.name} is wide open. Your next swing rolls two dice.` : `You block ${g.name}.`); shove(me, a, .06); act(g, 'hurt'); shove(g, a + Math.PI, .2); return;
  }
  const closing = (g.rush[0] - (me.vx || 0)) * Math.sin(a) + (g.rush[1] - (me.vz || 0)) * Math.cos(a), r = attack(by, me.stats, {force: force(0, sweet(u), closing)});
  wound(g, r, a);
}
/** You are hurt, by a blow or by an arrow. */
function wound(g, r, a, arrow = false) {
  const by = g.stats; me.hp = Math.max(0, me.hp - r.damage); pop(me, r.damage, tall); shove(me, a, r.clean ? .2 : .06); hear(r.crit ? 'crit' : r.clean ? 'hit' : 'clank'); if (r.clean) hear('oof', me, {wait: .06}); (arrow ? banner : cry.bind(null, g))(shout(r.clean ? 'ouch' : 'glancing'), r.clean ? [.70, .10, .10] : [.58, .46, .34], arrow ? 'H' : facing[g.from]); say(`${g.name} ${arrow ? 'shoots' : 'hits'} you: ${words(r, by, me.stats)}`);
  $('hurt').className = ''; void $('hurt').offsetWidth; $('hurt').className = r.clean ? 'hard' : 'soft';
  if (!me.hp) { me.hold = false; play.guard = null; act(me, 'die'); say(`${g.name} knocked you down. Up again in a moment.`); for (const o of alive()) { o.hold = false; act(o, 'jump'); } }
  else if (r.clean) { me.hold = false; act(me, 'hurt'); }
}
// ---- goblins with a bow. They aim by the same rules as you: steady when they stand still, worse when they have just moved, and the shot falls somewhere in their circle
const BOW = {...KINDS.shortbow, draw: .9, best: .06, v: 11}, WEAK = .45, READY = .075;     // a crooked bow: slower to draw, never very exact, less than half as hard as yours, and the arrow slow enough to step aside
const steady = g => spread(BOW, g.held, g.sway || 0, g.stats), sees = (g, h = g.tall * .75) => A.clear(big, [g.x, g.y + h, g.z], [me.x, (me.y || 0) + tall * .6, me.z]) >= 1;
/** What an archer does next, or nothing when it does what every goblin does. */
function archer(g, dt, near, look) {
  g.sway = unsettle(BOW, g.sway || 0, Math.hypot(g.vx || 0, g.vz || 0), dt ? Math.abs(reach(look - (g.saw ?? look))) / dt : 0, dt, g.stats); g.saw = look;
  if (isSwing(g)) {
    if (!g.hold) return [g.look, 0]; if (me.hp <= 0 || g.held > 5 || !sees(g)) { g.hold = false; g.act = null; g.rage = chance(.8, 2); return [look, 0]; }
    if (g.held > BOW.draw + g.wind && (steady(g) < READY || g.held > 2.6)) { g.power = might(BOW, g.held); g.wide = steady(g); g.look = look; g.hold = g.sent_ = false; g.rush = [0, 0]; g.step = 0; tire(g, COST.goblinSwing, 1.2); g.rage = chance(1.6, 3.6); }
    return [look, 0];
  }
  if (me.hp <= 0 || !g.hunts || g.scared || g.flee || g.leaving || g.through || g.act || g.open) return null;
  if (near < 1.8 && !stands(g)) return null;                           // too close: the timid ones run
  if (near < 9 && (g.rage -= dt) < 0 && g.air >= COST.goblinSwing && sees(g)) { ready(g, 'R'); g.wind = chance(.35, .9); g.goal = null; g.coming = false; hear('draw', g); return [look, 0]; }
  if (near > 7.5 || !sees(g)) { g.goal = [me.x, me.z]; g.coming = true; return null; }
  if (near < 3 && !g.goal) { const a = look + Math.PI + chance(-.6, .6); g.goal = spot(me.x + Math.sin(a) * 5.5, me.z + Math.cos(a) * 5.5); g.coming = false; return null; }
  if (g.coming) { g.coming = false; g.goal = null; } if (!g.goal) return [look, 0]; return null;
}
function shoot(g) {
  const from = weapon(g, g.m, [[g.act, g.t, 1]])[0], to = [me.x, (me.y || 0) + tall * .55, me.z], v = BOW.v * (.5 + .5 * (g.power + .5) / 1.5), time = Math.hypot(...sub(to, from)) / v; to[1] += DROP * time * time / 2; const d = sub(to, from), l = Math.hypot(...d); g.sent_ = true;
  shots.push({kind: 'arrow', by: g, at: from, v: bend(d.map(q => q / l), ...scatter(g.wide)).map(q => q * v), t: 0, left: 16, power: g.power, stuck: 0}); hear('bow', g);
}
/** An arrow has reached you. A guard turned towards it stops it, whichever side you hold. */
function pierce(s) {
  const g = s.by, a = Math.atan2(s.v[0], s.v[2]); if (isBlock(me) && me.t > .1 && Math.abs(reach(a + Math.PI - me.way)) < 1) { tire(me, COST.stopped); hear('block'); banner(shout('blocked'), [.25, .42, .62], 'H'); say(`You stop ${g.name}'s arrow.`); return; }
  wound(g, attack(g.stats, me.stats, {force: WEAK * force(s.power, 1, 0)}), a, true);
}
const shove = (g, a, by) => { g.px = Math.sin(a) * by * 6; g.pz = Math.cos(a) * by * 6; };
/** True Strike is a switch. While it is on, every swing or shot takes a little mana and uses your casting modifier instead of the weapon's own. */
function strike() {
  if (!hero || !knows()) return; me.point = !me.point; if (me.point) hear('spell'); say(me.point ? `True Strike on: each swing uses a little mana, and your spellcasting (${casting(me.stats) < 0 ? '−' : '+'}${Math.abs(casting(me.stats))}) instead of the weapon's own modifier.` : 'True Strike off.');
}
function mute() { const q = sound.mute(); $('mute').textContent = q ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', !q); if (!q) hear('chuckle', me, {pitch: 210}); }
// ---- arrows, bolts, stones and nets
const shots = Object.assign([], {models: {}}), DROP = 3;
/** The middle of the picture: where the eye is, which way it looks, what is there. A goblin near the line sets how far away `at` is, never which way: a miss stays a miss. */
function sights() {
  const {eye, to} = gaze(), d = sub(to, eye), l = Math.hypot(...d), dir = d.map(v => v / l), skip = l * .8, past = dir.map((v, i) => eye[i] + v * skip), end = dir.map((v, i) => eye[i] + v * 60); let deep = skip + (60 - skip) * A.clear(big, past, end), over = null, least = .16;
  for (let u = skip; u < deep; u += .25) if (eye[1] + dir[1] * u < arena.ground(eye[0] + dir[0] * u, eye[2] + dir[2] * u)) { deep = u; break; }
  const wall_ = deep; for (const g of alive()) { const [along, by] = beside(eye, dir, [g.x, g.y + g.tall * .55, g.z]); if (along > skip && along < wall_ + .5 && by / along < least) { least = by / along; deep = along; over = by < .3 * g.tall + .12 ? g : null; } }
  if (!over) deep = Math.max(deep, skip + 2.5);                       // a post beside you must not turn the shot sideways
  return {eye, dir, deep, over, at: dir.map((v, i) => eye[i] + v * deep)};
}
function launch() {
  const s = me.stats, k = kind(), [h, e] = weapon(me, hero, [[me.act, me.t, 1]]), from = s.shot === 'bolt' ? e : h, d = sub(sights().at, from), l = Math.hypot(...d), way = bend(d.map(v => v / l), ...scatter(me.wide)), v = k.v * (k.tire ? .5 + .5 * (me.power + .5) / 1.5 : 1); me.sent = true;
  shots.push({kind: s.shot, sure: me.sure, at: from, v: way.map(q => q * v), t: 0, left: s.far, power: me.power, stuck: 0}); if (k.load) me.loads[s.weapon] = k.load; hear(s.shot === 'bolt' ? 'crossbow' : s.shot === 'arrow' ? 'bow' : 'swoosh');
}
function fly(dt) {
  for (let i = shots.length; i--;) {
    const s = shots[i]; if (s.stuck) { if ((s.stuck -= dt) <= 0) shots.splice(i, 1); continue; }
    const from = s.at, to = from.map((q, k) => q + s.v[k] * dt), wall = A.clear(big, from, to); if (wall < 1) for (let k = 0; k < 3; k++) to[k] = from[k] + (to[k] - from[k]) * wall;
    if (s.by && me.hp > 0 && touches([from[0], from[1] - (me.y || 0), from[2]], [to[0], to[1] - (me.y || 0), to[2]], me, .05)) { shots.splice(i, 1); pierce(s); continue; }
    const hit = !s.by && alive().find(g => touches([from[0], from[1] - g.y, from[2]], [to[0], to[1] - g.y, to[2]], g, s.kind === 'net' ? .3 : .06)); s.at = to; s.v[1] -= DROP * dt; s.left -= Math.hypot(to[0] - from[0], to[2] - from[2]);
    if (hit) { shots.splice(i, 1); if (s.kind === 'net') snare(hit); else land(hit, HIT, s); } else if (!s.by && wall < 1 && hut.hp > 0 && Math.hypot(to[0] - hut.x, to[2] - hut.z) < 1.2) { s.stuck = s.kind === 'net' ? 4 : .6; if (s.kind === 'net') say('The net hangs on the hovel. It does not mind.'); else land(hut, HIT, s); } else if (wall < 1 || to[1] < arena.ground(to[0], to[2]) + .02) s.stuck = 4; else if (s.left < 0) s.v[1] -= 30 * dt;          // spent: it falls
  }
}
const aimed = s => { const [x, y, z] = s.v, a = Math.atan2(x, z) / 2, b = Math.atan2(y, Math.hypot(x, z)) / 2; return mul(pose([0, Math.sin(a), 0, Math.cos(a)], s.at), pose([-Math.sin(b), 0, 0, Math.cos(b)], [0, 0, 0])); };
function snare(g) { g.open = 4; g.plan = null; g.hold = false; g.goal = null; g.hunts = true; act(g, 'hurt'); banner('Tangled!', [.45, .30, .62], 'H'); say(`${g.name} is caught in the net. Your next hit rolls two dice.`); }
/** Your blow, or what you shot, has reached a goblin. */
function land(g, u, shot = null) {
  if (g.hut) { if (g.hp <= 0) return; const f = force(shot ? shot.power : me.power, sweet(u), 0), by = (shot ? shot.sure : me.sure) ? struck(me.stats) : me.stats, r = attack(by, g.stats, {force: f}); me.said = true; smash(r.damage, u, {r, shot, by}); return; }
  const sure = shot ? shot.sure : me.sure, by = sure ? struck(me.stats) : me.stats, a = shot ? Math.atan2(shot.v[0], shot.v[2]) : bearing(g), first = !!shot || !me.said; me.said = true; g.hunts = true;
  if (!shot && isBlock(g) && g.t > .1 && g.t < .92 && guarded(g.act.slice(5), me.from, reach(a + Math.PI - g.way))) {
    shove(g, a, .10 + .15 * me.power); tire(g, COST.goblinBlock + COST.goblinHeavy * me.power, 1.5); tire(me, COST.stopped); g.t = Math.min(g.t, .5); hear('block', g); if (first) cry(me, shout('blocked'), [.25, .42, .62]);
    say(`${g.name} blocks ${me.from === 'H' ? 'overhead' : `on ${me.from === 'R' ? 'your right' : 'your left'}`}. Try another side.`); act(me, 'hurt'); return;                   // it bounces off, and so do you
  }
  const closing = shot ? 0 : (me.rush[0] - (g.vx || 0)) * Math.sin(a) + (me.rush[1] - (g.vz || 0)) * Math.cos(a), hard = shot ? shot.power : me.power, f = force(hard, sweet(u), closing), r = attack(by, g.stats, {advantage: g.open > 0, force: f}); const wide = g.open > 0; g.open = 0;
  hear(r.crit ? 'crit' : r.clean ? 'hit' : 'clank', g, {power: hard}); if (r.clean && g.stats.metal) hear('clank', g, {near: .4, pitch: .8}); if (r.damage < g.hp) utter(g, 'yelp', .05);
  if (first) (shot ? (w, c) => banner(w, c, 'H', g) : (w, c) => cry(me, w, c))(shout(r.crit ? 'crit' : !r.clean ? 'glancing' : g.stats.metal ? 'metal' : 'clean'), r.crit ? [.93, .55, .05] : !r.clean ? [.58, .46, .34] : sure ? [.78, .50, .04] : [.80, .16, .08]);
  say(`${g.name}: ${words(r, by, g.stats, [sure && 'True Strike', wide && 'Wide open'].filter(Boolean).join(', '))}${r.clean && Math.abs(f - 1) > .12 ? ` Force ×${f.toFixed(1)}.` : ''}`);
  g.hp = Math.max(0, g.hp - r.damage); pop(g, r.damage); shove(g, a, (r.clean ? .22 + .25 * hard : .08) * Math.max(.7, f)); g.way = a + Math.PI; g.speed = 0; g.goal = null; g.plan = null; g.hold = false;
  if (g.hp) { act(g, 'hurt'); if (r.clean) g.flee = 5; } else { act(g, 'die'); g.sink = 0; }
}
/** The hovel takes a blow: it shakes, pieces fly off, and whoever is in comes out to see. */
function smash(n, u, {r, shot, by, words: told}) {
  hear('wood', hut, {near: .9, power: r?.crit ? 1 : .4});
  (r && !shot ? cry.bind(null, me) : banner)(shout(!r ? 'kick' : r.crit ? 'crit' : r.clean ? 'clean' : 'glancing'), r?.crit ? [.93, .55, .05] : [.45, .33, .20], r ? me.from : 'H'); pop({x: hut.x, z: hut.z, y: hut.y}, n, 1.3); const a = bearing(hut);
  for (const i of H.batter(hut, n)) { const m = stock['hovel-' + i]; if (!m) continue; const at = hutAt(m); hut.bits.push(H.loose(i, at, Math.hypot(at[0] - hut.x, at[2] - hut.z) > .2 ? Math.atan2(at[0] - hut.x, at[2] - hut.z) : a)); }
  if (hut.hp) { say(`${told || `The hovel: ${words(r, by || me.stats, hut.stats, by && by !== me.stats ? 'True Strike' : '')}`} ${hut.hp} of ${hut.stats.hp} hit points left.`); if (!hut.angry && mob.filter(g => g.hp > 0).length + coming <= ABOUT) { hut.angry = 5; spawn(true); } return; }
  hear('crash', hut, {near: 1}); big = A.solids(map, false); say('The hovel falls apart! No more goblins will come out of it.');
}
/** The middle of one piece of the hovel, in the arena. */
const hutAt = m => { const [a, b, c, d, e, f] = m.mid, x = (a + d) / 2, y = (b + e) / 2, z = (c + f) / 2, w = hutTurn(); return [hut.x + x * Math.cos(w) + z * Math.sin(w), hut.y + y, hut.z - x * Math.sin(w) + z * Math.cos(w)]; };
const hutTurn = () => Math.atan2(-map.den[0], -map.den[1]);
const about = (at, to, axis, angle) => { const s = Math.sin(angle / 2), m = pose([Math.sin(axis) * s, 0, Math.cos(axis) * s, Math.cos(angle / 2)], [0, 0, 0]), p = put(m, at); return pose([Math.sin(axis) * s, 0, Math.cos(axis) * s, Math.cos(angle / 2)], sub(to, p)); };
/** Where a piece of the hovel is drawn: in place, shaking, on its way, or not at all. */
function hutPlace(i, still) {
  const b = hut.bits.find(b => b.i === i); if (b) return b.gone ? null : about(b.mid, b.at, b.axis, b.spin); if (i < H.off(hut.hp)) return null; return hut.shake > 0 && !matchMedia('(prefers-reduced-motion:reduce)').matches ? about([hut.x, hut.y, hut.z], [hut.x, hut.y, hut.z], 1, Math.sin(hut.shake * 55) * hut.shake * .12) : still;
}
function hutStep(dt) {
  if (!hut) return; hut.shake = Math.max(0, hut.shake - dt); if (hut.angry) hut.angry = Math.max(0, hut.angry - dt); for (const b of hut.bits) H.tumble(b, dt, arena.ground(b.at[0], b.at[2]));
  if (!hut.hp && !hut.over && play.on && !coming && !mob.some(g => g.hp > 0)) { hut.over = true; say('That was the last of them. The farm is safe. For a new hovel: Arena, New layout.'); }
}
const drop = g => { for (const e of [g.tag, g.warn]) if (e) e.remove(); };
function letters(word) {                                               // the word as a picture
  const c = document.createElement('canvas'); c.width = 1024; c.height = 190; const x = c.getContext('2d'), n = word.length; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.font = 'italic 900 170px "Arial Black",Impact,system-ui,sans-serif'; const wide = [...word].map(l => x.measureText(l).width + 14), all = wide.reduce((a, b) => a + b), k = Math.min(1, 960 / all), gap = Math.min(40, (960 - all * k) / n); let at = 512 - (all * k + gap * (n - 1)) / 2;
  [...word].forEach((l, i) => { x.save(); x.translate(at + wide[i] * k / 2, 97 + (i % 2 ? 6 : -6)); x.rotate((i % 2 ? 1 : -1) * .05); x.scale(k, 1); x.lineWidth = 26; x.strokeStyle = '#2a1410'; x.strokeText(l, 0, 0); x.fillStyle = '#fff6d8'; x.fillText(l, 0, 0); x.restore(); at += wide[i] * k + gap; });
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
function banner(word, tint, from = me.from, o = me) { effects.push({word, tex: letters(word), tint, t: 0, x: o.x, y: o.y || 0, z: o.z, way: me.way, from, size: tall}); }
/** The path a weapon is about to take, from the body that swings it. The word is written along it, and appears as the weapon passes. */
function arc(o, m, tint, word) {
  const len = m.clips[o.act].length, a = WIND * len, b = (OVER - .02) * len, N = 40, arc = [], run = [0];
  for (let i = 0; i <= N; i++) { const h = bones(m, [[o.act, a + (b - a) * i / N, 1]], o.turn).subarray(144, 160), g = put(h, m.grip), e = put(h, m.tip); arc.push(g.map((v, k) => v + (e[k] - v) * .85)); if (i) run.push(run[i - 1] + Math.hypot(...sub(arc[i], arc[i - 1]))); }
  const long = run[N] || 1; o.arc = {arc, run: run.map(v => v / long), long, a, b, now: o.t, who: o, act: o.act, at: place(o), t: 0, tint, word, tex: word ? letters(word) : null, told: false, grow: 0}; effects.push(o.arc);
}
/** The blow has an answer: put it on the weapon's path. */
function cry(o, word, tint, from) { const e = o.arc; if (!e || e.told || !effects.includes(e)) return banner(word, tint, from); if (e.tex) gl.deleteTexture(e.tex); Object.assign(e, {word, tint, tex: letters(word), told: true, t: 0}); }
function follow(e, dt) {
  const o = e.who, on = o.arc === e && o.act === e.act; if (on) { e.now = o.t; e.at = place(o); } else e.now += dt;
  const i = Math.max(0, Math.min(1, (e.now - e.a) / (e.b - e.a))) * (e.run.length - 1), k = Math.floor(i); e.grow = k >= e.run.length - 1 ? 1 : e.run[k] + (e.run[k + 1] - e.run[k]) * (i - k); if (e.grow === 1) e.t += dt;
}
function pop(g, n, high = g.tall) { const e = document.createElement('div'); e.className = 'pop'; e.textContent = n; $('tags').append(e); effects.push({pop: e, t: 0, x: g.x, z: g.z, y: (g.y || 0) + high * 1.15}); }
function aiming(dt) {
  const k = kind(), turned = dt ? Math.hypot(reach(cam.way - (me.sawWay ?? cam.way)), cam.tip - (me.sawTip ?? cam.tip)) / dt : 0; me.sawWay = cam.way; me.sawTip = cam.tip; cam.aim = ease(cam.aim, k && me.hold ? 1 : 0, 9, dt); cam.low = ease(cam.low, k ? 1 : 0, 6, dt); play.over = null; if (!k || !dt) { $('sight').hidden = true; return; } const s_ = $('sight');
  me.sway = unsettle(k, me.sway, Math.hypot(me.vx || 0, me.vz || 0), turned, dt, me.stats);
  if (loading() && !me.act) { if (!(me.loads[me.stats.weapon] = Math.max(0, loading() - dt))) say(`The ${me.stats.weapon} is loaded.`); }
  if (play.pull && !me.act && !loading()) swing('R');
  s_.hidden = !play.on || !!play.guard; if (!me.hold) { if (s_.dataset.look !== 'rest') s_.dataset.look = 'rest'; return; } const worn = me.held > tired(k, me.stats); if (k.tire) me.rest = Math.max(me.rest, .5);
  if (worn) { me.air = Math.max(0, me.air - 14 * dt); if (!me.air) { me.hold = play.pull = false; me.act = null; $('sight').hidden = true; say('Your arms give out. You lower the bow.'); return; } }
  const s = sights(), [h] = weapon(me, hero, [[me.act, me.t, 1]]), tight = spread(k, me.held, me.sway, me.stats); play.over = s.over; me.look = Math.atan2(s.at[0] - h[0], s.at[2] - h[2]);
  const size = Math.tan(tight) * Math.hypot(...sub(s.at, h)) / s.deep / Math.tan(FOV(cam.aim) / 2) * gl.canvas.clientHeight; $('sight').style.setProperty('--d', Math.max(7, size).toFixed(1) + 'px'); const look_ = worn ? 'tired' : pull(k, me.held) === 1 && me.sway < .012 ? 'steady' : ''; if ($('sight').dataset.look !== look_) $('sight').dataset.look = look_;
}
function fight(dt) {
  if (isSwing(me)) {
    const len = hero.clips[me.act].length; carry(me, hero, dt); if (!me.stats.shot) sweep(me, hero, hut && hut.hp > 0 ? [...alive(), hut] : alive(), land); else if (!me.hold && !me.sent && me.t >= (['arrow', 'bolt'].includes(me.stats.shot) ? .3 : .42) * len) launch();
    if (isSwing(me) && !me.stats.shot && !me.said && me.t >= OVER * len) { me.said = true; if (me.arc?.word) me.arc.told = true; else cry(me, shout('miss'), [.55, .62, .70]); }
  }
  moods(dt); if (dt) me.mana = Math.min(MANA.full, (me.mana ?? MANA.full) + MANA.back * dt);
  aiming(dt); document.body.classList.toggle('ranged', !!kind());
  if (me.act === 'dodge' && me.slip) { const len = hero.clips.dodge.length, d = 1.15 * dt / (len * .7) * (me.t < len * .7 ? 1 : 0); me.x += me.slip[0] * d; me.z += me.slip[1] * d; }
  if (me.act === 'kick' && !me.kicked && me.t > .42 * hero.clips.kick.length) boot();
  [me.air, me.rest] = breathe(me.air, me.rest, dt, isBlock(me)); for (const g of mob) { [g.air, g.rest] = breathe(g.air, g.rest, dt, isBlock(g), 13); if (g.open) { g.open = Math.max(0, g.open - dt); g.speed = 0; } }
  if (!me.act && play.guard) guard(play.guard);
  if (isBlock(me)) me.t = play.guard ? Math.min(me.t, .5) : Math.max(me.t, .88);
  if (me.hp <= 0 && me.act === 'die' && me.t > hero.clips.die.length + 1.8) { me.hp = me.stats.hp; me.mana = MANA.full; me.air = FULL; act(me, 'jump'); for (const g of mob) g.rage = chance(4, 8); Object.assign(me, {x: 0, z: 0, y: 0, ox: 0, oz: 0}); me.potions = person?.gear.potions || 0; for (const g of mob) g.hunts = g.sent; say('You wake up in the farmyard.'); }
  for (const g of alive()) if (isSwing(g)) { carry(g, g.m, dt); if (g.stats.shot) { if (!g.hold && !g.sent_ && g.t >= .3 * g.m.clips[g.act].length) shoot(g); continue; } sweep(g, g.m, me.hp > 0 ? [me] : [], (_, u) => suffer(g, u)); }
  for (const g of [me, ...mob]) if (g.px || g.pz) { g.x += g.px * dt; g.z += g.pz * dt; const k = Math.exp(-6 * dt); g.px *= k; g.pz *= k; }
  for (const g of mob) {
    if (g.plan && (g.plan.in -= dt) < 0) { if (g.hp > 0 && (!g.act || g.act === 'jump') && !g.scared) { act(g, 'block' + g.plan.side); g.goal = null; } g.plan = null; }
    if (isBlock(g) && isSwing(me) && far(g) < 2.4) g.t = Math.min(g.t, .5);                                             // the guard stays up while the swing hangs there
  }
  $('life').style.setProperty('--hp', 100 * me.hp / me.stats.hp + '%'); $('life').firstChild.data = `${me.hp}/${me.stats.hp}`; $('life').style.setProperty('--air', me.air + '%'); $('life').classList.toggle('puffed', me.air < COST.swing); $('life').hidden = !play.on && !mob.length;
  compass($('aim'), play.guard || (me.hold ? me.from : play.side), play.guard ? 'guard' : me.hold ? 'swing' : ''); $('aim').hidden = !play.on || !!kind() && !play.guard;
  $('swing').style.setProperty('--p', (kind() ? loading() ? 1 - loading() / kind().load : me.hold ? pull(kind(), me.held) : 0 : me.hold ? power(me.held) : 0) * 100 + '%');
  $('life').style.setProperty('--mana', me.mana + '%'); $('life').classList.toggle('mage', knows()); $('strike').classList.toggle('on', !!me.point); $('strike').setAttribute('aria-pressed', !!me.point); { const s = $('strike').lastChild, w = !me.point ? 'off' : me.mana < MANA.strike ? 'no mana' : 'on'; if (s.textContent !== w) s.textContent = w; }
  for (const g of mob) { if (g.flee) g.flee = Math.max(0, g.flee - dt); g.fear = ease(g.fear, g.hp > 0 && (g.scared || g.leaving || g.flee) ? 1 : 0, 9, dt); if (g.act === 'die' && g.t >= g.m.clips.die.length + 1.6) g.sink += dt * .35; }
  for (let i = mob.length; i--;) if (mob[i].sink > .55) { if (shown_ === mob[i]) card(null); drop(mob[i]); mob.splice(i, 1); }
  for (let i = effects.length; i--;) { const e = effects[i]; if (e.arc) follow(e, dt); else e.t += dt; if (e.t > 1.35) { if (e.tex) gl.deleteTexture(e.tex); if (e.pop) e.pop.remove(); effects.splice(i, 1); } }
  $('potion').hidden = !me.potions; { const small = $('swing').lastChild, hint = me.stats.shot ? 'hold, lean' : '◂ ▴ ▸ hold'; if (small.textContent !== hint) small.textContent = hint; } $('swing').firstChild.data = me.stats.shot ? loading() ? 'Loading' : me.stats.shot === 'net' ? 'Throw' : 'Shoot' : me.stats.weapon === 'fists' ? 'Punch' : 'Swing'; armButton(); if (me.potions) $('potion').textContent = `Potion ×${me.potions}`; $('swing').classList.toggle('busy', !!me.act && !me.hold && !isBlock(me)); $('block').classList.toggle('up', !!play.guard);
}
let shown_ = null;
function card(g) {
  shown_ = g; const c = $('card'); c.hidden = !g; if (!g) return; const s = g.stats, line = (tag, t) => { const e = document.createElement(tag); e.textContent = t; return e; };
  const dl = document.createElement('dl'); for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) { const d = document.createElement('div'); d.append(line('dt', k.toUpperCase()), line('dd', `${s[k]} (${mod(s[k])})`)); dl.append(d); }
  const b = line('button', 'Close'); b.onclick = () => card(null); c.replaceChildren(line('h2', g.name), line('p', `Armour class ${s.ac}. Hit points ${g.hp} of ${s.hp}.`), dl, line('p', `Attack: ${s.weapon}, ${s.hit < 0 ? '−' : '+'}${Math.abs(s.hit)} to hit, 1d${s.sides}${s.bonus ? (s.bonus < 0 ? ' − ' : ' + ') + Math.abs(s.bonus) : ''}.`), b);
}
/** Three sides, one of them lit: left, above, right as you see them. */
function compass(e, side, look) {
  if (!e.firstChild) { const a = (from, to) => { const p = v => `${50 + 40 * Math.cos(v)} ${50 - 40 * Math.sin(v)}`; return `M${p(from)}A40 40 0 0 1 ${p(to)}`; }; e.innerHTML = `<svg viewBox="0 0 100 100"><path class="L" d="${a(3.75, 2.5)}"/><path class="H" d="${a(2.2, .94)}"/><path class="R" d="${a(.64, -.61)}"/></svg>`; }
  if (e.dataset.side !== side) e.dataset.side = side; if (e.dataset.look !== look) e.dataset.look = look;
}
function warn(g, view, W, H) {                                         // the side a goblin's blow is coming from. The more perceptive you are, the sooner you see it
  const on = g.hp > 0 && isSwing(g) && (g.stats.shot ? g.hold && me.hp > 0 : g.t < HIT * g.m.clips[g.act].length && far(g) < sight(me.stats.wis));
  if (!on) { if (g.warn) { g.warn.remove(); g.warn = null; } return; }
  if (!g.warn) { g.warn = document.createElement('div'); g.warn.className = 'warn'; $('tags').append(g.warn); }
  if (g.stats.shot) { const w = steady(g), c = 'warn bow' + (w < READY ? ' now' : ''); if (g.warn.className !== c) g.warn.className = c; g.warn.style.setProperty('--d', (20 + 300 * w).toFixed(0) + 'px'); } else compass(g.warn, facing[g.from], g.hold && !g.tell ? '' : 'now'); const y = g.y + g.tall * .62, w = view[3] * g.x + view[7] * y + view[11] * g.z + view[15]; let a = (view[0] * g.x + view[4] * y + view[8] * g.z + view[12]) / Math.abs(w), b = (view[1] * g.x + view[5] * y + view[9] * g.z + view[13]) / Math.abs(w);
  if (w < .2 || Math.abs(a) > .9) { a = a < 0 ? -.9 : .9; b = 0; }                                                       // out of view: at the edge of the screen on that side
  g.warn.style.transform = `translate(${(a * .5 + .5) * W}px,${(.5 - Math.max(-.7, Math.min(.7, b)) * .5) * H}px) translate(-50%,-50%)`;
}
function tags(view, W, H) {                                            // names and hit points float over the goblins near you
  const put = (e, x, y, z) => { const w = view[3] * x + view[7] * y + view[11] * z + view[15], a = (view[0] * x + view[4] * y + view[8] * z + view[12]) / w, b = (view[1] * x + view[5] * y + view[9] * z + view[13]) / w; e.style.display = w > .2 && Math.abs(a) < 1.1 && Math.abs(b) < 1.1 ? '' : 'none'; e.style.transform = `translate(${(a * .5 + .5) * W}px,${(.5 - b * .5) * H}px) translate(-50%,-100%)`; };
  $('tags').hidden = false;
  for (const g of mob) {
    warn(g, view, W, H); const want = g.hp > 0 && (far(g) < 3.2 || g.hp < g.stats.hp);
    if (!want) { if (g.tag) { g.tag.remove(); g.tag = null; } continue; }
    if (!g.tag) { g.tag = document.createElement('button'); g.tag.append('', document.createElement('i')); g.tag.onclick = () => card(g); $('tags').append(g.tag); }
    const t = `${g.name} ${g.hp}/${g.stats.hp}${g.open ? ' wide open!' : g.air < COST.goblinBlock ? ' puffed' : ''}`; if (g.tag.firstChild.data !== t) { g.tag.firstChild.data = t; g.tag.style.setProperty('--hp', 100 * g.hp / g.stats.hp + '%'); if (shown_ === g) card(g); } g.tag.className = 'tag'; put(g.tag, g.x, g.y + g.tall * 1.32, g.z);
  }
  const near = hut && hut.hp > 0 && (far(hut) < 4 || hut.hp < hut.stats.hp && far(hut) < 9); if (!near) { if (hut?.tag) { hut.tag.remove(); hut.tag = null; } } else { if (!hut.tag) { hut.tag = document.createElement('div'); hut.tag.className = 'tag'; hut.tag.append('', document.createElement('i')); $('tags').append(hut.tag); } hut.tag.firstChild.data = `The hovel ${hut.hp}/${hut.stats.hp}`; hut.tag.style.setProperty('--hp', 100 * hut.hp / hut.stats.hp + '%'); put(hut.tag, hut.x, hut.y + 1.75, hut.z); }
  for (const e of effects) if (e.pop) { put(e.pop, e.x, e.y + e.t * .45, e.z); e.pop.style.opacity = Math.min(1, (1.35 - e.t) * 2); }
}
let plain = null; const AWAY = .9;                                     // seconds a banner takes to go, first the part that was drawn first, from the moment it is complete
const leaves = t => t <= 0 ? 0 : .2 + 1.1 * t / AWAY;                 // how far along it is gone. The first bit is only a wisp, so skip it
/** A ribbon along the weapon's path, turned to you all the way, so the word on it can be read. */
function ribbon(e, eye, R, paint) {
  const P = e.arc.map(p => put(e.at, p)), N = P.length - 1, span = sub(P[Math.round(N * .9)], P[Math.round(N * .25)]), across = span[0] * R[0] + span[1] * R[1] + span[2] * R[2], turned = across < -.3 * Math.hypot(...span), half = Math.max(.07, Math.min(.19, e.long * .085)), list = [];
  for (let i = 0; i <= N; i++) { const T = sub(P[Math.min(N, i + 5)], P[Math.max(0, i - 5)]).map(v => turned ? -v : v), up = unit(cross(unit(sub(eye, P[i])), T)); list.push(...P[i].map((v, k) => v - up[k] * half), e.run[i], 0, ...P[i].map((v, k) => v + up[k] * half), e.run[i], 1); }
  if (!e.tex && !plain) { plain = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, plain); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
  gl.bindTexture(gl.TEXTURE_2D, e.tex || plain); paint(list, 0, e.tint, e.grow, e.word ? 1 : .55, turned, leaves(e.t / (e.word ? 1 : .4)));
}
function sparkle(view, eye, tip) {                                     // the glow and the banners
  gl.useProgram(fx.p); gl.uniformMatrix4fv(fx.at.view, false, view); gl.bindVertexArray(strip); gl.bindBuffer(gl.ARRAY_BUFFER, strip.b); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(fx.at.word, 0);
  const paint = (list, kind, tint, grow, fade, turned = false, gone = 0) => { gl.uniform1f(fx.at.gone, gone); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STREAM_DRAW); gl.uniform1f(fx.at.kind, kind); gl.uniform3fv(fx.at.tint, tint); gl.uniform1f(fx.at.grow, grow); gl.uniform1f(fx.at.fade, fade); gl.uniform1i(fx.at.turned, turned ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, list.length / 5); };
  const quad = (c, a, b) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([u, v]) => [c[0] + a[0] * u + b[0] * v, c[1] + a[1] * u + b[1] * v, c[2] + a[2] * u + b[2] * v, u, v]);
  const right = [view[0], view[4], view[8]].map(v => v), R = unit(right), glow = me.point && knows() && me.hp > 0 && (me.sure && isSwing(me) || me.mana >= MANA.strike) ? .85 : 0;
  if (glow) { const look_ = unit(sub(eye, tip)), side = unit(cross([0, 1, 0], look_)), up = cross(look_, side), s = .42 + .04 * Math.sin(before / 90); paint(quad(tip, side.map(v => v * s), up.map(v => v * s)), 2, [1, .82, .30], 0, glow * .9); }
  if (map && hut.hp > 0) { const [hx, hz] = map.den, a = Math.atan2(-hx, -hz), y0 = arena.ground(hx, hz) + 1.85, x0 = hx + .57 * Math.cos(a) - .3 * Math.sin(a), z0 = hz - .57 * Math.sin(a) - .3 * Math.cos(a), N = 16;       // smoke over the hovel: you can find it from anywhere
    for (let i = 0; i < N; i++) { const f = (i + before / 900 % 1) / N, s = .16 + f * 1.1, c = [x0 + f * f * 1.6 + .12 * Math.sin(i * 2.4), y0 + f * 6, z0 + f * .5], look_ = unit(sub(eye, c)), side = unit(cross([0, 1, 0], look_)), up = cross(look_, side); paint(quad(c, side.map(v => v * s), up.map(v => v * s)), 2, [.36, .35, .36], 0, .75 * (1 - f) * Math.min(1, f * 12)); } }
  gl.disable(gl.DEPTH_TEST);
  for (const e of effects) {
    if (e.arc) { ribbon(e, eye, R, paint); continue; } if (!e.tex) continue; const N = 36, list = [], across = Math.cos(e.way) * R[0] - Math.sin(e.way) * R[2], side = (e.from === 'R' ? across : e.from === 'L' ? -across : Math.sin(e.way) * R[0] + Math.cos(e.way) * R[2]) < 0 ? -1 : 1;       // it flies the way the weapon goes on the screen,
    const mid = [e.x, e.y + .62 * e.size, e.z], toEye = unit(sub(eye, mid)), up = cross(toEye, R), k = e.size * (1 + .1 * e.t) * Math.min(1, 1.45 * innerWidth / innerHeight), push = .3 * e.size;     // and always faces you
    for (let i = 0; i <= N; i++) {
      const f = i / N, a = (168 - 146 * f) * Math.PI / 180, c = Math.cos(a) * side, h = Math.sin(a), half = .125 * k * (1 + Math.max(0, .15 - Math.abs(e.t - .15)) * 1.6);
      const at = r => [0, 1, 2].map(j => mid[j] + toEye[j] * push + R[j] * c * (.72 * k + r) + up[j] * h * (.57 * k + r)); list.push(...at(-half), f, 0, ...at(half), f, 1);
    }
    const turned = side < 0;
    gl.bindTexture(gl.TEXTURE_2D, e.tex); paint(list, 0, e.tint, Math.min(1, e.t / .16), 1, turned, leaves(e.t - .16));
  }
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
}
/** Weapon up, run in, strike. Returns where to look and how fast to go. */
function raid(g, dt, near, look) {
  if (g.hold) {
    if (me.hp <= 0 || g.held > 5) { g.hold = false; g.act = null; g.rage = chance(2, 5); return [look, 0]; }
    if (near < 1.12 && g.held > g.wind && !g.tell) { g.tell = .25; g.look = look; }      // the mark flares, then it swings
    if (g.tell && (g.tell -= dt) <= 0) { g.tell = 0; loose(g, near, .4); arc(g, g.m, [.55, .20, .12], null); hear('swoosh', g, {pitch: 1.35}); tire(g, COST.goblinSwing, 1.2); g.rage = chance(2.5, 6); } return g.tell || !g.hold ? [g.look, 0] : [look, near > .95 ? .85 : 0];
  }
  return [g.look, 0];                                                  // once it swings it cannot turn after you: step aside
}
const stands = g => { if (!(g.until > before)) { g.until = before + 4000; g.brave = Math.random() < .65; } return g.brave; };           // some hold their ground when you charge
function think(g, dt) {
  if (g.hp <= 0) return [null, 0];
  const dx = g.x - me.x, dz = g.z - me.z, near = Math.hypot(dx, dz);
  if (g.open) return [null, 0];
  if (g.stats.shot) { const does = archer(g, dt, near, Math.atan2(-dx, -dz)); if (does) return does; }
  if (isSwing(g)) return raid(g, dt, near, Math.atan2(-dx, -dz));
  if (!g.stats.shot && me.hp > 0 && !g.leaving && !g.scared && !g.flee && near < 4 && (g.rage -= dt) < 0 && !g.act && !g.plan && g.air >= COST.goblinSwing) { ready(g, 'RLH'[Math.floor(Math.random() * 3)]); g.wind = chance(.7, 1.3); g.goal = null; return [Math.atan2(-dx, -dz), 0]; }
  if (g.through) {                                                     // in the doorway
    const [ax, az] = g.through === 'out' ? map.door : map.den; if (Math.hypot(ax - g.x, az - g.z) < (g.through === 'out' ? .15 : .55)) { if (g.through === 'in') g.gone = true; g.through = null; g.next = null; } return [Math.atan2(ax - g.x, az - g.z), g.leaving ? 1.2 : .8];
  }
  if (g.leaving) { g.goal = map.door; g.wait = 0; if (Math.hypot(map.door[0] - g.x, map.door[1] - g.z) < .3) { g.through = 'in'; return [null, 0]; } }
  else if (!g.scared && !g.act && (g.flee || (near < .95 * g.nerve && me.speed > .5 && me.hp > 0 && !stands(g)))) { const a = Math.atan2(dx, dz) + chance(-.7, .7), r = g.flee ? chance(4, 6) : chance(2.5, 4); g.goal = spot(me.x + Math.sin(a) * r, me.z + Math.cos(a) * r); g.scared = true; g.flee = 0; g.wait = 0; g.hunts = true; }
  else if (!g.scared) {
    if (!g.hunts && near < SEES && me.hp > 0) { g.hunts = true; g.goal = null; g.wait = 0; } else if (g.hunts && !g.sent && near > LOST) { g.hunts = false; g.goal = null; }
    if (g.stats.shot && g.hunts) { /* it keeps its distance: see archer() */ } else if (g.hunts && near > 4) { g.goal = [me.x, me.z]; g.coming = true; } else if (g.coming) { g.coming = false; g.goal = null; g.wait = 0; }
    if (!g.goal && !(g.stats.shot && g.hunts) && (g.wait -= dt) < 0) { const a = chance(0, 6.28), r = g.hunts ? chance(1.1, 2.6) : chance(.5, 4), [x, z] = g.hunts ? [me.x, me.z] : map.door; g.goal = spot(x + Math.sin(a) * r, z + Math.cos(a) * r); }
  }
  let pace = 0, look = g.hunts ? Math.atan2(-dx, -dz) : null;
  if (g.goal) {
    const d = Math.hypot(g.goal[0] - g.x, g.goal[1] - g.z); g.left = Math.min(g.left ?? 1e9, d + .05); g.slowly = d < g.left ? 0 : (g.slowly || 0) + dt; if (d < g.left) g.left = d;
    if (!g.leaving && !g.coming && (d < .15 || g.slowly > 3)) { g.goal = null; g.scared = false; g.left = null; g.slowly = 0; g.wait = chance(.8, 4); }                // there, or it cannot be reached
    else { const [x, z] = route(g, g.goal, dt); pace = g.scared || g.leaving ? 1.25 : d > 3 ? 1 : .7; look = Math.atan2(x - g.x, z - g.z); }
  }
  else if (!g.act && Math.random() < dt * .35) act(g, 'jump');
  if (g.act === 'hurt' || isBlock(g)) { pace = 0; look = Math.atan2(-dx, -dz); }
  for (const o of [me, ...mob]) { if (o === g || o.hp <= 0 || g.through) continue; const x = g.x - o.x, z = g.z - o.z, d = Math.hypot(x, z) || .01; if (d < .62) { g.x += x / d * (.62 - d) * 6 * dt; g.z += z / d * (.62 - d) * 6 * dt; } }     // no standing in each other
  return [look, pace];
}
const jump = () => { if (hero && me.hp > 0 && (!me.act || isBlock(me))) { begin(); act(me, 'jump'); } };
function move(o, m, size, goal, pace, dt, to = null, quick = 9) {      // goal: where to look. to: which way to go, when that is another way
  const ox = o.x, oz = o.z;
  if (goal !== null) o.way += reach(goal - o.way) * (1 - Math.exp(-quick * dt));
  if (to !== null) o.to = to; let go_ = o.way, back = 1;
  if ('turn' in o) { const d = reach((o.to ?? o.way) - o.way), away = Math.abs(d) > 1.9; go_ = o.to ?? o.way; back = away ? -1 : 1; o.turn = ease(o.turn, pace ? Math.max(-1.25, Math.min(1.25, away ? reach(d + Math.PI) : d)) : 0, 12, dt); }      // backwards: the run, played the other way
  o.speed = ease(o.speed, pace, 8, dt); const go = o.speed * RUN * size * 1.45; o.x += Math.sin(go_) * go * dt; o.z += Math.cos(go_) * go * dt;
  o.idle = (o.idle + dt) % m.clips.idle.length; const len = m.clips.run.length, was = o.run; o.run = (o.run + back * dt * Math.max(.6, o.speed) * 1.45 + len) % len; tread(o, m, was, o.run, len);
  if (dt) { o.vx = ease(o.vx || 0, (o.x - ox) / dt, 7, dt); o.vz = ease(o.vz || 0, (o.z - oz) / dt, 7, dt); }
  if (o.act) { o.t += o.slow && isSwing(o) ? dt * o.slow : dt; if (o.hold) o.t = Math.min(o.t, WIND * m.clips[o.act].length); if (o.t >= m.clips[o.act].length && o.act !== 'die') o.act = null; }
}
let before = 0;
function step(now) {
  requestAnimationFrame(step); const dt = Math.min(.05, (now - before) / 1000 || 0); before = now; if (!hero) return; advance(dt); draw();
}
function advance(dt) {                                                 // the whole world, dt seconds on
  const [x, y, l] = wish(), held = me.hp <= 0 || ['cast', 'dodge'].includes(me.act) ? 0 : me.act === 'kick' ? .6 : me.hold ? kind() ? .5 : .7 : isSwing(me) ? .3 : isBlock(me) ? .5 : loading() ? SLOW : 1, pace = l < .15 ? 0 : Math.max(.55, l) * held * (y > .3 ? .75 : 1) * (me.stats?.pace || 1);
  if (play.thumb && kind() && me.hp > 0) { const [a, b] = lean(play.thumb[0], play.thumb[1]), v = QUICK * dt * (play.over ? .45 : 1); cam.way -= a * v; cam.tip = Math.max(-.12, Math.min(1.2, cam.tip + b * v * .55)); }
  if (l > .15 && me.hp > 0) begin(); if (play.back) { const d = reach(me.way + Math.PI - cam.way); cam.way += d * (1 - Math.exp(-12 * dt)); if (Math.abs(d) < .03) play.back = false; }
  let face = play.free || play.back ? me.way : cam.way + Math.PI, go = face; if (isSwing(me) && kind() && me.look !== undefined) face = me.hold ? me.look : me.way; else if ((isSwing(me) || me.act === 'kick') && me.aim && me.aim.hp > 0 && !play.free) face += Math.max(-.6, Math.min(.6, reach(bearing(me.aim) - face)));       // she leans into the one you mean
                                                    // you look where the camera looks, unless Alt is down
  move(me, hero, hero.stride || tall, play.on && me.hp > 0 ? face : null, pace, dt, pace ? Math.atan2(x, y) + go - Math.PI : null, 20);
  for (const g of mob) move(g, g.m, g.tall, ...think(g, dt), dt);
  for (let i = mob.length; i--;) if (mob[i].gone) { if (shown_ === mob[i]) card(null); drop(mob[i]); mob.splice(i, 1); }
  fight(dt); fly(dt); hovel(dt); hutStep(dt);
  if (map) for (const o of [me, ...mob]) { if (!o.through && (o.x !== o.ox || o.z !== o.oz)) [o.x, o.z] = arena.walk(o.ox ?? o.x, o.oz ?? o.z, o.x, o.z, BODY); o.ox = o.x; o.oz = o.z; o.y = arena.ground(o.x, o.z); }       // whatever moved them, nobody goes through a wall
  cam.y = ease(cam.y || 0, me.y || 0, 8, dt); cam.x = ease(cam.x, me.x, 10, dt); cam.z = ease(cam.z, me.z, 10, dt); cam.over = ease(cam.over, play.on && !play.free ? .85 : 0, 5, dt);
}
const FOV = k => .72 - .17 * k;                                        // aiming looks a little closer
/** Where the camera is and where it looks. A bow in hand lifts its gaze from your feet to the field; aiming only brings it nearer along the same line, so what you point at stays put. */
function gaze(settle = false) {
  const c = gl.canvas, wide = c.clientWidth / c.clientHeight || 1, k = cam.aim, above = !$('arena').hidden, sx = Math.cos(cam.way) * cam.over, sz = -Math.sin(cam.way) * cam.over, grown = Math.max(1, tall), high = (cam.y || 0) + (inMenu() ? .5 : .56 + .2 * cam.over) * grown, from = [cam.x, high, cam.z], far = cam.far * (1 - .22 * k) * Math.max(1, .8 / Math.sqrt(wide)) * (inMenu() ? grown : Math.sqrt(grown)), far_ = above ? map.options.size * 4.6 * Math.max(1, 1.5 / Math.sqrt(wide)) : far, tip = above ? .85 : cam.tip - .3 * cam.low, to = above ? [0, 0, 0] : [cam.x + sx, high, cam.z + sz], want = [to[0] + Math.sin(cam.way) * Math.cos(tip) * far_, to[1] + Math.sin(tip) * far_, to[2] + Math.cos(cam.way) * Math.cos(tip) * far_];
  if (settle) { const free_ = above ? 1 : A.clear(big, from, want), seen = free_ < 1 ? Math.max(.12, free_ - .06) : 1; cam.near = above ? 1 : seen < (cam.near) ? seen : ease(cam.near, seen, 5, 1 / 60); }      // step in front of a wall, not into it
  const eye = [0, 1, 2].map(i => from[i] + (want[i] - from[i]) * cam.near); if (above) eye.splice(0, 3, ...want); const lift = Math.max(0, arena.ground(eye[0], eye[2]) + .1 - eye[1]); eye[1] += lift; to[1] += lift * cam.low; return {eye, to, above, wide};
}
function draw() {
  if (!map) return;
  const c = gl.canvas, s = Math.min(devicePixelRatio || 1, 2), W = Math.round(c.clientWidth * s), H = Math.round(c.clientHeight * s); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const wing = inMenu() ? $('menu') : $('arena').hidden ? null : $('arena'), side = !!wing; gl.viewport(side ? -W * wing.offsetWidth / innerWidth / 2 : 0, 0, W, H); gl.clearColor(.80, .905, .965, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
  const {eye, to, above} = gaze(true), view = mul(lens(FOV(cam.aim), W / H, above ? 1 : .05, above ? 400 : 120), look(eye, to)), haze = above ? .0005 : .026;
  gl.useProgram(ground.p); gl.uniformMatrix4fv(ground.at.view, false, view); gl.uniform3fv(ground.at.eye, eye); gl.uniform1f(ground.at.haze, haze); gl.bindVertexArray(floor); gl.drawArrays(gl.TRIANGLES, 0, floor.n);
  gl.useProgram(solid.p); gl.uniformMatrix4fv(solid.at.view, false, view); gl.uniform3fv(solid.at.eye, eye); gl.uniform1f(solid.at.haze, haze); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, floor.high); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(solid.at.high, 1); gl.uniform4fv(solid.at.field, floor.field); gl.vertexAttrib4f(5, 0, 0, 0, 0); gl.vertexAttrib3f(6, 1, 1, 1);
  const all = (m, place, b, shade) => { gl.uniformMatrix4fv(solid.at.place, false, place); gl.uniform1i(solid.at.alive, b ? 1 : 0); gl.uniform1i(solid.at.shade, shade ? 1 : 0); if (b) gl.uniformMatrix4fv(solid.at.bones, false, b); for (const p of m.parts) { gl.uniform3fv(solid.at.tint, p.tint || WHITE); gl.uniform1f(solid.at.metal, p.metal); gl.uniform1f(solid.at.glow, p.glow); gl.bindVertexArray(p.vao); if (!b) gl.vertexAttribI4ui(3, 0, 0, 0, 0); if (m.many) gl.drawElementsInstanced(gl.TRIANGLES, p.count, p.type, 0, m.many); else gl.drawElements(gl.TRIANGLES, p.count, p.type, 0); } };
  const still = pose([0, 0, 0, 1], [0, 0, 0]), cast_ = [[hero, me], ...mob.map(g => [g.m, g])].map(([m, o]) => {
    const c = m.clips[o.act || 'jump'], t = Math.min(o.t, c.length), u = !o.act ? 0 : o.act === 'die' ? Math.min(1, o.t / .07) : Math.min(1, Math.min(t, c.length - t) / .08), run = Math.min(1, o.speed * 1.6), low = isSwing(o) || isBlock(o) ? u * (1 - run) : u;             // arms fight, legs keep walking
    return [m, place(o), bones(m, [['idle', o.idle, (1 - run) * (1 - u), (1 - run) * (1 - low)], ['run', o.run, run * (1 - o.fear) * (1 - u), run * (1 - o.fear) * (1 - low)], ['panic', o.run, run * o.fear * (1 - u), run * o.fear * (1 - low)], [o.act || 'jump', t, u, low]], o.turn)]; });
  const spots = new Map(things.map(m => [m, m.hut === undefined ? still : hutPlace(m.hut, still)])); for (const [m, at] of spots) if (at) all(m, at, null); for (const c of cast_) all(...c); for (const s of shots) { const m = shots.models[s.kind]; if (m?.parts) all(m, aimed(s), null); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);   // each spot of shadow once
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); for (const [m, at] of spots) if (at && !m.small) all(m, at, null, true); for (const c of cast_) all(...c, true); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null);
  { const [, p, b] = cast_[0]; sparkle(view, eye, put(p, put(b.subarray(144, 160), hero.tip))); if (above) $('tags').hidden = true; else tags(view, c.clientWidth, c.clientHeight); } if (!drawing) { drawing = true; document.body.dataset.ready = '1'; }
}

// ---- the arena: what arena.wasm says is where, turned into buffers
let floor, arena, map = null, hut = null, big = [], things = [], stock = {};
const settings = () => { try { return A.tidy(JSON.parse(localStorage.getItem('arena'))); } catch { return A.tidy(); } };
function build(options) {
  map = arena.make(options); rebuild(); const points = A.land(map), h = A.heights(map, arena.ground);
  floor ||= Object.assign(gl.createVertexArray(), {b: gl.createBuffer(), high: gl.createTexture()}); gl.bindVertexArray(floor); gl.bindBuffer(gl.ARRAY_BUFFER, floor.b); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); floor.n = points.length / 5;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindVertexArray(null);
  gl.bindTexture(gl.TEXTURE_2D, floor.high); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, h.n, h.n, 0, gl.RED, gl.FLOAT, h.data); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); floor.field = [h.half, h.step, h.n, 0]; furnish();
}
/** A whole hovel again. */
function rebuild() { hut?.tag?.remove(); hut = H.raise(map.den[0], arena.ground(...map.den), map.den[1]); big = A.solids(map); }
function furnish() {                                                   // one model, many places
  const where = A.stand(map, arena.ground); things = [];
  for (const [name, m] of Object.entries(stock)) {
    m.many = where[name].length / 7; m.small = ['tuft', 'flower', 'mushroom'].includes(name); if (/^hovel-\d/.test(name)) m.hut = +name.slice(6); if (!m.many) continue; m.at ||= gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.at); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(where[name]), gl.STATIC_DRAW);
    for (const p of m.parts) { gl.bindVertexArray(p.vao); for (const [slot, n, from] of [[5, 4, 0], [6, 3, 16]]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, gl.FLOAT, false, 28, from); gl.vertexAttribDivisor(slot, 1); } } gl.bindVertexArray(null); things.push(m);
  }
}
function again(options) { const o = A.tidy(options); try { localStorage.setItem('arena', JSON.stringify(o)); } catch { /* private window: it lasts until you leave */ } wipe(); Object.assign(me, {x: 0, z: 0, y: 0, ox: 0, oz: 0, act: null, hold: false, speed: 0}); due = 4; build(o); panel(); }
const RAILS = {size: ['Size', v => `${v} tiles, ${A.across(v)} m across`], hills: ['Hills', v => v ? `${Math.round(v * 100)} cm a step` : 'flat'], bare: ['Bare ground', v => Math.round(v * 100) + '%'], trees: ['Trees', v => Math.round(v * 100) + '%']};
function panel() {
  const o = map.options, e = $('arena'); if (!e.children.length) {
    const h = document.createElement('h2'); h.textContent = 'Arena'; e.append(h); let wait = 0;
    for (const k in RAILS) { const l = document.createElement('label'), t = document.createElement('span'), v = document.createElement('output'), i = document.createElement('input'), [low, high, by] = A.LIMITS[k]; t.textContent = RAILS[k][0]; Object.assign(i, {type: 'range', min: low, max: high, step: by, name: k}); l.append(t, v, i); e.append(l); i.oninput = () => { v.textContent = RAILS[k][1](+i.value); clearTimeout(wait); wait = setTimeout(() => again({...map.options, [k]: +i.value}), 90); }; }
    const row = document.createElement('div'); row.className = 'foot'; for (const [t, f] of [['New layout', () => again({...map.options, seed: Math.floor(Math.random() * 1e9)})], ['Back to usual', () => again(A.USUAL)], ['Play here', () => arenaPanel(false)]]) { const b = document.createElement('button'); b.textContent = t; b.onclick = f; row.append(b); } row.lastChild.className = 'go'; e.append(row);
  }
  for (const i of e.querySelectorAll('input')) { i.value = o[i.name]; i.previousSibling.textContent = RAILS[i.name][1](o[i.name]); }
}
function arenaPanel(on) { if (on) { stop(); panel(); say('Drag to look round. The house is in the middle, the smoke is the goblin hovel.'); } else say('You start in the farmyard. The gate faces the hovel.'); $('arena').hidden = !on; document.body.classList.toggle('arena', on); }

// ---- who you are, and the controls
let cast = [], shown = 0;
const inMenu = () => !$('menu').hidden, WHITE = [1, 1, 1], cupboard = new Map();
let person = null, asked = 0;
const piece = name => { if (!cupboard.has(name)) cupboard.set(name, parse('people/' + name).catch(e => { cupboard.delete(name); throw e; })); return cupboard.get(name); };
/** One body out of loose pieces: every point of skin and cloth goes where the shape says. */
async function dress(p) {
  const names = pieces(p), [frame, ...got] = await Promise.all(['body', ...names].map(piece)), {doc, read} = frame, skin = doc.skins[0], inv = read(skin.inverseBindMatrices).data, rest = skin.joints.map((_, i) => [-inv[i * 16 + 12], -inv[i * 16 + 13], -inv[i * 16 + 14]]), s = p.own ? {joint: rest, point: v => v, own: () => v => v, size: 1, stride: 1} : shape(p.body, rest), parent = [], clips = moves(doc, read);
  doc.nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; })); const grip = s.joint[9]; let tip = grip, triangles = 0;
  const parts = got.flatMap(({doc, read}, k) => doc.meshes[0].primitives.map(m => {
    const A = m.attributes, P = read(A.POSITION).data, J = read(A.JOINTS_0).data, W = read(A.WEIGHTS_0).data, own = s.own(names[k]), to = new Float32Array(P.length);
    for (let i = 0; i < P.length / 3; i++) { const v = s.point(own([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), J[i * 4], J[i * 4 + 1], W[i * 4 + 1] / 255); to.set(v, i * 3); if (J[i * 4] === 9 && W[i * 4] > 230 && Math.hypot(...sub(v, grip)) > Math.hypot(...sub(tip, grip))) tip = v; }
    const vao = gl.createVertexArray(), made = [], buffer = (kind, data) => { const b = gl.createBuffer(); made.push(b); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); }; gl.bindVertexArray(vao);
    ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].forEach((name, slot) => { const r = read(A[name]); buffer(gl.ARRAY_BUFFER, slot ? r.data : to); gl.enableVertexAttribArray(slot); if (slot === 3) gl.vertexAttribIPointer(slot, 4, gl.UNSIGNED_BYTE, 0, 0); else gl.vertexAttribPointer(slot, r.n, r.a.componentType, !!r.a.normalized, 0, 0); });
    const r = read(m.indices), mat = doc.materials[m.material]; buffer(gl.ELEMENT_ARRAY_BUFFER, r.data); gl.bindVertexArray(null); triangles += r.a.count / 3;
    return {vao, made, count: r.a.count, type: r.a.componentType, metal: mat.pbrMetallicRoughness.metallicFactor, glow: mat.emissiveFactor ? 1 : 0, dye: mat.name};
  }));
  const w = WEAPONS[p.gear.weapon], over = (names, end) => { for (const n of names) clips[n] = clips[n + end] || clips[end]; };
  if (w?.shot) over(['attack', 'attackL', 'attackH'], w.shot === 'arrow' ? 'attackB' : w.shot === 'bolt' || p.gear.weapon === 'blowgun' ? 'attackX' : 'attackH'); else if (twoHands(p.gear)) over(['idle', 'run', 'attack', 'attackL', 'attackH', 'blockR', 'blockL', 'blockH'], '2');
  if (w?.shot && !shots.models[w.shot]) shots.models[w.shot] = load('people/shot-' + w.shot).then(m => { shots.models[w.shot] = m; });
  const m = {parts, grip, tip, triangles, bytes: got.reduce((n, g) => n + g.bytes, 0), parent, clips, basis: skin.joints.map(j => doc.nodes[j].translation), size: s.size, stride: s.stride,
    rest: s.joint.map((j, i) => parent[i] === undefined ? j : sub(j, s.joint[parent[i]])), inverse: s.joint.map(j => pose([0, 0, 0, 1], j.map(v => -v)))}; tinted(m, p); return m;
}
const tinted = (m, p) => { for (const q of m.parts) q.tint = p.colours[q.dye] ? dye(p.colours[q.dye]) : WHITE; };
const wipe = () => { for (const g of mob) drop(g); mob.length = shots.length = 0; card(null); };
const game = {
  say,
  async show(p) {                                                       // null: nobody chosen yet
    const n = ++asked; document.body.classList.add('menu'); $('strike').hidden = true; if (play.on) stop(); wipe(); Object.assign(me, {x: 0, z: 0, y: 0, ox: 0, oz: 0, act: null, hold: false, speed: 0, turn: 0}); if (!person && !hero?.basis) { me.way = 0; cam.way = .35; cam.tip = .1; }
    if (!p) { forget(hero); hero = null; person = null; blank(); say('Pick a place.'); return true; }
    try { const m = await dress(p); if (n !== asked) { forget(m); return false; } forget(hero); hero = m; person = p; me.stats = commonerStats(p); me.hp = me.stats.hp; ready_(p, m); me.tall = tall = p.body.height / .95; say(p.name || 'A commoner. Drag to turn them round.'); return true; } catch (e) { say('Could not put this character together: ' + e.message); return false; }
  },
  dye(p) { if (hero?.basis) tinted(hero, p); },
  picture() { draw(); const c = gl.canvas, o = document.createElement('canvas'), h = c.height * .92, w = h * .8, mid = c.width * (1 - $('menu').offsetWidth / innerWidth) / 2; o.width = 96; o.height = 120; o.getContext('2d').drawImage(c, mid - w / 2, c.height * .04, w, h, 0, 0, 96, 120); return o.toDataURL('image/jpeg', .8); },
  enter(p) { person = p; document.body.classList.remove('menu'); me.stats = commonerStats(p); me.hp = me.stats.hp; me.mana = MANA.full; me.air = FULL; me.act = null; rebuild(); for (const w of p.gear.weapons) piece('weapon-' + w).catch(() => {}); if (p.own) { $('strike').hidden = false; for (const n of ['', '.bare']) piece(`../${p.own}${n}`).catch(() => {}); } cam.way = me.way + Math.PI; cam.tip = .36; say(`${p.name} is in the farmyard, with ${me.stats.weapon === 'fists' ? 'bare hands' : `a ${me.stats.weapon}`}. The goblins live where the smoke is. ${matchMedia('(pointer:coarse)').matches ? 'Stick to walk, drag to look.' : 'Click to play. The mouse looks around and picks the side, left button swings, right button blocks, F kicks, Shift dodges, Space jumps, X changes weapon, Q drinks.'}`); },
}, people = characterMenu($('menu'), game);
function ready_(p, m, fresh = true) {                                                // how near you step for a blow, how fast you swing and how much it tires you
  me.stats = commonerStats(p); if (fresh) me.loads = {}; const long = me.stats.shot ? 0 : Math.hypot(...sub(m.tip, m.grip)); me.close = Math.max(.42, Math.min(.76, .42 + (p.body.height - .8) * .7)) + Math.max(0, long - .3) * .75; me.slow = me.stats.quick; if (fresh) me.potions = p.gear.potions;
}
/** Take another of your weapons in hand, or your bare fists. It costs no breath, but not in the middle of a blow. */
async function wield(id) {
  if (!person || !hero || inMenu() || me.hp <= 0 || (me.act && !me.hold && !isBlock(me)) || id === person.gear.weapon) return; const p = {...person, gear: hold(person.gear, id)}; if (p.gear.weapon !== id) return; const n = ++asked;
  try { const m = await dress(p); if (n !== asked || me.hp <= 0) return forget(m); forget(hero); hero = m; person = p; me.hold = false; me.act = null; me.aim = null; me.idle = me.run = 0; ready_(p, m, false); people.held(id, p); say(id ? `${WEAPONS[id].name} in hand.` : p.own ? 'Tulip in hand.' : 'Bare fists.'); } catch (e) { say('Could not get it out: ' + e.message); }
}
const called = id => id ? WEAPONS[id].name : person?.own ? 'Tulip' : 'Fists';
function armButton() {
  const b = $('arm'), g = person?.gear; b.hidden = !g?.weapons.length; if (b.hidden) return; const t = `${called(g.weapon)} ⇄ ${called(after(g))}`; if (b.textContent !== t) { b.textContent = t; b.setAttribute('aria-label', `In hand: ${called(g.weapon)}. Change to ${called(after(g))}`); }
}
function drink() {
  if (!hero || me.hp <= 0 || !me.potions || inMenu()) return; if (me.hp >= me.stats.hp) return say('You are not hurt.'); const n = Math.min(me.stats.hp - me.hp, die(4) + die(4) + 2); me.potions--; me.hp += n; say(`The potion gives back ${n} hit points.`);
}
const blank = () => { gl.clearColor(.80, .905, .965, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
$('people').onclick = () => people.open();
async function choose(i) {
  shown = i; person = null; me.close = 0; $('strike').hidden = false; say('Loading…');
  try { const m = await load(cast[i].file); if (shown !== i) return forget(m); forget(hero); hero = m; me.act = null; me.hold = false; me.stats = cast[i].stats; me.hp = me.stats.hp; me.slow = 1; me.potions = 0; me.mana = MANA.full; me.air = FULL; play.guard = null; me.tall = tall = tallOf(cast[i].recipe);
    say(`${cast[i].recipe.name} is in the farmyard.`);
  } catch (e) { say('Could not load this character: ' + e.message); }
}
// ---- playing: the mouse looks, and the way it last went is the side you swing from or guard
const trail = {x: 0, y: 0, at: 0};
function begin() { if (!play.on) { play.on = true; cam.tip = Math.max(cam.tip, .36); } }
function stop() { play.on = play.free = play.back = false; keys.clear(); guard(null); release(); if (document.pointerLockElement) document.exitPointerLock(); }
function turn(dx, dy, much = .0028) {
  if (me.hold && kind()) much *= .75;                      // finer while aiming
  cam.way -= dx * much; cam.tip = Math.max(-.12, Math.min(1.2, cam.tip + dy * much * .7)); if (play.free) return;
  const now = performance.now(), k = Math.exp(-(now - trail.at) / 160); trail.at = now; trail.x = trail.x * k + dx; trail.y = trail.y * k + dy; play.side = stored(play.side, trail.x, trail.y, 8);
}
const free = on => { if (on === play.free || !play.on) return; play.free = on; play.back = !on; };
/** The ring under your thumb while you aim: where it landed, and how far it leans. */
function thumb(at, e) { const t = $('thumb'); t.hidden = !at; if (!at) { play.thumb = null; return; } const x = e.clientX - at[0], y = e.clientY - at[1], k = Math.min(1, 58 / (Math.hypot(x, y) || 1)); play.thumb = [x, y]; t.style.left = at[0] + 'px'; t.style.top = at[1] + 'px'; t.firstChild.style.transform = `translate(${x * k}px,${y * k}px)`; }
function pad(b, start, change, end, drag = () => false) {                                  // a tap uses the last side; a flick right, left or up picks one
  let at = null, begun = false, wait = 0; const go = from => { clearTimeout(wait); if (!begun) { begin(); start(from || play.side); begun = true; } };
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); at = [e.clientX, e.clientY]; begun = false; if (drag()) { go('R'); thumb(at, e); } else wait = setTimeout(go, 130); };
  b.onpointermove = e => { if (!at) return; if (drag()) { thumb(at, e); return; } const x = e.clientX - at[0], y = e.clientY - at[1]; if (Math.hypot(x, y) > 14) { const from = -y > Math.abs(x) ? 'H' : x < 0 ? 'L' : 'R'; play.side = from; begun ? change(from) : go(from); } };
  b.onpointerup = b.onpointercancel = () => { if (!at) return; at = null; if (b.id === 'swing') thumb(null); go(); end(); };
  b.onclick = e => { if (!e.detail) { begin(); start(play.side); setTimeout(end, drag() ? 1300 : 500); } };                              // pressed from the keyboard
}
pad($('swing'), swing, side, release, () => !!kind()); pad($('block'), guard, guard, () => guard(null));
// A button acts the moment it is touched: a phone sends no click while another finger is on the stick.
const press = (b, f) => { b.onpointerdown = e => { if (e.button) return; e.preventDefault(); f(); }; b.onclick = e => { if (!e.detail) f(); }; };        // a click without a pointer comes from the keyboard
for (const [id, f] of Object.entries({strike, mute, jump, kick, dodge, potion: drink, arm: () => person && wield(after(person.gear))})) press($(id), f); $('land').onclick = () => arenaPanel($('arena').hidden);
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (inMenu() || e.ctrlKey || e.metaKey) return; if (!$('arena').hidden) { if (k === 'escape') arenaPanel(false); return; } if (k === 'alt') { free(true); e.preventDefault(); } if (k === 'escape') { stop(); } if (!e.repeat && k === 'q') drink(); if (!e.repeat && person) { if (k === 'x') wield(after(person.gear)); else if (k === '0') wield(''); else if (/^[1-9]$/.test(k) && person.gear.weapons[k - 1]) wield(person.gear.weapons[k - 1]); } if (!e.repeat && k === 'e') strike(); if (!e.repeat && k === 'f') kick(); if (!e.repeat && k === 'shift') dodge(); if (k === ' ' && e.target.tagName !== 'BUTTON') { jump(); e.preventDefault(); } if (/^(arrow|[wasd]$)/.test(k)) { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'alt') { free(false); e.preventDefault(); } }); addEventListener('blur', () => { keys.clear(); free(false); guard(null); release(); });
{ const s = $('stick'), knob = s.firstElementChild, move = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`; }, end = () => { stick.x = stick.y = 0; knob.style.transform = ''; };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); move(e); }; s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) move(e); }; s.onpointerup = s.onpointercancel = end; }
{ const c = $('view'), down = new Map(); let gap = 0;
  // The browser holds the mouse while you play. It can refuse (window not in front, or just after Esc), so every click asks again until it does; meanwhile the loose mouse still steers.
  const held = () => document.pointerLockElement === c; let had = false;
  const refused = e => { if (held() || !play.on) return; if (e && e.name) play.refused = `${e.name}: ${e.message}`; else play.refused ||= 'refused'; say('The browser did not lock the mouse. Click once more.'); };
  const lock = () => { try { const p = c.requestPointerLock(); if (p) p.catch(refused); } catch (e) { refused(e); } };
  c.addEventListener('touchstart', e => e.preventDefault(), {passive: false}); c.oncontextmenu = e => e.preventDefault();
  c.onmousedown = e => { e.preventDefault(); document.activeElement?.blur?.(); if (inMenu() || !$('arena').hidden) return; const fresh = !play.on; if (!held()) lock(); if (fresh) { begin(); return; } if (e.button === 0) swing(); if (e.button === 2) guard(play.side); };
  addEventListener('mouseup', e => { if (e.button === 0) release(); if (e.button === 2) guard(null); });
  addEventListener('mousemove', e => { if ((inMenu() || !$('arena').hidden) && e.buttons && e.target === c) turn(e.movementX, 0, .01); if (play.on && (held() || e.target === c)) turn(e.movementX, e.movementY); });
  document.addEventListener('pointerlockchange', () => { if (held()) { had = true; play.refused = null; say('Mouse locked. Esc gives it back.'); } else if (had) { had = false; stop(); say('Click to play.'); } }); document.addEventListener('pointerlockerror', () => refused());
  c.onpointerdown = e => { if (e.pointerType === 'mouse') return; touch(); c.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  c.onpointermove = e => { const a = down.get(e.pointerId); if (!a) return; if (down.size === 1) { turn(e.clientX - a[0], e.clientY - a[1], .007); } down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) { const [p, q] = [...down.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(gap / d); gap = d; } };
  c.onpointerup = c.onpointercancel = e => { down.delete(e.pointerId); gap = 0; }; const zoom = f => { cam.far = Math.max(1.3, Math.min(4.2, cam.far * f)); }; c.addEventListener('wheel', e => { zoom(Math.exp(e.deltaY * .001)); e.preventDefault(); }, {passive: false}); }
for (const w of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(w, () => sound.wake(), {capture: true, passive: true}); document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') sound.rest(); });
const touch = () => document.body.classList.add('touch'); if (matchMedia('(any-pointer:coarse) and (hover:none)').matches || new URLSearchParams(location.search).has('touch')) touch();
$('sideways').onclick = async () => { try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch { say('Turn your phone sideways.'); } };
function along() {                                                    // your characters move with you to another address of this game: open the old one with ?to=https://the-new-one/
  let came = null; try { came = unpack(location.hash, localStorage); } catch { /* cannot store here */ } if (came !== null) history.replaceState(null, '', location.pathname + location.search);
  const to = new URLSearchParams(location.search).get('to'); if (to) try { const u = new URL(to), e = $('along'); if (u.protocol === 'https:') { u.hash = pack(localStorage); e.href = u.href; e.textContent = `Take my characters to ${u.host}`; e.hidden = false; } } catch { /* not an address */ }
  return came;
}
async function start() {
  $('mute').textContent = sound.quiet ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', !sound.quiet);
  const came = along();
  if (!gl) return say('This browser cannot show 3D pictures (it needs WebGL 2).');
  programs(); const code = await fetch(new URL('arena.wasm', base), {cache: 'no-cache'}); if (!code.ok) return say('The arena could not be loaded.'); arena = await A.rules(await code.arrayBuffer()); build(settings());
  const placed = Promise.all(A.MODELS.map(async n => { const m = await load('places/' + n).catch(() => null); if (m) { stock[n] = m; furnish(); } }));
  const r = await fetch(new URL('models/index.json', base), {cache: 'no-cache'}); if (!r.ok) return say('No characters yet. Run: python -m code_characters');
  const all = await r.json(); cast = all.filter(c => !c.wild); wild = all.filter(c => c.recipe.kind === 'goblin'); people.mine(all.filter(c => c.mine));
  const want = new URLSearchParams(location.search).get('character'), first = Math.max(0, cast.findIndex(c => c.file === (want || 'hooble'))); requestAnimationFrame(step); if (want) await choose(first); else people.open(); if (came) say(`${came} character${came > 1 ? 's' : ''} moved in.`); await placed;
}
window.viewer = {sights, loading, people, game, wield, hut: () => hut, smash, stock: () => stock, dress, person: () => person, kick, dodge, draw, hero: () => hero, advance, weapon, reach, swing, guard, turn, free, play, sound, hear, arc, sparkle, begin, stop, release, strike, card, effects, me, mob, spawn, shoo, shots, drink, cam, keys, stick, jump, choose, state: () => ({triangles: hero && hero.triangles, places: Object.keys(stock).length}), map: () => map, again, arena: () => arena, arenaPanel, settings};
// The page can stay open for days on a phone. When you come back to it, look whether there is a newer game.
{ const stamp = () => fetch(new URL('viewer.js', base), {method: 'HEAD', cache: 'no-store'}).then(r => r.ok ? r.headers.get('last-modified') : null).catch(() => null), mine = stamp();
  for (const page of ['index.html', './']) fetch(new URL(page, base), {cache: 'reload'}).catch(() => {});                             // so the icon on the home screen opens this version too
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') return; const [a, b] = [await mine, await stamp()]; if (a && b && a !== b) $('fresh').hidden = false; }); $('fresh').onclick = () => location.reload(); }
start().catch(e => say('Something went wrong: ' + e.message));
