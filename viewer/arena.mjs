// The arena: arena.wasm (Rust, from the hexgrid library) decides what is where and who can walk there; this file turns that into things to draw. Nothing here touches the screen.
export const USUAL = {size: 14, hills: .35, bare: .2, trees: .05, seed: 1};
export const LIMITS = {size: [8, 30, 1], hills: [0, .8, .05], bare: [0, 1, .05], trees: [0, .3, .01]};
export const GRASS = 0, DIRT = 1, STONE = 2, [NOTHING, YARD, FENCE, HOUSE, GATE, SCARECROW, HOVEL, DOORSTEP, TREE] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const MODELS = ['house', ...Array.from({length: 8}, (_, i) => 'hovel-' + i), 'hovel-rubble', 'post', 'rail', 'scarecrow', 'rock-1', 'rock-2', 'rock-3', 'tree-1', 'tree-2', 'pine', 'tuft', 'flower', 'mushroom'];
const TILE = 11;                                                        // numbers for each tile, see hexgrid-wasm

/** Settings that make sense, whatever was stored. */
export function tidy(o) {
  const out = {seed: Number.isInteger(o?.seed) && o.seed >= 0 && o.seed < 2 ** 32 ? o.seed : USUAL.seed};
  for (const k in LIMITS) { const [low, high] = LIMITS[k], v = typeof o?.[k] === 'number' && Number.isFinite(o[k]) ? o[k] : USUAL[k]; out[k] = Math.max(low, Math.min(high, k === 'size' ? Math.round(v) : v)); }
  return out;
}
/** Across, wall to wall, in metres. */
export const across = size => Math.round((size - 1) * 2 * Math.sqrt(3));

export async function rules(bytes) {
  const {exports: w} = (await WebAssembly.instantiate(bytes)).instance, list = n => Array.from(new Float32Array(w.memory.buffer, w.list(), n));
  return {
    make(options) {
      const o = tidy(options), flat = list(w.make(o.size, o.seed, 1, o.hills, o.bare, o.trees)), tiles = [];
      for (let i = 0; i < flat.length; i += TILE) tiles.push({x: flat[i], z: flat[i + 1], ground: flat[i + 2], thing: flat[i + 3], y: flat[i + 4], corners: flat.slice(i + 5, i + TILE)});
      const ends = list(w.rails()), rails = []; for (let i = 0; i < ends.length; i += 4) rails.push(ends.slice(i, i + 4));
      const [x, z, low] = list(w.door()), den = tiles.find(t => t.thing === HOVEL);
      return {options: o, tiles, rails, low, door: [x, z], den: [den.x, den.z], inner: 1.5 * o.size - 1.3};      // inner: a circle this big is all inside the wall
    },
    ground: (x, z) => w.ground(x, z),
    walk: (x, z, tx, tz, wide = .2) => list(w.walk(x, z, tx, tz, wide)),
    way: (x, z, tx, tz, wide = .2) => list(w.way(x, z, tx, tz, wide)),
  };
}

const corner = (t, i) => [t.x + Math.cos(i * Math.PI / 3), t.z + Math.sin(i * Math.PI / 3)], key = p => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50);
/** The ground: six triangles a tile, a skirt under the wall and flat land outside. Each point: x, y, z, how near the edge of its tile, how bare. */
export function land(map) {
  const bare = t => t.ground === STONE ? .8 : t.thing === YARD || t.thing === GATE || t.thing === DOORSTEP || t.thing === HOVEL ? .75 : t.ground === DIRT ? 1 : 0, at = new Map(), edges = new Map(), out = [];
  for (const t of map.tiles) for (let i = 0; i < 6; i++) { const k = key(corner(t, i)), s = at.get(k) || [0, 0]; s[0] += bare(t); s[1]++; at.set(k, s); }
  const point = (t, i) => { const p = corner(t, i), s = at.get(key(p)); return [p[0], t.corners[i % 6], p[1], 1, s[0] / s[1]]; };
  for (const t of map.tiles) for (let i = 0; i < 6; i++) {
    const a = point(t, i), b = point(t, i + 1); out.push(t.x, t.y, t.z, 0, bare(t), ...a, ...b);
    const k = [key([a[0], a[2]]), key([b[0], b[2]])].sort().join(); if (!edges.delete(k)) edges.set(k, [a, b]);                    // a side only one tile has is the outside
  }
  const down = p => [p[0], map.low - .1, p[2], 0, 1]; for (const [a, b] of edges.values()) out.push(...a, ...b, ...down(a), ...b, ...down(b), ...down(a));
  const F = 400, l = map.low, far = (x, z) => [x * F, l, z * F, 0, 0]; out.push(...far(-1, -1), ...far(1, -1), ...far(-1, 1), ...far(1, -1), ...far(1, 1), ...far(-1, 1));
  return new Float32Array(out);
}

