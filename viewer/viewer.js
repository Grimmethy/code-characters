// Shows a character made by code_characters and lets you drive it. No libraries: it reads the .glb files itself.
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
let solid, ground;
function programs() {
  solid = program(`layout(location=0)in vec3 P;layout(location=1)in vec3 N;layout(location=2)in vec4 C;layout(location=3)in uvec4 J;layout(location=4)in vec4 W;
   uniform mat4 view,place,bones[20];uniform bool alive,shade;out vec3 n,c,w;
   void main(){ mat4 m=alive?bones[J.x]*W.x+bones[J.y]*W.y:mat4(1.); m=place*m; vec4 q=m*vec4(P,1.); if(shade){ q.xz-=vec2(.55,.6)/.9*q.y; q.y=.004; } w=q.xyz; n=mat3(m)*N; c=C.rgb; gl_Position=view*q; }`,
  `in vec3 n,c,w;uniform vec3 eye;uniform float metal,glow;uniform bool shade;out vec4 o;${LIGHT}${FOG}
   void main(){ if(shade){ o=vec4(.03,.07,.02,.38); return; } vec3 v=normalize(eye-w); vec3 r=glow>.5?c*1.9+.12:lit(c,normalize(n),v,metal); o=vec4(show(fog(r,distance(eye,w))),1.); }`);
  ground = program(`layout(location=0)in vec2 P;uniform mat4 view;uniform vec3 eye;out vec3 w;void main(){ w=vec3(P.x*60.+eye.x,0.,P.y*60.+eye.z); gl_Position=view*vec4(w,1.); }`,
  `in vec3 w;uniform vec3 eye;out vec4 o;${LIGHT}${FOG} float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
   float s(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
   void main(){ float a=s(w.xz*.9)*.6+s(w.xz*3.1)*.4, b=s(w.xz*.35+9.); vec3 c=mix(vec3(.115,.275,.07),vec3(.20,.39,.10),a); c=mix(c,vec3(.34,.24,.13),smoothstep(.60,.70,b+.10*a)); c*=.92+.16*s(w.xz*24.); o=vec4(show(fog(lit(c,vec3(0,1,0),normalize(eye-w),0.)*.86,distance(eye,w))),1.); }`);
}

// ---- reading a .glb file
async function load(file) {
  const got = await fetch(new URL('models/' + file + '.glb', base)); if (!got.ok) throw Error(`${file}.glb: ${got.status}`);
  const buf = await got.arrayBuffer(), size = new DataView(buf).getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, size))), start = 28 + size;
  const kinds = {5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array}, wide = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};
  const read = i => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView]; return {a, n: wide[a.type], data: new kinds[a.componentType](buf, start + v.byteOffset, a.count * wide[a.type])}; };
  const parts = doc.meshes[0].primitives.map(p => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const made = [];
    ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].forEach((name, slot) => {
      if (!(name in p.attributes)) return; const r = read(p.attributes[name]), b = gl.createBuffer(); made.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, r.data, gl.STATIC_DRAW); gl.enableVertexAttribArray(slot);
      if (slot === 3) gl.vertexAttribIPointer(slot, 4, gl.UNSIGNED_BYTE, 0, 0); else gl.vertexAttribPointer(slot, r.n, r.a.componentType, !!r.a.normalized, 0, 0);
    });
    const r = read(p.indices), b = gl.createBuffer(); made.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.data, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const m = doc.materials[p.material]; return {vao, made, count: r.a.count, type: r.a.componentType, metal: m.pbrMetallicRoughness.metallicFactor, glow: m.emissiveFactor ? 1 : 0};
  });
  const model = {parts, bytes: buf.byteLength, triangles: parts.reduce((n, p) => n + p.count / 3, 0)};
  if (doc.skins) {
    const inv = read(doc.skins[0].inverseBindMatrices).data; model.inverse = doc.skins[0].joints.map((_, i) => inv.slice(i * 16, i * 16 + 16)); model.parent = [];
    doc.nodes.forEach((n, i) => (n.children || []).forEach(c => { model.parent[c] = i; })); model.rest = doc.skins[0].joints.map(j => doc.nodes[j].translation); model.clips = {};
    for (const a of doc.animations) { const c = {tracks: {}}; for (const ch of a.channels) { const s = a.samplers[ch.sampler]; c.time = read(s.input).data; c.tracks[ch.target.node + ch.target.path[0]] = read(s.output); } c.length = c.time.at(-1); model.clips[a.name] = c; }
  }
  return model;
}
const forget = m => m && m.parts.forEach(p => { gl.deleteVertexArray(p.vao); p.made.forEach(b => gl.deleteBuffer(b)); });

