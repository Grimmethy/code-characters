// Shows a character made by code_characters and lets you drive it. No libraries: it reads the .glb files itself.
import {attack, shout, words, mod, sweet, power, force, touches, guarded, facing, stored, sight, breathe, parried, FULL, COST, OPEN, ROUND, WIND, HIT, OVER} from './rules.mjs';
import {shape, pieces, dye, stats as commonerStats} from './people.mjs';
import {menu as characterMenu} from './select.js';
const $ = id => document.getElementById(id), base = new URL('.', import.meta.url);
const gl = $('view').getContext('webgl2', {antialias: true, stencil: true});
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
const FOG = 'vec3 fog(vec3 c,float d){ return mix(c,vec3(.62,.79,.90),1.-exp(-pow(d*.040,2.5))); }';
function program(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, HEAD + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); at[n] = gl.getUniformLocation(p, n); }
  return {p, at};
}
let solid, ground, fx, strip;
function programs() {
  solid = program(`layout(location=0)in vec3 P;layout(location=1)in vec3 N;layout(location=2)in vec4 C;layout(location=3)in uvec4 J;layout(location=4)in vec4 W;
   uniform mat4 view,place,bones[20];uniform vec3 tint;uniform bool alive,shade;out vec3 n,c,w;
   void main(){ mat4 m=alive?bones[J.x]*W.x+bones[J.y]*W.y:mat4(1.); m=place*m; vec4 q=m*vec4(P,1.); if(shade){ q.xz-=vec2(.55,.6)/.9*q.y; q.y=.004; } w=q.xyz; n=mat3(m)*N; c=C.rgb*tint; gl_Position=view*q; }`,
  `in vec3 n,c,w;uniform vec3 eye;uniform float metal,glow;uniform bool shade;out vec4 o;${LIGHT}${FOG}
   void main(){ if(shade){ o=vec4(.03,.07,.02,.38); return; } vec3 v=normalize(eye-w); vec3 r=glow>.5?c*1.9+.12:lit(c,normalize(n),v,metal); o=vec4(show(fog(r,distance(eye,w))),1.); }`);
  fx = program(`layout(location=0)in vec3 P;layout(location=1)in vec2 U;uniform mat4 view;out vec2 u;void main(){ u=U; gl_Position=view*vec4(P,1.); }`,
  `in vec2 u;uniform sampler2D word;uniform vec3 tint;uniform float kind,grow,fade;uniform bool turned;out vec4 o;
   void main(){ if(kind>1.5){ float d=length(u); o=vec4(tint,fade*pow(max(0.,1.-d),2.)); return; }                    // a glow
    if(kind>.5){ float d=length(u),a=atan(u.y,u.x); float r=smoothstep(.06,.02,abs(d-.86))+smoothstep(.05,.02,abs(d-.66))*step(.2,fract(a*1.2732+grow))+step(.86,d)*step(d,1.)*step(abs(fract(a*.6366+.5)-.5),.05); o=vec4(tint,min(1.,r)*fade); return; }   // the mark on the ground
    float notch=.05*(1.-abs(u.y*2.-1.)); if(u.x>grow-notch*step(.97,grow)) discard;                                     // the banner
    float half_=mix(.04,.5,smoothstep(0.,.34,u.x)), e=half_-abs(u.y-.5); if(e<0.) discard;
    vec3 c=mix(tint*.45,tint,smoothstep(.035,.05,e)); float w=smoothstep(.34,.0,u.x); c=mix(c,vec3(1),w*.75);
    float a=mix(1.,.35+.65*step(.45,fract(u.y*7.+.3)),w)*smoothstep(0.,.12,u.x);
    float s=(u.x-.24)/.72; if(s>0.&&s<1.){ vec4 t=texture(word,vec2(turned?1.-s:s,1.-u.y)); c=mix(c,t.rgb,t.a); } o=vec4(c,a*fade); }`);
  strip = gl.createVertexArray(); gl.bindVertexArray(strip); strip.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, strip.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindVertexArray(null);
  ground = program(`layout(location=0)in vec2 P;uniform mat4 view;uniform vec3 eye;out vec3 w;void main(){ w=vec3(P.x*60.+eye.x,0.,P.y*60.+eye.z); gl_Position=view*vec4(w,1.); }`,
  `in vec3 w;uniform vec3 eye;out vec4 o;${LIGHT}${FOG} float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
   float s(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
   void main(){ float a=s(w.xz*.9)*.6+s(w.xz*3.1)*.4, b=s(w.xz*.35+9.); vec3 c=mix(vec3(.115,.275,.07),vec3(.20,.39,.10),a); c=mix(c,vec3(.34,.24,.13),smoothstep(.60,.70,b+.10*a)); c*=.92+.16*s(w.xz*24.); o=vec4(show(fog(lit(c,vec3(0,1,0),normalize(eye-w),0.)*.86,distance(eye,w))),1.); }`);
}

// ---- reading a .glb file
async function parse(file) {
  const got = await fetch(new URL('models/' + file + '.glb', base)); if (!got.ok) throw Error(`${file}.glb: ${got.status}`);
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
  const model = {parts, grip, tip, bytes, triangles: parts.reduce((n, p) => n + p.count / 3, 0)};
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

const me = {x: 0, z: 0, way: 0, speed: 0, idle: 0, run: 0, act: null, t: 0, fear: 0, turn: 0, hp: 1, air: 100, rest: 0}, cam = {way: .5, tip: .16, far: 2.9, x: 0, z: 0, over: 0}, play = {on: false, free: false, side: 'R', guard: null}, keys = new Set(), stick = {x: 0, y: 0};
const RUN = 27.2 / 40 / .66 * 1.0;                                     // metres a second at which the feet do not slide
let hero, wood, drawing = false, tall = 1;
function wish() {
  let x = stick.x, y = stick.y; const on = (...k) => k.some(n => keys.has(n));
  if (on('a', 'arrowleft')) x -= 1; if (on('d', 'arrowright')) x += 1; if (on('w', 'arrowup')) y -= 1; if (on('s', 'arrowdown')) y += 1;
  if (inMenu()) return [0, 0, 0]; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l, 1] : [x, y, l];
}
// ---- goblins: they run out of the trees, gather round you, hop about, and scatter when you charge at them
const EDGE = 9.6, mob = [], models = new Map(), tallOf = r => r.tall || (r.kind === 'goblin' ? .82 : 1), chance = (a, b) => a + Math.random() * (b - a);
let wild = [], coming = 0;
const crowd = () => { const n = mob.filter(g => !g.leaving && g.hp > 0).length; $('away').hidden = !n; say(n ? `${n} goblin${n > 1 ? 's' : ''} in the forest.` : 'All quiet again.'); };
async function spawn() {
  if (inMenu()) return;
  if (!wild.length) return say('There are no goblins built yet.');
  const who = wild[Math.floor(Math.random() * wild.length)]; coming++; if (!models.has(who.file)) models.set(who.file, load(who.file));
  try {
    const m = await models.get(who.file), a = cam.way + Math.PI + chance(-.9, .9), x = Math.sin(a) * EDGE, z = Math.cos(a) * EDGE;
    mob.push({m, tall: tallOf(who.recipe), x, z, way: a + Math.PI, speed: 1, idle: chance(0, 2), run: chance(0, .6), act: null, t: 0, fear: 0, sink: 0, name: who.recipe.name, stats: who.stats, hp: who.stats.hp, wait: 0, goal: null, rage: chance(2.5, 6), nerve: chance(.7, 1.3), air: FULL, rest: 0, open: 0, slow: .5}); crowd();         // slow: goblins swing slowly enough for you to answer
  } catch (e) { models.delete(who.file); say('That goblin got lost: ' + e.message); } finally { coming--; }
}
const shoo = () => { for (const g of mob) if (g.hp > 0) { g.leaving = true; g.goal = null; } crowd(); };

