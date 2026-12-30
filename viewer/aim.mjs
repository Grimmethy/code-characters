// The rules of aiming, for whoever aims: how wide the shot may fall, how it tightens, tires and settles, and how long loading takes.
// Angles are in radians, times in seconds, speeds in metres a second. Nothing here draws or asks the page anything.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mod = v => Math.floor((v - 10) / 2);
/** draw: until it is fully drawn (or steadied). best: the narrowest it gets. hold: how long it stays there. tire: how fast it widens after that, 0 never. settle: how fast
 *  movement wears off. v: how fast it flies. load: seconds to load after a shot. */
export const KINDS = {
  shortbow: {draw: .7, best: .017, hold: 1.2, tire: .05, settle: 2.6, v: 17}, longbow: {draw: 1.15, best: .012, hold: .8, tire: .065, settle: 2.2, v: 21},
  'light crossbow': {draw: .3, best: .014, tire: 0, settle: 5, v: 20, load: 2.4}, 'heavy crossbow': {draw: .35, best: .012, tire: 0, settle: 4.5, v: 23, load: 3.4}, 'hand crossbow': {draw: .25, best: .022, tire: 0, settle: 5.5, v: 17, load: 1.6},
  blowgun: {draw: .3, best: .024, tire: 0, settle: 5, v: 14, load: 1}, dart: {draw: .35, best: .028, tire: 0, settle: 4, v: 14}, sling: {draw: .6, best: .032, tire: 0, settle: 3.5, v: 15}, net: {draw: .35, best: .04, tire: 0, settle: 4, v: 9},
};
export const WIDE = .13, WORST = .2, SLOW = .45;                       // before it is drawn, never wider than this, and how fast you walk while loading
/** How far it is drawn, 0 to 1. */
export const pull = (k, held) => clamp(held / k.draw, 0, 1);
/** When the arms start to tire: the strong last longer. */
export const tired = (k, s) => k.tire ? k.draw + Math.max(.3, k.hold + .25 * mod(s.str)) : Infinity;
/** Half the angle of the circle the shot falls in. sway: what moving and turning have added. */
export function spread(k, held, sway, s) {
  const best = k.best * clamp(1 - .1 * mod(s.dex), .5, 1.5), left = 1 - pull(k, held);
  return Math.min(WORST, best + (WIDE - best) * left * left + Math.max(0, held - tired(k, s)) * k.tire + sway);
}
/** What moving (metres a second) and turning (radians a second) do to the aim: it jumps up with them and wears off when you keep still, sooner for the nimble. */
export function unsettle(k, sway, going, turning, dt, s) {
  const want = Math.min(.14, .1 * going + .035 * turning), rate = want > sway ? 14 : k.settle * Math.max(.5, 1 + .12 * mod(s.dex));
  return sway + (want - sway) * (1 - Math.exp(-rate * dt));
}
/** How hard it hits, for force(): a weak draw does less than an ordinary blow, a full one the most. */
export const might = (k, held) => 1.5 * pull(k, held) - .5;
/** One shot somewhere in the circle, more often near the middle: how far aside and how far up, as angles. */
export const scatter = (wide, roll = Math.random) => { const r = wide * roll(), a = 2 * Math.PI * roll(); return [r * Math.cos(a), r * Math.sin(a)]; };
/** Turn a direction (length 1) aside and up by small angles. */
export function bend([x, y, z], aside, up) {
  const way = Math.atan2(x, z) + aside / Math.max(.2, Math.hypot(x, z)), rise = clamp(Math.asin(clamp(y, -1, 1)) + up, -1.5, 1.5); return [Math.sin(way) * Math.cos(rise), Math.sin(rise), Math.cos(way) * Math.cos(rise)];
}
/** A thumb held away from where it landed turns the view: the further, the faster, and near the middle not at all. dx, dy in pixels; returns how fast, 0 to 1, each way. */
export const REST = 9, FAR = 58, QUICK = 2.1;                          // pixels that do nothing, pixels for full speed, radians a second at full speed
export function lean(dx, dy) { const l = Math.hypot(dx, dy); if (l <= REST) return [0, 0]; const v = Math.min(1, (l - REST) / (FAR - REST)) ** 1.6; return [dx / l * v, dy / l * v]; }
/** How far along the line from `eye` towards `dir` a point is, and how far beside the line it lies. */
export function beside(eye, dir, p) { const d = p.map((v, i) => v - eye[i]), along = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]; return [along, Math.hypot(...d.map((v, i) => v - dir[i] * along))]; }
