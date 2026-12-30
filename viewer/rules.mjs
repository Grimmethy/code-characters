// The dice, by the fifth-edition rules (SRD 5.1). `die(n)` gives 1..n; tests hand in their own.
export const die = n => 1 + Math.floor(Math.random() * n);
export const ROUND = 6;                                                // seconds

/** One attack roll. With advantage: two d20, the higher counts. 20 always hits and doubles the dice, 1 always misses. */
export function attack(by, target, advantage = false, roll = die) {
  const d20 = advantage ? [roll(20), roll(20)] : [roll(20)], best = Math.max(...d20), total = best + by.hit;
  const crit = best === 20, hit = crit || (best !== 1 && total >= target.ac);
  let damage = 0; if (hit) { damage = by.bonus; for (let i = crit ? 2 : 1; i--;) damage += roll(by.sides); damage = Math.max(0, damage); }
  return {d20, best, total, crit, hit, damage};
}
const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);
export const words = (r, by, target) => `${r.d20.length > 1 ? `True Strike: ${r.d20.join(' and ')}, so ` : ''}${r.best} ${signed(by.hit)} = ${r.total} against armour ${target.ac}: ${r.crit ? `critical hit, ${r.damage} damage!` : r.hit ? `hit, ${r.damage} damage.` : 'miss.'}`;
export const mod = n => signed(Math.floor((n - 10) / 2));
const HITS = ['Bonk!', 'Whack!', 'Smack!', 'Thwack!', 'Pow!', 'Biff!', 'Whomp!'], METAL = ['Clang!', 'Bong!', 'Clonk!'], MISS = ['Whiff!', 'Swish!', 'Whoosh!'], CRIT = ['KA-BONK!', 'KRAKK!', 'WHAMMO!'];
export const shout = (r, target, roll = die) => { const l = !r.hit ? MISS : r.crit ? CRIT : target.metal ? METAL : HITS; return l[roll(l.length) - 1]; };