// ---- movement
function sample(clip, bone, what, t) { const k = clip.tracks[bone + what]; if (!k) return null; const f = t / clip.length * (clip.time.length - 1), i = Math.min(Math.floor(f), clip.time.length - 2), at = j => Array.from(k.data.subarray(j * k.n, j * k.n + k.n)); return mix(at(i), at(i + 1), f - i, what === 'r'); }
function bones(m, list) {                                              // list: [movement, moment, how much]
  const world = [], out = new Float32Array(m.rest.length * 16);
  m.rest.forEach((rest, i) => {
    let q = null, t = null, sum = 0;
    for (const [name, at, share] of list) { if (share < .001) continue; const c = m.clips[name], a = sample(c, i, 'r', at), b = sample(c, i, 't', at) || rest; sum += share; q = q ? mix(q, a, share / sum, true) : a; t = t ? mix(t, b, share / sum) : b; }
    const own = pose(q, t); world[i] = m.parent[i] === undefined ? own : mul(world[m.parent[i]], own); out.set(mul(world[i], m.inverse[i]), i * 16);
  });
  return out;
}

const me = {x: 0, z: 0, way: 0, speed: 0, idle: 0, run: 0, jump: -1}, cam = {way: .5, tip: .16, far: 2.9, x: 0, z: 0}, keys = new Set(), stick = {x: 0, y: 0};
const RUN = 27.2 / 40 / .66 * 1.0;                                     // metres a second at which the feet do not slide
let hero, wood, drawing = false, tall = 1;
function wish() {
  let x = stick.x, y = stick.y; const on = (...k) => k.some(n => keys.has(n));
  if (on('a', 'arrowleft')) x -= 1; if (on('d', 'arrowright')) x += 1; if (on('w', 'arrowup')) y -= 1; if (on('s', 'arrowdown')) y += 1;
  const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l, 1] : [x, y, l];
}
const jump = () => { if (me.jump < 0 && hero) me.jump = 0; };
let before = 0;
function step(now) {
  requestAnimationFrame(step); const dt = Math.min(.05, (now - before) / 1000 || 0); before = now; if (!hero) return;
  const [x, y, l] = wish(), pace = l < .15 ? 0 : Math.max(.55, l);
  if (pace) { const goal = Math.atan2(x, y) + cam.way; let d = (goal - me.way) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; me.way += d * (1 - Math.exp(-9 * dt)); }
  me.speed = ease(me.speed, pace, 8, dt); const go = me.speed * RUN * tall * 1.45; me.x += Math.sin(me.way) * go * dt; me.z += Math.cos(me.way) * go * dt;
  const r = Math.hypot(me.x, me.z); if (r > 4.1) { me.x *= 4.1 / r; me.z *= 4.1 / r; }                             // stay in the clearing
  me.idle = (me.idle + dt) % hero.clips.idle.length; me.run = (me.run + dt * Math.max(.6, me.speed) * 1.45) % hero.clips.run.length;
  if (me.jump >= 0 && (me.jump += dt) >= hero.clips.jump.length) me.jump = -1;
  cam.x = ease(cam.x, me.x, 6, dt); cam.z = ease(cam.z, me.z, 6, dt); draw();
}
function draw() {
  const c = gl.canvas, s = Math.min(devicePixelRatio || 1, 2), W = Math.round(c.clientWidth * s), H = Math.round(c.clientHeight * s); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const open = !$('sheet').hidden, side = open && innerWidth >= 800; gl.viewport(side ? -W * .23 : 0, open && !side ? H * .28 : 0, W, H); gl.clearColor(.80, .905, .965, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
  const to = [cam.x, .56, cam.z], far = cam.far * Math.max(1, .8 / Math.sqrt(W / H)), eye = [cam.x + Math.sin(cam.way) * Math.cos(cam.tip) * far, .56 + Math.sin(cam.tip) * far, cam.z + Math.cos(cam.way) * Math.cos(cam.tip) * far], view = mul(lens(.72, W / H, .05, 90), look(eye, to));
  gl.useProgram(ground.p); gl.uniformMatrix4fv(ground.at.view, false, view); gl.uniform3fv(ground.at.eye, eye); gl.bindVertexArray(floor); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.useProgram(solid.p); gl.uniformMatrix4fv(solid.at.view, false, view); gl.uniform3fv(solid.at.eye, eye);
  const all = (m, place, b, shade) => { gl.uniformMatrix4fv(solid.at.place, false, place); gl.uniform1i(solid.at.alive, b ? 1 : 0); gl.uniform1i(solid.at.shade, shade ? 1 : 0); if (b) gl.uniformMatrix4fv(solid.at.bones, false, b); for (const p of m.parts) { gl.uniform1f(solid.at.metal, p.metal); gl.uniform1f(solid.at.glow, p.glow); gl.bindVertexArray(p.vao); if (!b) gl.vertexAttribI4ui(3, 0, 0, 0, 0); gl.drawElements(gl.TRIANGLES, p.count, p.type, 0); } };
  const still = pose([0, 0, 0, 1], [0, 0, 0]), at = pose([0, Math.sin(me.way / 2), 0, Math.cos(me.way / 2)], [me.x, 0, me.z]);
  const u = me.jump < 0 ? 0 : Math.min(1, Math.min(me.jump, hero.clips.jump.length - me.jump) / .09), run = Math.min(1, me.speed * 1.6), b = bones(hero, [['idle', me.idle, (1 - run) * (1 - u)], ['run', me.run, run * (1 - u)], ['jump', Math.max(0, me.jump), u]]);
  if (wood) all(wood, still, null); all(hero, at, b);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);   // each spot of shadow once
  if (wood) all(wood, still, null, true); all(hero, at, b, true); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.bindVertexArray(null); if (!drawing) { drawing = true; document.body.dataset.ready = '1'; }
}
let floor;

