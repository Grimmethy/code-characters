// The rules of a blow. The swing decides whether it touches; the d20 (fifth-edition rules, SRD 5.1) decides whether it lands clean.
// `die(n)` gives 1..n; tests hand in their own.
export const die = n => 1 + Math.floor(Math.random() * n);
export const ROUND = 6;                                                // seconds
export const WIND = .26, HIT = .46, OVER = .66;                        // moments in a swing: wound up, square on, spent
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How well the blow is timed: 1 when it meets the target square on, 0 while winding up and once it is spent. */
export const sweet = u => u <= WIND || u >= OVER ? 0 : u < HIT ? (u - WIND) / (HIT - WIND) : (OVER - u) / (OVER - HIT);
/** How long the swing was held back, as 0 (quick) to 1 (everything you have). */
export const power = held => clamp((held - .2) / .7, 0, 1);
/** Running at each other makes a blow count for more, backing away for less. In metres a second. */
export const speed = closing => 1 + .5 * clamp(closing / 1.5, -1, 1);
/** Does the weapon (from `a` to `b`) touch someone standing at x, z? */
export function touches(a, b, {x, z, tall}, thick = .09) {
  for (let i = 0; i <= 8; i++) { const f = i / 8, p = a.map((v, j) => v + (b[j] - v) * f); if (Math.hypot(p[0] - x, p[2] - z, Math.max(0, p[1] - tall * 1.05, .08 - p[1])) < .28 * tall + thick) return true; }
  return false;
}
/** A guard on the right side stops any swing, however strong. A swing from my right comes in on your left. `turned`: how far (radians) you look away from me. */
export const facing = {R: 'L', L: 'R', H: 'H'};
export const guarded = (guard, from, turned) => guard === facing[from] && Math.abs(turned) < 1.3;

/** The side the mouse went last, from its latest movement. Too little, or downwards, changes nothing. */
export const stored = (last, x, y, least = 12) => Math.hypot(x, y) < least ? last : -y > Math.abs(x) ? 'H' : Math.abs(x) < y ? last : x < 0 ? 'L' : 'R';
/** How near an attacker must be, in metres, before you can tell the side: further for the perceptive. */
// A wisdom that is not a finite number is read as the neutral 10, so the result is always finite.
export const sight = wisdom => Math.max(.8, 1.4 + .4 * Math.floor(((Number.isFinite(wisdom) ? wisdom : 10) - 10) / 2));

// Breath: 100 is fresh. Swinging, dodging and kicking cost it, and so does having your blow stopped. A guard always holds, out of breath or not.
export const FULL = 100, COST = {swing: 10, heavy: 12, stopped: 8, dodge: 28, kick: 16, raise: 4, goblinSwing: 25, goblinBlock: 22, goblinHeavy: 14}, OPEN = 1.2;
/** Breath comes back after a moment's rest; half as fast behind a guard. Returns [breath, rest still needed]. */
export const breathe = (air, rest, dt, guarding = false, rate = 26) => rest > 0 ? [air, Math.max(0, rest - dt)] : [Math.min(FULL, air + rate * dt * (guarding ? .5 : 1)), 0];
/** A guard that has only just gone up (seconds since) does more than stop the blow: it throws the attacker open. */
export const parried = up => up > .1 && up < .3;

/** True Strike, while it is switched on, takes a little mana from every swing. Without enough left the swing is an ordinary one. Returns [mana left, whether it worked]. */
export const MANA = {full: 100, strike: 12, back: 4};                  // back: a second
export const channel = (mana, on) => on && mana >= MANA.strike ? [mana - MANA.strike, true] : [mana, false];

const bonus = n => Math.floor((n - 10) / 2);
/** What somebody casts with: the score their class names (`casts`). Until characters have a class it is the best of intelligence, wisdom and charisma. */
export const casting = s => bonus(s.casts ? s[s.casts] : Math.max(s.int, s.wis, s.cha));
/** A blow with True Strike: the casting modifier takes the place of the weapon's own, for hitting and for damage. Still one die. */
export const struck = s => ({...s, hit: 2 + casting(s), bonus: casting(s)});

/** One attack roll. With advantage: two d20, the higher counts. 20 is always clean and doubles the dice, 1 never is. Touching always costs at least 1. */
export function attack(by, target, {advantage = false, force = 1} = {}, roll = die) {
  const d20 = advantage ? [roll(20), roll(20)] : [roll(20)], best = Math.max(...d20), total = best + by.hit;
  const crit = best === 20, clean = crit || (best !== 1 && total >= target.ac);
  let damage = 1; if (clean) { damage = by.bonus; for (let i = (by.dice ?? 1) * (crit ? 2 : 1); i--;) damage += roll(by.sides); damage = Math.max(1, Math.round(damage * force)); }
  return {d20, best, total, crit, clean, damage};
}
/** What everything about the swing adds up to: held back, well timed, running in. */
export const force = (held, timing, closing) => (1 + .5 * held) * (.6 + .4 * timing) * speed(closing);

const signed = n => (n < 0 ? '−' : '+') + ' ' + Math.abs(n);
export const words = (r, by, target, why = '') => `${why && why + ': '}${r.d20.length > 1 ? `${r.d20.join(' and ')}, so ` : ''}${r.best} ${signed(by.hit)} = ${r.total} against armour ${target.ac}: ${r.crit ? 'critical hit' : r.clean ? 'clean hit' : 'glancing'}, ${r.damage} damage.`;
export const mod = n => { const m = Math.floor((n - 10) / 2); return (m < 0 ? '−' : '+') + Math.abs(m); };
const SHOUTS = {clean: ['Bonk!', 'Whack!', 'Smack!', 'Thwack!', 'Pow!', 'Biff!', 'Whomp!'], metal: ['Clang!', 'Bong!', 'Clonk!'], crit: ['KA-BONK!', 'KRAKK!', 'WHAMMO!'], glancing: ['Bip!', 'Tap!', 'Plink!'], parry: ['Nope!', 'Denied!', 'Not today!'], kick: ['Boot!', 'Punt!', 'Thud!'], ouch: ['Ouch!', 'Oof!', 'Yowch!'], blocked: ['Clack!', 'Thunk!', 'Tok!'], miss: ['Whiff!', 'Swish!', 'Whoosh!']};
export const shout = (kind, roll = die) => SHOUTS[kind][roll(SHOUTS[kind].length) - 1];
