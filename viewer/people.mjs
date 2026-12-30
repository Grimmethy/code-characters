// Ten people you can make and keep. Races, sliders, the maths that reshapes a body, and saving. Nothing here draws or asks the page anything.
import {none, honest, armed, shielded} from './shop.mjs';
const U = 1 / 40, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mixed = (a, b, f) => a + (b - a) * f;
export const PLACES = 10, KEY = 'code-characters.people';
/** Body sliders: [words, least, most]. Height is in metres. */
export const BODY = {height: ['Height', .7, 1.55], build: ['Build', .78, 1.35], belly: ['Belly', 0, 1], shoulders: ['Shoulders', .8, 1.3], hips: ['Hips', .8, 1.3], legs: ['Legs', .7, 1.5], arms: ['Arms', .85, 1.25], head: ['Head', .72, 1.15], ears: ['Ears', .6, 1.5], nose: ['Nose', .6, 1.6]};
export const DYES = {skin: 'Skin', hair: 'Hair', eye: 'Eyes', top: 'Top', bottom: 'Bottoms', shoes: 'Shoes', belt: 'Belt', hat: 'Hat', style: 'Class style'};
/** Sliders for one colour: hue in degrees, strength and brightness in percent. */
export const COLOUR = [['Colour', 0, 360], ['Strength', 0, 100], ['Brightness', 6, 96]];
const HAIRS = ['cropped', 'tousled', 'bob', 'long', 'curls', 'ponytail', 'braids', 'topknot', 'mohawk'], CRESTS = ['spikes', 'crown', 'fin'], TALL = ['tousled', 'topknot', 'mohawk', ...CRESTS];
const race = (name, up, pieces, body, colours, more = {}) => ({name, up, pieces, colours, hair: HAIRS, beard: true, body: {height: 1.25, build: 1, belly: .1, shoulders: 1, hips: 1, legs: 1.2, arms: 1.08, head: .84, ears: 1, nose: 1, ...body}, ...more});
/** The nine races of the open rules (SRD 5.1), with what each adds to the ability scores. */
export const RACES = {
  human: race('Human', {str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1}, ['head-human', 'ears-round', 'nose-fine'], {}, {skin: [24, 52, 72], hair: [26, 45, 26], eye: [208, 55, 48]}),
  elf: race('Elf', {dex: 2}, ['head-elf', 'ears-elf', 'nose-fine'], {height: 1.3, build: .86, legs: 1.32, head: .8, shoulders: .92}, {skin: [28, 48, 78], hair: [46, 60, 66], eye: [150, 55, 42]}, {beard: false}),
  halfelf: race('Half-elf', {cha: 2, dex: 1, con: 1}, ['head-half-elf', 'ears-half', 'nose-fine'], {height: 1.27, build: .94, legs: 1.25, head: .82}, {skin: [24, 42, 62], hair: [16, 50, 30], eye: [95, 45, 42]}),
  dwarf: race('Dwarf', {con: 2}, ['head-dwarf', 'ears-round', 'nose-round'], {height: .98, build: 1.24, belly: .3, shoulders: 1.14, legs: .84, arms: 1, head: .95}, {skin: [18, 52, 66], hair: [18, 72, 38], eye: [210, 40, 42]}),
  halfling: race('Halfling', {dex: 2}, ['head-halfling', 'ears-round', 'nose-small', 'fur'], {height: .88, legs: .92, arms: .96, head: 1, belly: .25}, {skin: [24, 58, 68], hair: [28, 58, 30], eye: [30, 55, 34]}),
  gnome: race('Gnome', {int: 2}, ['head-gnome', 'ears-gnome', 'nose-long'], {height: .86, build: .94, legs: .88, arms: .96, head: 1.06}, {skin: [22, 55, 72], hair: [196, 40, 72], eye: [205, 70, 50]}),
  halforc: race('Half-orc', {str: 2, con: 1}, ['head-half-orc', 'ears-half', 'nose-broad'], {height: 1.38, build: 1.17, shoulders: 1.18, legs: 1.2, arms: 1.15, head: .82, ears: .7}, {skin: [92, 20, 48], hair: [220, 12, 13], eye: [38, 70, 42]}),
  tiefling: race('Tiefling', {cha: 2, int: 1}, ['head-tiefling', 'ears-half', 'nose-fine', 'tail'], {height: 1.27, build: .94, legs: 1.25, head: .82}, {skin: [356, 52, 48], hair: [258, 30, 17], eye: [48, 95, 55]}, {horns: ['swept', 'curled', 'short']}),
  dragonborn: race('Dragonborn', {str: 2, cha: 1}, ['head-dragonborn', 'ears-frill'], {height: 1.42, build: 1.15, shoulders: 1.16, legs: 1.2, arms: 1.12, head: .86}, {skin: [18, 58, 42], hair: [32, 40, 28], eye: [46, 92, 52]}, {beard: false, hair: CRESTS}),
};
const CLOTHES = {top: ['shirt', 'tunic', 'vest', 'smock', 'patched'], bottom: ['trousers', 'breeches', 'mended', 'skirt', 'gown'], shoes: ['', 'shoes', 'boots', 'sandals', 'wraps'], belt: ['', 'belt', 'rope', 'sash'], hat: ['', 'cap', 'straw', 'hood', 'scarf', 'pointed', 'feathered', 'leaves', 'circlet', 'headband', 'fur']};
const style = (dye, hat = '', hatDye = null, long = false) => ({dye, hat, hatDye, long});
/** Dressed like one of the twelve classes. Only looks: it changes nothing you can do. Each has its usual colour and hat; all of it can be changed afterwards. */
export const STYLES = {barbarian: style([8, 52, 34], 'fur'), bard: style([338, 52, 40], 'feathered', [338, 52, 36]), cleric: style([44, 26, 84]), druid: style([96, 34, 40], 'leaves'), fighter: style([214, 34, 40]), monk: style([28, 74, 50], 'headband', [8, 62, 40]), paladin: style([216, 58, 42]),
  ranger: style([124, 30, 28], 'hood', [124, 30, 28]), rogue: style([230, 12, 24], 'hood', [230, 12, 20]), sorcerer: style([354, 62, 34], 'circlet', [18, 92, 58], true), warlock: style([282, 34, 26], 'hood', [282, 34, 20], true), wizard: style([232, 50, 38], 'pointed', [232, 50, 34], true)};