// ---- the fight
const AIM = 1.7, effects = [], isSwing = o => !!o.act && o.act.startsWith('attack'), isBlock = o => !!o.act && o.act.startsWith('block');
let mark = null, next = 'R';                                           // mark = {who, left}: True Strike is on this one, for this many seconds
const reach = v => { let d = v % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const act = (o, what) => { o.act = what; o.t = 0; };
const alive = () => mob.filter(g => g.hp > 0 && !g.leaving), far = g => Math.hypot(g.x - me.x, g.z - me.z), bearing = g => Math.atan2(g.x - me.x, g.z - me.z);
const off = g => { const d = Math.abs(bearing(g) - me.way) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
const nearest = (reach, score = far) => alive().filter(g => far(g) <= reach).sort((a, b) => score(a) - score(b))[0];
const tire = (o, n, rest = .7) => { o.air = Math.max(0, o.air - n); o.rest = rest; }, puffed = what => { say(`Too out of breath to ${what}. Wait a moment.`); return false; };
const CLIP = {R: '', L: 'L', H: 'H'}, ready = (o, from) => { act(o, 'attack' + CLIP[from]); Object.assign(o, {from, hold: true, held: 0, power: 0, was: 0, hit: new Set(), step: 0, tell: 0}); };
const loose = (o, d, reach_) => { o.hold = false; o.rush = [o.vx || 0, o.vz || 0]; o.step = Math.max(0, Math.min(reach_, d - (o.close || .76))); };       // let go, with a step towards somebody d away
/** Start a swing from 'R'ight, 'L'eft or overhead ('H'): the way the mouse last went. It waits wound up until let go: the longer, the harder. */
function swing(from = play.side) {
  if (!hero || (me.act && !isBlock(me))) return false; if (me.air < COST.swing) return puffed('swing'); tire(me, COST.swing); ready(me, from); me.said = false;
  me.aim = nearest(AIM, g => far(g) + off(g)); if (me.aim && off(me.aim) > .9) me.aim = null;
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
  begin(); tire(me, COST.dodge); const [x, y, l] = wish(), a = (play.free ? me.way : cam.way + Math.PI) + (l > .15 ? Math.atan2(x, y) - Math.PI : Math.PI); me.hold = false; act(me, 'dodge'); me.slip = [Math.sin(a), Math.cos(a)];
}
/** The boot. It hardly hurts, but it opens a guard and stops a wind-up. */
function kick() {
  if (!hero || me.hp <= 0 || (me.act && !me.hold && !isBlock(me))) return; if (me.air < COST.kick) return puffed('kick');
  begin(); tire(me, COST.kick); me.hold = false; act(me, 'kick'); me.kicked = false; me.aim = nearest(1.3, g => far(g) + off(g)); if (me.aim && off(me.aim) > .9) me.aim = null;
}
function boot() {
  me.kicked = true; const g = nearest(1.12, g => far(g) + off(g)); if (!g || off(g) > .7) return banner(shout('miss'), [.55, .62, .70], 'H');
  const a = bearing(g), opened = isBlock(g); g.hp = Math.max(0, g.hp - 1); pop(g, 1); shove(g, a, .32); g.plan = null; g.hold = false; g.goal = null; g.way = a + Math.PI; g.speed = 0; if (opened) g.open = OPEN;
  banner(shout('kick'), [.45, .30, .62], 'H'); say(opened ? `You kick ${g.name}'s guard open. Quick, swing: you roll two dice.` : `You kick ${g.name} back.`); if (g.hp) act(g, 'hurt'); else { act(g, 'die'); g.sink = 0; crowd2(); }
}
/** A goblin sees the swing coming. Quick ones react sooner, wise ones read the side better. */
function notice(g) {
  if (g.open || g.air < COST.goblinBlock) return;                       // off balance, or too tired to lift it
  const m = n => Math.floor((g.stats[n] - 10) / 2); if (Math.random() > .72 + .05 * m('dex')) return;
  const right = facing[me.from], wrong = ['R', 'L', 'H'].filter(v => v !== right); g.plan = {in: Math.max(.02, chance(.03, .24) - .02 * m('dex')), side: Math.random() < .68 + .07 * m('wis') ? right : wrong[Math.floor(Math.random() * 2)]};
}
/** Still winding up: change your mind about the side. Whoever was watching has to look again. */
function side(from) {
  if (!me.hold || from === me.from) return; act(me, from === 'R' ? 'attack' : 'attack' + from); me.from = from; me.was = 0;
  for (const g of alive()) if (g.plan) { g.plan = null; notice(g); }
}
function release() { if (!me.hold) return; me.power = power(me.held); tire(me, COST.heavy * me.power); loose(me, me.aim ? far(me.aim) : .86, .9); }
const put = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]);
const place = o => { const a = (o.way + (o.turn || 0)) / 2; return pose([0, Math.sin(a), 0, Math.cos(a)], [o.x, -(o.sink || 0), o.z]); };
function weapon(o, m, list) {                                          // from the hand to the end of what it holds, where it is in the world
  const h = bones(m, list, o.turn).subarray(144, 160), p = place(o); return [m.grip, m.tip].map(v => put(p, put(h, v)));
}
function sweep(o, m, targets, touch) {                                 // follow the weapon through the part of the swing that has just passed
  const len = m.clips[o.act].length, a = Math.max(o.was, WIND * len), b = Math.min(o.t, OVER * len), n = Math.ceil((b - a) * 125), at = o.act; o.was = o.t;
  for (let i = 1; i <= n && o.act === at; i++) { const t = a + (b - a) * i / n, w = weapon(o, m, [[at, t, 1]]); for (const g of targets) if (!o.hit.has(g) && touches(...w, g)) { o.hit.add(g); touch(g, t / len); if (o.act !== at) break; } }
}
const STEP = .35;                                                       // the step is done before the weapon comes round
function carry(o, m, dt) {                                             // the step that goes with a swing
  if (o.hold) { o.held += dt; return; } const len = m.clips[o.act].length, d = Math.max(0, Math.min(o.t, STEP * len) - Math.max(o.was, WIND * len)) / ((STEP - WIND) * len) * o.step; o.x += Math.sin(o.way) * d; o.z += Math.cos(o.way) * d;
}
/** A goblin's weapon has reached you. */
function suffer(g, u) {
  const by = g.stats, a = bearing(g) + Math.PI;
  if (isBlock(me) && me.t > .1 && guarded(me.act.slice(5), g.from, reach(bearing(g) - me.way))) {
    const quick = parried(me.t); if (quick) g.open = OPEN; else tire(me, COST.stopped); banner(shout(quick ? 'parry' : 'blocked'), quick ? [.10, .55, .50] : [.25, .42, .62], facing[g.from]); say(quick ? `Perfect timing: ${g.name} is wide open. Your next swing rolls two dice.` : `You block ${g.name}.`); shove(me, a, .06); act(g, 'hurt'); shove(g, a + Math.PI, .2); return;
  }
  const closing = (g.rush[0] - (me.vx || 0)) * Math.sin(a) + (g.rush[1] - (me.vz || 0)) * Math.cos(a), r = attack(by, me.stats, {force: force(0, sweet(u), closing)});
  me.hp = Math.max(0, me.hp - r.damage); pop(me, r.damage, tall); shove(me, a, r.clean ? .2 : .06); banner(shout(r.clean ? 'ouch' : 'glancing'), r.clean ? [.70, .10, .10] : [.58, .46, .34], facing[g.from]); say(`${g.name} hits you: ${words(r, by, me.stats)}`);
  $('hurt').className = ''; void $('hurt').offsetWidth; $('hurt').className = r.clean ? 'hard' : 'soft';
  if (!me.hp) { me.hold = false; play.guard = null; act(me, 'die'); say(`${g.name} knocked you down. Up again in a moment.`); for (const o of alive()) { o.hold = false; act(o, 'jump'); } }
  else if (r.clean) { me.hold = false; act(me, 'hurt'); }
}
const shove = (g, a, by) => { g.px = Math.sin(a) * by * 6; g.pz = Math.cos(a) * by * 6; };
function strike() {
  if (!hero || me.act) return; const g = nearest(9.1, g => far(g) + off(g) * 4); act(me, 'cast');                                                                // 30 feet
  if (!g) return say('True Strike: nobody to point at. Call a goblin first.');
  mark = {who: g, left: ROUND + 1}; say(`True Strike on ${g.name}: your next swing at them rolls two dice and keeps the better one.`);
}
function land(g, u) {
  const by = me.stats, a = bearing(g), first = !me.said; me.said = true;
  if (isBlock(g) && g.t > .1 && g.t < .92 && guarded(g.act.slice(5), me.from, reach(a + Math.PI - g.way))) {
    shove(g, a, .10 + .15 * me.power); tire(g, COST.goblinBlock + COST.goblinHeavy * me.power, 1.5); tire(me, COST.stopped); g.t = Math.min(g.t, .5); if (first) banner(shout('blocked'), [.25, .42, .62]);
    say(`${g.name} blocks ${me.from === 'H' ? 'overhead' : `on ${me.from === 'R' ? 'your right' : 'your left'}`}. Try another side.`); act(me, 'hurt'); return;                   // it bounces off, and so do you
  }
  const sure = !!mark && mark.who === g, closing = (me.rush[0] - (g.vx || 0)) * Math.sin(a) + (me.rush[1] - (g.vz || 0)) * Math.cos(a), f = force(me.power, sweet(u), closing), r = attack(by, g.stats, {advantage: sure || g.open > 0, force: f}); if (sure) mark = null; const wide = g.open > 0; g.open = 0;
  if (first) banner(shout(r.crit ? 'crit' : !r.clean ? 'glancing' : g.stats.metal ? 'metal' : 'clean'), r.crit ? [.93, .55, .05] : !r.clean ? [.58, .46, .34] : sure ? [.78, .50, .04] : [.80, .16, .08]);
  say(`${g.name}: ${words(r, by, g.stats, sure ? 'True Strike' : wide ? 'Wide open' : '')}${r.clean && Math.abs(f - 1) > .12 ? ` Force ×${f.toFixed(1)}.` : ''}`);
  g.hp = Math.max(0, g.hp - r.damage); pop(g, r.damage); shove(g, a, (r.clean ? .22 + .25 * me.power : .08) * Math.max(.7, f)); g.way = a + Math.PI; g.speed = 0; g.goal = null; g.plan = null; g.hold = false;
  if (g.hp) { act(g, 'hurt'); if (r.clean) g.flee = 5; } else { act(g, 'die'); g.sink = 0; crowd2(); }
}
const drop = g => { for (const e of [g.tag, g.warn]) if (e) e.remove(); };
const crowd2 = () => { $('away').hidden = !alive().length; };
function banner(word, tint, from = me.from) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 190; const x = c.getContext('2d'), n = word.length; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.font = 'italic 900 170px "Arial Black",Impact,system-ui,sans-serif'; const wide = [...word].map(l => x.measureText(l).width + 14), all = wide.reduce((a, b) => a + b), k = Math.min(1, 960 / all), gap = Math.min(40, (960 - all * k) / n); let at = 512 - (all * k + gap * (n - 1)) / 2;
  [...word].forEach((l, i) => { x.save(); x.translate(at + wide[i] * k / 2, 97 + (i % 2 ? 6 : -6)); x.rotate((i % 2 ? 1 : -1) * .05); x.scale(k, 1); x.lineWidth = 26; x.strokeStyle = '#2a1410'; x.strokeText(l, 0, 0); x.fillStyle = '#fff6d8'; x.fillText(l, 0, 0); x.restore(); at += wide[i] * k + gap; });
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  effects.push({word, tex, tint, t: 0, x: me.x, z: me.z, way: me.way, from, size: tall});
}
function pop(g, n, high = g.tall) { const e = document.createElement('div'); e.className = 'pop'; e.textContent = n; $('tags').append(e); effects.push({pop: e, t: 0, x: g.x, z: g.z, y: high * 1.15}); }
function fight(dt) {
  if (isSwing(me)) {
    const len = hero.clips[me.act].length; carry(me, hero, dt); sweep(me, hero, alive(), land);
    if (isSwing(me) && !me.said && me.t >= OVER * len) { me.said = true; banner(shout('miss'), [.55, .62, .70]); }
  }
  if (me.act === 'dodge' && me.slip) { const len = hero.clips.dodge.length, d = 1.15 * dt / (len * .7) * (me.t < len * .7 ? 1 : 0); me.x += me.slip[0] * d; me.z += me.slip[1] * d; }
  if (me.act === 'kick' && !me.kicked && me.t > .42 * hero.clips.kick.length) boot();
  [me.air, me.rest] = breathe(me.air, me.rest, dt, isBlock(me)); for (const g of mob) { [g.air, g.rest] = breathe(g.air, g.rest, dt, isBlock(g), 13); if (g.open) { g.open = Math.max(0, g.open - dt); g.speed = 0; } }
  if (!me.act && play.guard) guard(play.guard);
  if (isBlock(me)) me.t = play.guard ? Math.min(me.t, .5) : Math.max(me.t, .88);
  if (me.hp <= 0 && me.act === 'die' && me.t > hero.clips.die.length + 1.8) { me.hp = me.stats.hp; me.air = FULL; act(me, 'jump'); for (const g of mob) g.rage = chance(4, 8); say('Back on your feet.'); }
  for (const g of alive()) if (isSwing(g)) { carry(g, g.m, dt); sweep(g, g.m, me.hp > 0 ? [me] : [], (_, u) => suffer(g, u)); }
  for (const g of [me, ...mob]) if (g.px || g.pz) { g.x += g.px * dt; g.z += g.pz * dt; const k = Math.exp(-6 * dt); g.px *= k; g.pz *= k; }
  for (const g of mob) {
    if (g.plan && (g.plan.in -= dt) < 0) { if (g.hp > 0 && (!g.act || g.act === 'jump') && !g.scared) { act(g, 'block' + g.plan.side); g.goal = null; } g.plan = null; }
    if (isBlock(g) && isSwing(me) && far(g) < 2.4) g.t = Math.min(g.t, .5);                                             // the guard stays up while the swing hangs there
  }
  $('life').style.setProperty('--hp', 100 * me.hp / me.stats.hp + '%'); $('life').firstChild.data = `${me.hp}/${me.stats.hp}`; $('life').style.setProperty('--air', me.air + '%'); $('life').classList.toggle('puffed', me.air < COST.swing); $('life').hidden = !play.on && !mob.length;
  compass($('aim'), play.guard || (me.hold ? me.from : play.side), play.guard ? 'guard' : me.hold ? 'swing' : ''); $('aim').hidden = !play.on || !$('sheet').hidden;
  $('swing').style.setProperty('--p', me.hold ? power(me.held) * 100 + '%' : '0%');
  if (mark && ((mark.left -= dt) < 0 || mark.who.hp <= 0 || mark.who.leaving)) { if (mark.left < 0) say('True Strike has worn off.'); mark = null; }
  for (const g of mob) { if (g.flee) g.flee = Math.max(0, g.flee - dt); g.fear = ease(g.fear, g.hp > 0 && (g.scared || g.leaving || g.flee) ? 1 : 0, 9, dt); if (g.act === 'die' && g.t >= g.m.clips.die.length + 1.6) g.sink += dt * .35; }
  for (let i = mob.length; i--;) if (mob[i].sink > .55) { if (shown_ === mob[i]) card(null); drop(mob[i]); mob.splice(i, 1); }
  for (let i = effects.length; i--;) { const e = effects[i]; if ((e.t += dt) > 1.35) { if (e.tex) gl.deleteTexture(e.tex); if (e.pop) e.pop.remove(); effects.splice(i, 1); } }
  $('strike').disabled = !!me.act; $('swing').classList.toggle('busy', !!me.act && !me.hold && !isBlock(me)); $('block').classList.toggle('up', !!play.guard);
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
  const on = g.hp > 0 && isSwing(g) && g.t < HIT * g.m.clips[g.act].length && far(g) < sight(me.stats.wis);
  if (!on) { if (g.warn) { g.warn.remove(); g.warn = null; } return; }
  if (!g.warn) { g.warn = document.createElement('div'); g.warn.className = 'warn'; $('tags').append(g.warn); }
  compass(g.warn, facing[g.from], g.hold && !g.tell ? '' : 'now'); const y = g.tall * .62, w = view[3] * g.x + view[7] * y + view[11] * g.z + view[15]; let a = (view[0] * g.x + view[4] * y + view[8] * g.z + view[12]) / Math.abs(w), b = (view[1] * g.x + view[5] * y + view[9] * g.z + view[13]) / Math.abs(w);
  if (w < .2 || Math.abs(a) > .9) { a = a < 0 ? -.9 : .9; b = 0; }                                                       // out of view: at the edge of the screen on that side
  g.warn.style.transform = `translate(${(a * .5 + .5) * W}px,${(.5 - Math.max(-.7, Math.min(.7, b)) * .5) * H}px) translate(-50%,-50%)`;
}
function tags(view, W, H) {                                            // names and hit points float over the goblins near you
  const put = (e, x, y, z) => { const w = view[3] * x + view[7] * y + view[11] * z + view[15], a = (view[0] * x + view[4] * y + view[8] * z + view[12]) / w, b = (view[1] * x + view[5] * y + view[9] * z + view[13]) / w; e.style.display = w > .2 && Math.abs(a) < 1.1 && Math.abs(b) < 1.1 ? '' : 'none'; e.style.transform = `translate(${(a * .5 + .5) * W}px,${(.5 - b * .5) * H}px) translate(-50%,-100%)`; };
  const hide = !$('sheet').hidden; $('tags').hidden = hide; if (hide) return;
  for (const g of mob) {
    warn(g, view, W, H); const want = g.hp > 0 && (far(g) < 3.2 || (mark && mark.who === g) || g.hp < g.stats.hp);
    if (!want) { if (g.tag) { g.tag.remove(); g.tag = null; } continue; }
    if (!g.tag) { g.tag = document.createElement('button'); g.tag.append('', document.createElement('i')); g.tag.onclick = () => card(g); $('tags').append(g.tag); }
    const t = `${g.name} ${g.hp}/${g.stats.hp}${g.open ? ' wide open!' : g.air < COST.goblinBlock ? ' puffed' : ''}`; if (g.tag.firstChild.data !== t) { g.tag.firstChild.data = t; g.tag.style.setProperty('--hp', 100 * g.hp / g.stats.hp + '%'); if (shown_ === g) card(g); } g.tag.className = 'tag' + (mark && mark.who === g ? ' marked' : ''); put(g.tag, g.x, g.tall * 1.32, g.z);
  }
  for (const e of effects) if (e.pop) { put(e.pop, e.x, e.y + e.t * .45, e.z); e.pop.style.opacity = Math.min(1, (1.35 - e.t) * 2); }
}
function sparkle(view, eye, tip) {                                     // the mark, the glow and the banners
  gl.useProgram(fx.p); gl.uniformMatrix4fv(fx.at.view, false, view); gl.bindVertexArray(strip); gl.bindBuffer(gl.ARRAY_BUFFER, strip.b); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(fx.at.word, 0);
  const paint = (list, kind, tint, grow, fade, turned = false) => { gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STREAM_DRAW); gl.uniform1f(fx.at.kind, kind); gl.uniform3fv(fx.at.tint, tint); gl.uniform1f(fx.at.grow, grow); gl.uniform1f(fx.at.fade, fade); gl.uniform1i(fx.at.turned, turned ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, list.length / 5); };
  const quad = (c, a, b) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([u, v]) => [c[0] + a[0] * u + b[0] * v, c[1] + a[1] * u + b[1] * v, c[2] + a[2] * u + b[2] * v, u, v]);
  const right = [view[0], view[4], view[8]].map(v => v), R = unit(right), glow = me.act === 'cast' ? Math.min(1, me.t * 3) : mark ? .85 : 0;
  if (mark) paint(quad([mark.who.x, .012, mark.who.z], [.55, 0, 0], [0, 0, .55]), 1, [1, .74, .12], before / 1400 % 1, Math.min(1, mark.left));
  if (glow) { const look_ = unit(sub(eye, tip)), side = unit(cross([0, 1, 0], look_)), up = cross(look_, side), s = .42 + .04 * Math.sin(before / 90); paint(quad(tip, side.map(v => v * s), up.map(v => v * s)), 2, [1, .82, .30], 0, glow * .9); }
  gl.disable(gl.DEPTH_TEST);
  for (const e of effects) {
    if (!e.tex) continue; const N = 36, list = [], across = Math.cos(e.way) * R[0] - Math.sin(e.way) * R[2], side = (e.from === 'R' ? across : e.from === 'L' ? -across : Math.sin(e.way) * R[0] + Math.cos(e.way) * R[2]) < 0 ? -1 : 1;       // it flies the way the weapon goes on the screen,
    const mid = [e.x, .62 * e.size, e.z], toEye = unit(sub(eye, mid)), up = cross(toEye, R), k = e.size * (1 + .1 * e.t) * Math.min(1, 1.45 * innerWidth / innerHeight), push = .3 * e.size;     // and always faces you
    for (let i = 0; i <= N; i++) {
      const f = i / N, a = (168 - 146 * f) * Math.PI / 180, c = Math.cos(a) * side, h = Math.sin(a), half = .125 * k * (1 + Math.max(0, .15 - Math.abs(e.t - .15)) * 1.6);
      const at = r => [0, 1, 2].map(j => mid[j] + toEye[j] * push + R[j] * c * (.72 * k + r) + up[j] * h * (.57 * k + r)); list.push(...at(-half), f, 0, ...at(half), f, 1);
    }
    const turned = side < 0;
    gl.bindTexture(gl.TEXTURE_2D, e.tex); paint(list, 0, e.tint, Math.min(1, e.t / .16), Math.min(1, (1.35 - e.t) / .35), turned);
  }
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
}
/** Weapon up, run in, strike. Returns where to look and how fast to go. */
function raid(g, dt, near, look) {
  if (g.hold) {
    if (me.hp <= 0 || g.held > 5) { g.hold = false; g.act = null; g.rage = chance(2, 5); return [look, 0]; }
    if (near < 1.12 && g.held > g.wind && !g.tell) { g.tell = .25; g.look = look; }      // the mark flares, then it swings
    if (g.tell && (g.tell -= dt) <= 0) { g.tell = 0; loose(g, near, .4); tire(g, COST.goblinSwing, 1.2); g.rage = chance(2.5, 6); } return g.tell || !g.hold ? [g.look, 0] : [look, near > .95 ? .85 : 0];
  }
  return [g.look, 0];                                                  // once it swings it cannot turn after you: step aside
}
const stands = g => { if (!(g.until > before)) { g.until = before + 4000; g.brave = Math.random() < .65; } return g.brave; };           // some hold their ground when you charge
function think(g, dt) {
  if (g.hp <= 0) return [null, 0];
  const dx = g.x - me.x, dz = g.z - me.z, near = Math.hypot(dx, dz);
  if (g.open) return [null, 0];
  if (isSwing(g)) return raid(g, dt, near, Math.atan2(-dx, -dz));
  if (me.hp > 0 && !g.leaving && !g.scared && !g.flee && near < 4 && (g.rage -= dt) < 0 && !g.act && !g.plan && g.air >= COST.goblinSwing) { ready(g, 'RLH'[Math.floor(Math.random() * 3)]); g.wind = chance(.7, 1.3); g.goal = null; return [Math.atan2(-dx, -dz), 0]; }
  if (g.leaving) { const r = Math.hypot(g.x, g.z) || 1; g.goal = [g.x / r * (EDGE + 1), g.z / r * (EDGE + 1)]; g.wait = 0; }
  else if (!g.scared && !g.act && (g.flee || (near < .95 * g.nerve && me.speed > .5 && me.hp > 0 && !stands(g)))) { const a = Math.atan2(dx, dz) + chance(-.7, .7), r = g.flee ? chance(4, 6) : chance(2.5, 4); g.goal = [me.x + Math.sin(a) * r, me.z + Math.cos(a) * r]; g.scared = true; g.flee = 0; g.wait = 0; }
  else if (!g.goal && (g.wait -= dt) < 0) { const a = chance(0, 6.28), r = chance(1.1, 2.6); g.goal = [me.x + Math.sin(a) * r, me.z + Math.cos(a) * r]; }
  if (g.goal && !g.leaving) { const r = Math.hypot(...g.goal); if (r > 6.5) g.goal = g.goal.map(v => v * 6.5 / r); }
  let pace = 0, look = Math.atan2(-dx, -dz);
  if (g.goal) { const x = g.goal[0] - g.x, z = g.goal[1] - g.z, d = Math.hypot(x, z); if (d < .15) { g.goal = null; g.scared = false; g.wait = chance(.8, 4); } else { pace = g.scared || g.leaving ? 1.25 : d > 3 ? 1 : .7; look = Math.atan2(x, z); } }
  else if (!g.act && Math.random() < dt * .35) act(g, 'jump');
  if (g.act === 'hurt' || isBlock(g)) { pace = 0; look = Math.atan2(-dx, -dz); }
  for (const o of [me, ...mob]) { if (o === g || o.hp <= 0) continue; const x = g.x - o.x, z = g.z - o.z, d = Math.hypot(x, z) || .01; if (d < .62) { g.x += x / d * (.62 - d) * 6 * dt; g.z += z / d * (.62 - d) * 6 * dt; } }     // no standing in each other
  return [look, pace];
}
const jump = () => { if (!me.act && hero) act(me, 'jump'); };
function move(o, m, size, goal, pace, dt, to = null, quick = 9) {      // goal: where to look. to: which way to go, when that is another way
  const ox = o.x, oz = o.z;
  if (goal !== null) o.way += reach(goal - o.way) * (1 - Math.exp(-quick * dt));
  if (to !== null) o.to = to; let go_ = o.way, back = 1;
  if ('turn' in o) { const d = reach((o.to ?? o.way) - o.way), away = Math.abs(d) > 1.9; go_ = o.to ?? o.way; back = away ? -1 : 1; o.turn = ease(o.turn, pace ? Math.max(-1.25, Math.min(1.25, away ? reach(d + Math.PI) : d)) : 0, 12, dt); }      // backwards: the run, played the other way
  o.speed = ease(o.speed, pace, 8, dt); const go = o.speed * RUN * size * 1.45; o.x += Math.sin(go_) * go * dt; o.z += Math.cos(go_) * go * dt;
  o.idle = (o.idle + dt) % m.clips.idle.length; const len = m.clips.run.length; o.run = (o.run + back * dt * Math.max(.6, o.speed) * 1.45 + len) % len;
  if (dt) { o.vx = ease(o.vx || 0, (o.x - ox) / dt, 7, dt); o.vz = ease(o.vz || 0, (o.z - oz) / dt, 7, dt); }
  if (o.act) { o.t += o.slow && isSwing(o) ? dt * o.slow : dt; if (o.hold) o.t = Math.min(o.t, WIND * m.clips[o.act].length); if (o.t >= m.clips[o.act].length && o.act !== 'die') o.act = null; }
}
let before = 0;
function step(now) {
  requestAnimationFrame(step); const dt = Math.min(.05, (now - before) / 1000 || 0); before = now; if (!hero) return; advance(dt); draw();
}
function advance(dt) {                                                 // the whole world, dt seconds on
  const [x, y, l] = wish(), held = me.hp <= 0 || ['cast', 'kick', 'dodge'].includes(me.act) ? 0 : me.hold ? .7 : isSwing(me) ? .3 : isBlock(me) ? .5 : 1, pace = l < .15 ? 0 : Math.max(.55, l) * held * (y > .3 ? .75 : 1);
  if (l > .15 && me.hp > 0) begin(); if (play.back) { const d = reach(me.way + Math.PI - cam.way); cam.way += d * (1 - Math.exp(-12 * dt)); if (Math.abs(d) < .03) play.back = false; }
  let face = play.free || play.back ? me.way : cam.way + Math.PI, go = face; if ((isSwing(me) || me.act === 'kick') && me.aim && me.aim.hp > 0 && !play.free) face += Math.max(-.6, Math.min(.6, reach(bearing(me.aim) - face)));       // she leans into the one you mean
                                                    // you look where the camera looks, unless Alt is down
  move(me, hero, hero.stride || tall, play.on && me.hp > 0 ? face : null, pace, dt, pace ? Math.atan2(x, y) + go - Math.PI : null, 20);
  const r = Math.hypot(me.x, me.z); if (r > 5) { me.x *= 5 / r; me.z *= 5 / r; }                                   // stay in the clearing
  for (const g of mob) move(g, g.m, g.tall, ...think(g, dt), dt);
  for (let i = mob.length; i--;) if (mob[i].leaving && Math.hypot(mob[i].x, mob[i].z) > EDGE) { if (shown_ === mob[i]) card(null); drop(mob[i]); mob.splice(i, 1); }
  fight(dt);
  cam.x = ease(cam.x, me.x, 10, dt); cam.z = ease(cam.z, me.z, 10, dt); cam.over = ease(cam.over, play.on && !play.free ? .85 : 0, 5, dt);
}
function draw() {
  const c = gl.canvas, s = Math.min(devicePixelRatio || 1, 2), W = Math.round(c.clientWidth * s), H = Math.round(c.clientHeight * s); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const open = !$('sheet').hidden || inMenu(), side = open && (inMenu() || innerWidth >= 800); gl.viewport(side ? -W * (inMenu() ? $('menu').offsetWidth / innerWidth / 2 : .23) : 0, open && !side ? H * .28 : 0, W, H); gl.clearColor(.80, .905, .965, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
  const sx = Math.cos(cam.way) * cam.over, sz = -Math.sin(cam.way) * cam.over, grown = Math.max(1, tall), high = (inMenu() ? .5 : .56 + .2 * cam.over) * grown, to = [cam.x + sx, high, cam.z + sz], far = cam.far * Math.max(1, .8 / Math.sqrt(W / H)) * (inMenu() ? grown : Math.sqrt(grown)), eye = [cam.x + sx + Math.sin(cam.way) * Math.cos(cam.tip) * far, Math.max(.08, high + Math.sin(cam.tip) * far), cam.z + sz + Math.cos(cam.way) * Math.cos(cam.tip) * far], view = mul(lens(.72, W / H, .05, 90), look(eye, to));
  gl.useProgram(ground.p); gl.uniformMatrix4fv(ground.at.view, false, view); gl.uniform3fv(ground.at.eye, eye); gl.bindVertexArray(floor); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.useProgram(solid.p); gl.uniformMatrix4fv(solid.at.view, false, view); gl.uniform3fv(solid.at.eye, eye);
  const all = (m, place, b, shade) => { gl.uniformMatrix4fv(solid.at.place, false, place); gl.uniform1i(solid.at.alive, b ? 1 : 0); gl.uniform1i(solid.at.shade, shade ? 1 : 0); if (b) gl.uniformMatrix4fv(solid.at.bones, false, b); for (const p of m.parts) { gl.uniform3fv(solid.at.tint, p.tint || WHITE); gl.uniform1f(solid.at.metal, p.metal); gl.uniform1f(solid.at.glow, p.glow); gl.bindVertexArray(p.vao); if (!b) gl.vertexAttribI4ui(3, 0, 0, 0, 0); gl.drawElements(gl.TRIANGLES, p.count, p.type, 0); } };
  const still = pose([0, 0, 0, 1], [0, 0, 0]), cast_ = [[hero, me], ...mob.map(g => [g.m, g])].map(([m, o]) => {
    const c = m.clips[o.act || 'jump'], t = Math.min(o.t, c.length), u = !o.act ? 0 : o.act === 'die' ? Math.min(1, o.t / .07) : Math.min(1, Math.min(t, c.length - t) / .08), run = Math.min(1, o.speed * 1.6), low = isSwing(o) || isBlock(o) ? u * (1 - run) : u;             // arms fight, legs keep walking
    return [m, place(o), bones(m, [['idle', o.idle, (1 - run) * (1 - u), (1 - run) * (1 - low)], ['run', o.run, run * (1 - o.fear) * (1 - u), run * (1 - o.fear) * (1 - low)], ['panic', o.run, run * o.fear * (1 - u), run * o.fear * (1 - low)], [o.act || 'jump', t, u, low]], o.turn)]; });
  if (wood) all(wood, still, null); for (const c of cast_) all(...c);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);   // each spot of shadow once
  if (wood) all(wood, still, null, true); for (const c of cast_) all(...c, true); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.bindVertexArray(null);
  { const [, p, b] = cast_[0]; sparkle(view, eye, put(p, put(b.subarray(144, 160), hero.tip))); tags(view, c.clientWidth, c.clientHeight); } if (!drawing) { drawing = true; document.body.dataset.ready = '1'; }
}
let floor;

