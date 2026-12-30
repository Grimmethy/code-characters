// The goblin hovel has hit points and comes apart in eight pieces, top first. Nothing here draws or asks the page anything.
/** A big, sturdy thing in the open rules (SRD 5.1) has 5d10 hit points, 27 on average; hide and thatch have armour class 11. */
export const PIECES = 8, HUT = {hp: 27, ac: 11};
/** How many pieces are off when this many hit points are left. The last goes with the last point. */
export const off = (hp, most = HUT.hp) => hp <= 0 ? PIECES : Math.min(PIECES - 1, Math.floor((1 - hp / most) * PIECES));
/** A new hovel at x, y, z. `tall` says how near a weapon must come, the way it does for a goblin. */
export const raise = (x, y, z) => ({hut: true, name: 'The hovel', x, y, z, tall: 3.6, hp: HUT.hp, stats: {...HUT, metal: false}, shake: 0, bits: []});
/** Takes `n` points off. Returns which pieces come loose. */
export function batter(h, n) { const was = off(h.hp); h.hp = Math.max(0, h.hp - n); h.shake = .35; return Array.from({length: off(h.hp) - was}, (_, i) => was + i); }
/** A loose piece on its way: mid = where its middle was, away = which way is out. */
export const loose = (i, mid, away, r = Math.random) => ({i, mid, at: [...mid], v: [Math.sin(away) * (1.2 + r()), 2.2 + 1.6 * r(), Math.cos(away) * (1.2 + r())], spin: 0, turns: (r() < .5 ? -1 : 1) * (2 + 2 * r()), axis: away + Math.PI / 2, rest: 0, gone: false});
/** It flies, lands, lies a while and sinks away. */
export function tumble(b, dt, floor) {
  if (b.gone) return; if (b.rest) { b.rest += dt; if (b.rest > 5) b.at[1] -= dt * .35; b.gone = b.rest > 8; return; }
  b.v[1] -= 9.8 * dt; for (let k = 0; k < 3; k++) b.at[k] += b.v[k] * dt; b.spin += b.turns * dt; if (b.v[1] < 0 && b.at[1] < floor + .22) { b.at[1] = floor + .22; b.rest = .001; }
}