STYLES.cleric.long = true;
const DYED = {top: [40, 32, 82], bottom: [30, 30, 36], shoes: [26, 45, 28], belt: [24, 50, 24], hat: [205, 30, 40], style: [214, 34, 40]};
/** What this race can wear or grow, slot by slot. '' is nothing. */
export const choices = r => ({hair: ['', ...RACES[r].hair], ...(RACES[r].beard ? {beard: ['', 'moustache', 'short', 'full', 'forked']} : {}), ...(RACES[r].horns ? {horns: RACES[r].horns} : {}), style: ['', ...Object.keys(STYLES)], ...CLOTHES});
/** Put on a class outfit with its own colour and hat, or take it off. */
export function outfit(p, id) {
  const was = STYLES[p.wear.style], now = STYLES[id]; if (was?.hat && p.wear.hat === was.hat) p.wear.hat = ''; p.wear.style = now ? id : ''; if (!now) return p;
  p.colours.style = [...now.dye]; if (now.hat) { p.wear.hat = now.hat; if (now.hatDye) p.colours.hat = [...now.hatDye]; } return p;
}
/** A fresh commoner. */
export function commoner(r) {
  const k = RACES[r]; return {v: 1, race: r, name: '', gear: none(), body: {...k.body}, wear: {hair: k.hair[r === 'dragonborn' ? 0 : 1], ...(k.beard ? {beard: r === 'dwarf' ? 'full' : ''} : {}), ...(k.horns ? {horns: k.horns[0]} : {}), style: '', top: 'shirt', bottom: 'trousers', shoes: 'shoes', belt: 'rope', hat: ''},
    colours: structuredClone({...DYED, ...k.colours})};
}
/** Another race, keeping the clothes and their colours. */
export function become(p, r) { const n = commoner(r), can = choices(r); for (const s in n.wear) if (s !== 'beard' && s in p.wear && can[s].includes(p.wear[s])) n.wear[s] = p.wear[s]; for (const d in DYED) n.colours[d] = [...p.colours[d]]; n.name = p.name; n.gear = {...none(), ...p.gear}; return n; }
export function anybody(roll = Math.random) {
  const of = a => a[Math.floor(roll() * a.length)], p = commoner(of(Object.keys(RACES))), can = choices(p.race), k = RACES[p.race];
  for (const s in p.wear) p.wear[s] = of(can[s]); if (roll() < .5) p.wear.style = '';
  for (const b in BODY) p.body[b] = clamp(k.body[b] + (roll() - .5) * .5 * (BODY[b][2] - BODY[b][1]) * (b === 'height' ? .5 : 1), BODY[b][1], BODY[b][2]);
  for (const d in p.colours) p.colours[d] = d in DYED ? [Math.round(roll() * 360), Math.round(15 + roll() * 45), Math.round(22 + roll() * 55)] : p.colours[d].map((v, i) => Math.round(clamp(v + (roll() - .5) * [24, 24, 34][i], i ? COLOUR[i][1] : 0, COLOUR[i][2])));
  return p;
}
/** Read a saved person: anything missing or wrong becomes the usual. null when there is nobody. */
export function sound(p) {
  if (!p || typeof p !== 'object' || !Object.hasOwn(RACES, p.race)) return null; const n = commoner(p.race), can = choices(p.race);
  n.name = String(p.name ?? '').slice(0, 24); n.gear = honest(p.gear); for (const s in n.wear) if (can[s].includes(p.wear?.[s])) n.wear[s] = p.wear[s];
  for (const b in BODY) if (Number.isFinite(p.body?.[b])) n.body[b] = clamp(p.body[b], BODY[b][1], BODY[b][2]);
  for (const d in n.colours) if (Array.isArray(p.colours?.[d]) && p.colours[d].length === 3 && p.colours[d].every(Number.isFinite)) n.colours[d] = p.colours[d].map((v, i) => clamp(v, COLOUR[i][1], COLOUR[i][2]));
  if (typeof p.picture === 'string' && p.picture.startsWith('data:image/')) n.picture = p.picture; return n;
}
export function saved(store) { let got = null; try { got = JSON.parse(store.getItem(KEY)); } catch { /* unreadable: start blank */ } const list = Array.isArray(got?.people) ? got.people : []; return {people: Array.from({length: PLACES}, (_, i) => sound(list[i])), last: Number.isInteger(got?.last) ? got.last : -1}; }
export const keep = (store, all) => store.setItem(KEY, JSON.stringify(all));
const HOODS = ['hood', 'fur'], BANDS = ['leaves', 'circlet', 'headband'];             // a band goes round the hair, a hood over it
/** The pieces that make this person, body first. */
export function pieces(p) {
  if (p.own) { const g = p.gear; return [`../${p.own}${g.weapon ? '.bare' : ''}`, ...(g.weapon ? ['weapon-' + g.weapon] : []), ...(shielded(g) ? ['shield'] : [])]; }      // armour counts, but stays under her own clothes
                                             // what is covered is left out, so nothing pokes through
  const w = {...p.wear}, dressed = STYLES[w.style], shod = ['shoes', 'boots'].includes(w.shoes), out = ['body', ...RACES[p.race].pieces.filter(n => !(shod && n === 'fur'))]; if (!shod) out.push('feet');
  if (w.hat && w.hair && (HOODS.includes(w.hat) || TALL.includes(w.hair)) && !BANDS.includes(w.hat)) w.hair = w.hair === 'mohawk' || CRESTS.includes(w.hair) ? '' : 'under';
  if (HOODS.includes(w.hat) && p.race === 'dragonborn') out.splice(out.indexOf('ears-frill'), 1);
  if (dressed) { delete w.top; delete w.belt; if (dressed.long && ['skirt', 'gown'].includes(w.bottom)) w.bottom = 'trousers'; if (!['skirt', 'gown'].includes(w.bottom)) out.push('hem-' + w.style); }
  if (['tunic', 'smock'].includes(w.top) && !['skirt', 'gown'].includes(w.bottom)) out.push('hem-' + w.top);
  const g = p.gear || none(); if (g.weapon) out.push('weapon-' + g.weapon); if (shielded(g)) out.push('shield'); if (g.armour) out.push('armour-' + g.armour);
  return [...out, ...Object.entries(w).filter(([, v]) => v).map(([s, v]) => `${s}-${v}`)];
}
export const mod = v => Math.floor((v - 10) / 2);
/** Somebody finished who belongs to you: her own body and scores, and what she bought. Empty hands hold her tulip. */
export const special = (c, gear) => ({own: c.file, scores: c.stats, name: c.recipe.name, gear: honest(gear), body: {height: .95 * (c.recipe.tall || 1)}, wear: {}, colours: {}});
export function stats(p) {
  if (p.own) { const {str, dex, con, int, wis, cha, hp, ac, sides, bonus, hit} = p.scores, a = armed({str, dex, con, int, wis, cha, hp}, p.gear); return {...a, ac: Math.max(a.ac, ac + (shielded(p.gear) ? 2 : 0)), ...(p.gear.weapon ? {} : {weapon: 'tulip', dice: 1, sides, bonus, hit, effort: 1, quick: 1})}; }
  const s = {str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10}; for (const k in RACES[p.race].up) s[k] += RACES[p.race].up[k]; return armed({...s, hp: 8 + mod(s.con)}, p.gear || none()); }