function dice(seed) { let a = seed >>> 0; return (low = 0, high = 1) => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return low + ((t ^ t >>> 14) >>> 0) / 4294967296 * (high - low); }; }
/** What stands where: for each model a list of x, y, z, turn, and three sizes. The small plants are only for show, so they are made up here. */
export function stand(map, ground) {
  const r = dice(map.options.seed + 77), all = Object.fromEntries(MODELS.map(m => [m, []])), put = (m, x, y, z, turn, a = 1, b = a, c = a) => all[m].push(x, y, z, turn, a, b, c), round = () => r(0, 2 * Math.PI), one = list => list[Math.floor(r(0, list.length))];
  const [dx, dz] = map.den, inward = t => Math.atan2(-t.x, -t.z);
  for (const t of map.tiles) {
    if (t.ground === STONE) { const s = r(1, 1.2); put(one(['rock-1', 'rock-2', 'rock-3']), t.x, t.y - .1, t.z, round(), 1.12, s, 1.12); continue; }
    if (t.thing === HOUSE) put('house', t.x, t.y, t.z, inward(t));
    if (t.thing === HOVEL) for (const m of MODELS) if (m.startsWith('hovel')) put(m, t.x, t.y, t.z, Math.atan2(-dx, -dz));
    if (t.thing === FENCE) put('post', t.x, t.y, t.z, round());
    if (t.thing === SCARECROW) put('scarecrow', t.x, t.y, t.z, inward(t) + Math.PI);
    if (t.thing === TREE) { const s = r(.8, 1.25); put(one(['tree-1', 'tree-2', 'pine']), t.x, t.y, t.z, round(), s); }
    if (t.ground !== GRASS || t.thing === HOUSE || t.thing === HOVEL || t.thing === DOORSTEP) continue;
    for (const [m, share] of t.thing === YARD || t.thing === GATE ? [['tuft', .35]] : [['tuft', .9], ['tuft', .6], ['flower', .12], ['mushroom', .05]]) if (r() < share) { const a = round(), d = Math.sqrt(r()) * .8, x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d; put(m, x, ground(x, z), z, round(), r(.8, 1.4)); }
  }
  for (const [ax, az, bx, bz] of map.rails) { const x = (ax + bx) / 2, z = (az + bz) / 2; put('rail', x, ground(x, z), z, Math.atan2(bx - ax, bz - az), 1, 1, Math.hypot(bx - ax, bz - az)); }
  return all;
}
/** A square of ground heights, for shadows. */
export function heights(map, ground, step = map.options.size > 18 ? .35 : .2) {
  const half = map.options.size * Math.sqrt(3) + 2, n = Math.ceil(2 * half / step) + 1, data = new Float32Array(n * n), inside = map.options.size * Math.sqrt(3) + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * step - half, z = j * step - half; data[j * n + i] = Math.hypot(x, z) > inside ? map.low : ground(x, z); }
  return {n, step, half, data};
}
/** Big things a camera should not be inside: x, z, how wide, how high the top is. */
export const solids = (map, hut = true) => map.tiles.flatMap(t => t.ground === STONE ? [[t.x, t.z, 1, t.y + 2.3]] : t.thing === HOUSE ? [[t.x, t.z, 1.05, t.y + 2.2]] : t.thing === HOVEL && hut ? [[t.x, t.z, 1.1, t.y + 1.5]] : []);
/** How far you can see from a to b before something big is in the way: 1 is all the way. */
export function clear(list, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dz * dz; let best = 1; if (l < 1e-9) return 1;
  for (const [x, z, r, top] of list) { const px = a[0] - x, pz = a[2] - z, h = px * dx + pz * dz, c = px * px + pz * pz - r * r, d = h * h - l * c; if (d <= 0 || c <= 0) continue; const t = (-h - Math.sqrt(d)) / l; if (t > 0 && t < best && a[1] + dy * t < top) best = t; }
  return best;
}