// ---- the cast, the code and the controls
let cast = [], shown = 0;
const FILES = [['Recipe', null, 'Every setting of this character. Change one and you get somebody else.'], ['Shapes', 'shapes.py', 'The building blocks: lumps, tubes, turned shapes and rings.'], ['Character', 'character.py', 'Turns a recipe into a figure, piece by piece.'], ['Movement', 'rig.py', 'The bones, and how they run, breathe and jump.']];
function pick(list, i) { [...list.children].forEach((b, j) => b.setAttribute('aria-selected', i === j)); }
async function choose(i) {
  shown = i; pick($('cast'), i); say('Loading…');
  try { const m = await load(cast[i].file); if (shown !== i) return forget(m); forget(hero); hero = m; tall = cast[i].recipe.tall || 1; const words = JSON.stringify(cast[i].recipe).length;
    say(`${cast[i].recipe.name}: ${words} characters of recipe, ${(m.bytes / 1e6).toFixed(1)} MB. ${matchMedia('(pointer:coarse)').matches ? 'Use the stick to run, drag to look around.' : 'Arrow keys to run, space to jump, drag to look around.'}`); if (!$('sheet').hidden) file(open);
  } catch (e) { say('Could not load this character: ' + e.message); }
}
let open = 0;
async function file(i) {
  open = i; pick($('files'), i); const [, name, about] = FILES[i]; $('about').textContent = about;
  if (!name) { $('text').textContent = JSON.stringify(cast[shown].recipe, null, 2); return; }
  $('text').textContent = 'Loading…'; const r = await fetch(new URL('code/' + name, base)); if (open === i) { $('text').textContent = r.ok ? await r.text() : 'This file could not be loaded.'; $('text').scrollTop = 0; }
}
const tab = (list, name, f) => { const b = document.createElement('button'); b.textContent = name; b.setAttribute('role', 'tab'); b.onclick = f; list.append(b); };
function sheet(on) { $('sheet').hidden = !on; $('code').setAttribute('aria-expanded', on); $('buttons').hidden = on; $('stick').hidden = on; for (const e of [$('buttons'), $('stick')]) e.style.display = on ? 'none' : ''; if (on) file(open); }
$('code').onclick = () => sheet(true); $('close').onclick = () => sheet(false); $('jump').onclick = jump;
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.target.id === 'text' || e.ctrlKey || e.metaKey) return; if (k === 'escape') sheet(false); if (k === ' ' && e.target.tagName !== 'BUTTON') { jump(); e.preventDefault(); } if (/^(arrow|[wasd]$)/.test(k)) { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
{ const s = $('stick'), knob = s.firstElementChild, move = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`; }, end = () => { stick.x = stick.y = 0; knob.style.transform = ''; };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); move(e); }; s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) move(e); }; s.onpointerup = s.onpointercancel = end; }
{ const c = $('view'), down = new Map(); let gap = 0;
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  c.onpointermove = e => { const a = down.get(e.pointerId); if (!a) return; if (down.size === 1) { cam.way -= (e.clientX - a[0]) * .008; cam.tip = Math.max(.02, Math.min(1.2, cam.tip + (e.clientY - a[1]) * .005)); } down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) { const [p, q] = [...down.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(gap / d); gap = d; } };
  c.onpointerup = c.onpointercancel = e => { down.delete(e.pointerId); gap = 0; }; const zoom = f => { cam.far = Math.max(1.3, Math.min(4.2, cam.far * f)); }; c.addEventListener('wheel', e => { zoom(Math.exp(e.deltaY * .001)); e.preventDefault(); }, {passive: false}); }
async function start() {
  if (!gl) return say('This browser cannot show 3D pictures (it needs WebGL 2).');
  programs(); floor = gl.createVertexArray(); gl.bindVertexArray(floor); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const r = await fetch(new URL('models/index.json', base)); if (!r.ok) return say('No characters yet. Run: python -m code_characters');
  cast = await r.json(); cast.forEach((c, i) => tab($('cast'), c.recipe.name, () => choose(i))); FILES.forEach((f, i) => tab($('files'), f[0], () => file(i)));
  const want = new URLSearchParams(location.search).get('character'), first = Math.max(0, cast.findIndex(c => c.file === (want || 'hooble'))); requestAnimationFrame(step); await choose(first); wood = await load('forest').catch(() => null);
}
window.viewer = {me, cam, keys, stick, jump, choose, state: () => ({triangles: hero && hero.triangles, forest: !!wood})};
start().catch(e => say('Something went wrong: ' + e.message));