/** Hue, strength, brightness to the light the page multiplies with. */
export function dye([h, s, l]) { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12, c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return [f(0), f(8), f(4)]; }
export const css = ([h, s, l]) => `hsl(${h} ${s}% ${l}%)`;

/** The body as a function: where every joint goes, and where any point of skin or cloth goes with it. `rest` = the 19 joints of the standard body. x left, y up, z forward, metres. */
export function shape(b, rest) {
  const wide = 1 + (b.build - 1) * .6, deep = 1 + (b.build - 1) * .7, sole = 2 * U, foot = .5 + .5 * b.legs * (.7 + .3 * b.build), hipY = rest[0][1], up = foot * sole + b.legs * (hipY - sole) - hipY;
  const trunk = ([x, y, z]) => { const h = (y - hipY) / U, w = mixed(b.hips, b.shoulders, clamp(h / 7, 0, 1)), front = clamp(z / (3 * U), 0, 1); return [x * w * wide, y + up, z * deep * (.5 + .5 * w) + b.belly * 2.6 * U * front * Math.exp(-(((h - 2.6) / 3) ** 2))]; };
  const joint = rest.map(trunk), thigh = 1 + (b.build - 1) * .8 + (b.hips - 1) * .4, shin = 1 + (b.build - 1) * .5, girth = 1 + (b.build - 1) * .8, hand = .5 + .25 * b.arms + .25 * girth;
  joint[2] = [0, joint[2][1], rest[2][2]]; for (const i of [3, 4]) joint[i] = rest[i].map((v, a) => joint[2][a] + b.head * (v - rest[2][a]));
  for (const i of [13, 16]) { const x = rest[i][0] * b.hips * wide; joint[i] = [x, joint[0][1], rest[i][2]]; joint[i + 1] = [x, foot * sole + b.legs * (rest[i + 1][1] - sole), rest[i + 1][2]]; joint[i + 2] = [x, foot * sole, rest[i + 2][2]]; }
  const axis = {}; for (const i of [7, 10]) for (const j of [i, i + 1]) { const d = rest[j + 1].map((v, a) => v - rest[j][a]), l = Math.hypot(...d); axis[j] = d.map(v => v / l); joint[j + 1] = d.map((v, a) => joint[j][a] + v * b.arms); }
  const by = (p, i, x, y, z) => [joint[i][0] + (p[0] - rest[i][0]) * x, joint[i][1] + (p[1] - rest[i][1]) * y, joint[i][2] + (p[2] - rest[i][2]) * z];
  const moved = (p, i) => {
    if (i < 2 || i === 5 || i === 6) return trunk(p); if (i < 5) return by(p, i, b.head, b.head, b.head);
    if (axis[i]) { const d = p.map((v, a) => v - rest[i][a]), along = d.reduce((n, v, a) => n + v * axis[i][a], 0) * (b.arms - girth); return d.map((v, a) => joint[i][a] + v * girth + axis[i][a] * along); }
    if (i === 9 || i === 12) return by(p, i, hand, hand, hand); if (i === 13 || i === 16) return by(p, i, thigh, b.legs, thigh); if (i === 14 || i === 17) return by(p, i, shin, b.legs, shin); return by(p, i, foot, foot, foot);
  };
  const top = joint[2][1] + b.head * (35 * U - rest[2][1]), size = b.height / top;
  const point = (p, i, j = i, share = 0) => { const a = moved(p, i); if (!share) return a.map(v => v * size); const c = moved(p, j); return a.map((v, k) => (v * (1 - share) + c[k] * share) * size); };
  /** Ears and noses grow from where they are fixed. */
  const own = name => { const ear = name.startsWith('ears'), k = ear ? b.ears : name.startsWith('nose') ? b.nose : 1; return k === 1 ? p => p : p => { const at = ear ? [Math.sign(p[0]) * 4.7 * U, 28.7 * U, -.2 * U] : [0, 27.8 * U, 4.6 * U]; return p.map((v, i) => at[i] + (v - at[i]) * k); }; };
  return {joint: joint.map(j => j.map(v => v * size)), point, own, size, stride: size * b.legs};
}