// ---- the cast, the code and the controls
let cast = [], shown = 0;
const FILES = [['Recipe', null, 'Every setting of this character. Change one and you get somebody else.'], ['Shapes', 'shapes.py', 'The building blocks: lumps, tubes, turned shapes and rings.'], ['Character', 'character.py', 'Turns a recipe into a figure, piece by piece.'], ['Movement', 'rig.py', 'The bones, and how they run, breathe and jump.'], ['People', 'people.py', 'Nine races, hair and clothes, all in loose pieces that share the same bones.']];
function pick(list, i) { [...list.children].forEach((b, j) => b.setAttribute('aria-selected', i === j)); }
const inMenu = () => !$('menu').hidden, WHITE = [1, 1, 1], cupboard = new Map();
let person = null, asked = 0;
const piece = name => { if (!cupboard.has(name)) cupboard.set(name, parse('people/' + name).catch(e => { cupboard.delete(name); throw e; })); return cupboard.get(name); };
/** One body out of loose pieces: every point of skin and cloth goes where the shape says. */
async function dress(p) {
  const names = pieces(p), got = await Promise.all(names.map(piece)), {doc, read} = got[0], skin = doc.skins[0], inv = read(skin.inverseBindMatrices).data, rest = skin.joints.map((_, i) => [-inv[i * 16 + 12], -inv[i * 16 + 13], -inv[i * 16 + 14]]), s = shape(p.body, rest), parent = [], clips = moves(doc, read);
  doc.nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; })); const grip = s.joint[9]; let tip = grip, triangles = 0;
  const parts = got.flatMap(({doc, read}, k) => doc.meshes[0].primitives.map(m => {
    const A = m.attributes, P = read(A.POSITION).data, J = read(A.JOINTS_0).data, W = read(A.WEIGHTS_0).data, own = s.own(names[k]), to = new Float32Array(P.length);
    for (let i = 0; i < P.length / 3; i++) { const v = s.point(own([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), J[i * 4], J[i * 4 + 1], W[i * 4 + 1] / 255); to.set(v, i * 3); if (J[i * 4] === 9 && W[i * 4] > 230 && Math.hypot(...sub(v, grip)) > Math.hypot(...sub(tip, grip))) tip = v; }
    const vao = gl.createVertexArray(), made = [], buffer = (kind, data) => { const b = gl.createBuffer(); made.push(b); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); }; gl.bindVertexArray(vao);
    ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].forEach((name, slot) => { const r = read(A[name]); buffer(gl.ARRAY_BUFFER, slot ? r.data : to); gl.enableVertexAttribArray(slot); if (slot === 3) gl.vertexAttribIPointer(slot, 4, gl.UNSIGNED_BYTE, 0, 0); else gl.vertexAttribPointer(slot, r.n, r.a.componentType, !!r.a.normalized, 0, 0); });
    const r = read(m.indices), mat = doc.materials[m.material]; buffer(gl.ELEMENT_ARRAY_BUFFER, r.data); gl.bindVertexArray(null); triangles += r.a.count / 3;
    return {vao, made, count: r.a.count, type: r.a.componentType, metal: mat.pbrMetallicRoughness.metallicFactor, glow: mat.emissiveFactor ? 1 : 0, dye: mat.name};
  }));
  const m = {parts, grip, tip, triangles, bytes: got.reduce((n, g) => n + g.bytes, 0), parent, clips, basis: skin.joints.map(j => doc.nodes[j].translation), size: s.size, stride: s.stride,
    rest: s.joint.map((j, i) => parent[i] === undefined ? j : sub(j, s.joint[parent[i]])), inverse: s.joint.map(j => pose([0, 0, 0, 1], j.map(v => -v)))}; tinted(m, p); return m;
}
const tinted = (m, p) => { for (const q of m.parts) q.tint = p.colours[q.dye] ? dye(p.colours[q.dye]) : WHITE; };
const wipe = () => { for (const g of mob) drop(g); mob.length = 0; crowd2(); card(null); mark = null; };
const people = characterMenu($('menu'), {
  say,
  async show(p) {                                                       // null: nobody chosen yet
    const n = ++asked; document.body.classList.add('menu'); $('strike').hidden = true; if (play.on) stop(); wipe(); Object.assign(me, {x: 0, z: 0, act: null, hold: false, speed: 0, turn: 0}); if (!person && !hero?.basis) { me.way = 0; cam.way = .35; cam.tip = .1; }
    if (!p) { forget(hero); hero = null; person = null; blank(); say('Pick a place.'); return true; }
    try { const m = await dress(p); if (n !== asked) { forget(m); return false; } forget(hero); hero = m; person = p; me.stats = commonerStats(p); me.hp = me.stats.hp; me.close = Math.max(.42, Math.min(.76, .42 + (p.body.height - .8) * .7)); me.tall = tall = p.body.height / .95; say(p.name || 'A commoner. Drag to turn them round.'); return true; } catch (e) { say('Could not put this character together: ' + e.message); return false; }
  },
  dye(p) { if (hero?.basis) tinted(hero, p); },
  picture() { draw(); const c = gl.canvas, o = document.createElement('canvas'), h = c.height * .92, w = h * .8, mid = c.width * (1 - $('menu').offsetWidth / innerWidth) / 2; o.width = 96; o.height = 120; o.getContext('2d').drawImage(c, mid - w / 2, c.height * .04, w, h, 0, 0, 96, 120); return o.toDataURL('image/jpeg', .8); },
  enter(p) { person = p; document.body.classList.remove('menu'); pick($('cast'), -1); me.stats = commonerStats(p); me.hp = me.stats.hp; me.air = FULL; me.act = null; cam.way = me.way + Math.PI; cam.tip = .36; say(`${p.name} enters the forest with bare hands. ${matchMedia('(pointer:coarse)').matches ? 'Stick to walk, drag to look.' : 'Click to play. G calls a goblin.'}`); },
  others() { $('menu').hidden = true; document.body.classList.remove('menu'); choose(Math.max(0, cast.findIndex(c => c.file === 'hooble'))); },
});
const blank = () => { gl.clearColor(.80, .905, .965, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
$('people').onclick = () => { if ($('sheet').hidden === false) sheet(false); people.open(); };
async function choose(i) {
  shown = i; person = null; me.close = 0; $('strike').hidden = false; pick($('cast'), i); say('Loading…');
  try { const m = await load(cast[i].file); if (shown !== i) return forget(m); forget(hero); hero = m; me.act = null; me.hold = false; me.stats = cast[i].stats; me.hp = me.stats.hp; me.air = FULL; play.guard = null; me.tall = tall = tallOf(cast[i].recipe); const words = JSON.stringify(cast[i].recipe).length;
    say(`${cast[i].recipe.name}: ${words} characters of recipe, ${(m.bytes / 1e6).toFixed(1)} MB. ${matchMedia('(pointer:coarse)').matches ? 'Stick to walk, drag to look. Flick Swing or Block to choose a side.' : 'Click to play. The mouse looks around and picks the side, left button swings, right button blocks, F kicks, Shift dodges. G calls a goblin.'}`); if (!$('sheet').hidden) file(open);
  } catch (e) { say('Could not load this character: ' + e.message); }
}
let open = 0;
async function file(i) {
  open = i; pick($('files'), i); const [, name, about] = FILES[i]; $('about').textContent = about;
  if (!name) { $('text').textContent = JSON.stringify(person ? {...person, picture: undefined} : cast[shown].recipe, null, 2); return; }
  $('text').textContent = 'Loading…'; const goblin = !person && cast[shown].recipe.kind === 'goblin' && name === 'character.py'; if (goblin) $('about').textContent = 'The goblin parts: every hat, nose, ear and boot is one function.';
  const r = await fetch(new URL('code/' + (goblin ? 'goblin.py' : name), base)); if (open === i) { $('text').textContent = r.ok ? await r.text() : 'This file could not be loaded.'; $('text').scrollTop = 0; }
}
const tab = (list, name, f) => { const b = document.createElement('button'); b.textContent = name; b.setAttribute('role', 'tab'); b.onclick = f; list.append(b); };
function sheet(on) { $('sheet').hidden = !on; $('code').setAttribute('aria-expanded', on); if (on) stop(); for (const e of [$('buttons'), $('more'), $('stick')]) e.style.display = on ? 'none' : ''; if (on) file(open); }
$('code').onclick = () => sheet(true); $('close').onclick = () => sheet(false); $('jump').onclick = jump; $('spawn').onclick = spawn; 
// ---- playing: the mouse looks, and the way it last went is the side you swing from or guard
const trail = {x: 0, y: 0, at: 0};
function begin() { if (!play.on) { play.on = true; cam.tip = Math.max(cam.tip, .36); } }
function stop() { play.on = play.free = play.back = false; keys.clear(); guard(null); release(); if (document.pointerLockElement) document.exitPointerLock(); }
function turn(dx, dy, much = .0028) {
  cam.way -= dx * much; cam.tip = Math.max(-.12, Math.min(1.2, cam.tip + dy * much * .7)); if (play.free) return;
  const now = performance.now(), k = Math.exp(-(now - trail.at) / 160); trail.at = now; trail.x = trail.x * k + dx; trail.y = trail.y * k + dy; play.side = stored(play.side, trail.x, trail.y, 8);
}
const free = on => { if (on === play.free || !play.on) return; play.free = on; play.back = !on; };
function pad(b, start, change, end) {                                  // a tap uses the last side; a flick right, left or up picks one
  let at = null, begun = false, wait = 0; const go = from => { clearTimeout(wait); if (!begun) { begin(); start(from || play.side); begun = true; } };
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); at = [e.clientX, e.clientY]; begun = false; wait = setTimeout(go, 130); };
  b.onpointermove = e => { if (!at) return; const x = e.clientX - at[0], y = e.clientY - at[1]; if (Math.hypot(x, y) > 14) { const from = -y > Math.abs(x) ? 'H' : x < 0 ? 'L' : 'R'; play.side = from; begun ? change(from) : go(from); } };
  b.onpointerup = b.onpointercancel = () => { if (!at) return; at = null; go(); end(); };
  b.onclick = e => { if (!e.detail) { begin(); start(play.side); setTimeout(end, 500); } };                              // pressed from the keyboard
}
pad($('swing'), swing, side, release); pad($('block'), guard, guard, () => guard(null));
$('strike').onclick = strike; $('kick').onclick = kick; $('dodge').onclick = dodge; $('away').onclick = shoo;
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (inMenu() || e.target.id === 'text' || e.ctrlKey || e.metaKey) return; if (k === 'alt') { free(true); e.preventDefault(); } if (k === 'escape') { $('sheet').hidden ? stop() : sheet(false); } if (!e.repeat && k === 'g') spawn(); if (!e.repeat && k === 'e') strike(); if (!e.repeat && k === 'f') kick(); if (!e.repeat && k === 'shift') dodge(); if (k === ' ' && e.target.tagName !== 'BUTTON') { jump(); e.preventDefault(); } if (/^(arrow|[wasd]$)/.test(k)) { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'alt') { free(false); e.preventDefault(); } }); addEventListener('blur', () => { keys.clear(); free(false); guard(null); release(); });
{ const s = $('stick'), knob = s.firstElementChild, move = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`; }, end = () => { stick.x = stick.y = 0; knob.style.transform = ''; };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); move(e); }; s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) move(e); }; s.onpointerup = s.onpointercancel = end; }
{ const c = $('view'), down = new Map(); let gap = 0;
  // The browser holds the mouse while you play. It can refuse (window not in front, or just after Esc), so every click asks again until it does; meanwhile the loose mouse still steers.
  const held = () => document.pointerLockElement === c; let had = false;
  const refused = e => { if (held() || !play.on) return; if (e && e.name) play.refused = `${e.name}: ${e.message}`; else play.refused ||= 'refused'; say('The browser did not lock the mouse. Click once more.'); };
  const lock = () => { try { const p = c.requestPointerLock(); if (p) p.catch(refused); } catch (e) { refused(e); } };
  c.addEventListener('touchstart', e => e.preventDefault(), {passive: false}); c.oncontextmenu = e => e.preventDefault();
  c.onmousedown = e => { e.preventDefault(); document.activeElement?.blur?.(); if (inMenu()) return; const fresh = !play.on; if (!held()) lock(); if (fresh) { begin(); return; } if (e.button === 0) swing(); if (e.button === 2) guard(play.side); };
  addEventListener('mouseup', e => { if (e.button === 0) release(); if (e.button === 2) guard(null); });
  addEventListener('mousemove', e => { if (inMenu() && e.buttons && e.target === c) turn(e.movementX, 0, .01); if (play.on && (held() || e.target === c)) turn(e.movementX, e.movementY); });
  document.addEventListener('pointerlockchange', () => { if (held()) { had = true; play.refused = null; say('Mouse locked. Esc gives it back.'); } else if (had) { had = false; stop(); say('Click to play.'); } }); document.addEventListener('pointerlockerror', () => refused());
  c.onpointerdown = e => { if (e.pointerType === 'mouse') return; touch(); c.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  c.onpointermove = e => { const a = down.get(e.pointerId); if (!a) return; if (down.size === 1) { turn(e.clientX - a[0], e.clientY - a[1], .007); } down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) { const [p, q] = [...down.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(gap / d); gap = d; } };
  c.onpointerup = c.onpointercancel = e => { down.delete(e.pointerId); gap = 0; }; const zoom = f => { cam.far = Math.max(1.3, Math.min(4.2, cam.far * f)); }; c.addEventListener('wheel', e => { zoom(Math.exp(e.deltaY * .001)); e.preventDefault(); }, {passive: false}); }
const touch = () => document.body.classList.add('touch'); if (matchMedia('(any-pointer:coarse) and (hover:none)').matches || new URLSearchParams(location.search).has('touch')) touch();
$('sideways').onclick = async () => { try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch { say('Turn your phone sideways.'); } };
async function start() {
  if (!gl) return say('This browser cannot show 3D pictures (it needs WebGL 2).');
  programs(); floor = gl.createVertexArray(); gl.bindVertexArray(floor); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const r = await fetch(new URL('models/index.json', base)); if (!r.ok) return say('No characters yet. Run: python -m code_characters');
  const all = await r.json(); cast = all.filter(c => !c.wild); wild = all.filter(c => c.recipe.kind === 'goblin'); cast.forEach((c, i) => tab($('cast'), c.recipe.name, () => choose(i))); FILES.forEach((f, i) => tab($('files'), f[0], () => file(i)));
  const want = new URLSearchParams(location.search).get('character'), first = Math.max(0, cast.findIndex(c => c.file === (want || 'hooble'))); requestAnimationFrame(step); if (want) await choose(first); else people.open(); wood = await load('forest').catch(() => null);
}
window.viewer = {people, dress, person: () => person, kick, dodge, draw, hero: () => hero, advance, weapon, reach, swing, guard, turn, free, play, begin, stop, release, strike, card, effects, mark: () => mark, me, mob, spawn, shoo, cam, keys, stick, jump, choose, state: () => ({triangles: hero && hero.triangles, forest: !!wood})};
start().catch(e => say('Something went wrong: ' + e.message));
