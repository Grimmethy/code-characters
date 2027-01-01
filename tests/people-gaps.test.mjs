import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from '../viewer/people.mjs';

const U = 1 / 40;
const REST = [[0, .2, 15.5], [0, .2, 17], [0, -.3, 24.6], [0, .6, 33], [0, .6, 37.5], [0, 3, 21], [8.8, 3.7, 20.1], [-3, .2, 23.2], [-7.5, -1.6, 18.7], [-9.6, -4.6, 19.6], [3, .2, 23.2], [7.1, -1.6, 18.4], [3.75, -4, 20.4], [-2.75, .2, 15.5], [-2.75, .2, 8.6], [-2.75, .2, 2], [2.75, .2, 15.5], [2.75, .2, 8.6], [2.75, .2, 2]].map(([x, y, z]) => [x * U, z * U, -y * U]);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const nearAll = (got, want, e) => { assert.equal(got.length, want.length); want.forEach((w, i) => near(got[i], w, e)); };
const recorder = (text = null) => ({keys: [], text, getItem(k) { this.keys.push(['get', k]); return this.text; }, setItem(k, v) { this.keys.push(['set', k]); this.text = v; }});

test('line 4: people are kept under exactly one key', () => {
  assert.equal(P.KEY, 'code-characters.people');
  const s = recorder(), all = P.saved(s); P.keep(s, all); P.saved(s);
  assert.deepEqual(s.keys, [['get', 'code-characters.people'], ['set', 'code-characters.people'], ['get', 'code-characters.people']]);
});

test('lines 16 and 20: the two half races are named and built as they should be', () => {
  assert.equal(P.RACES.halfelf.name, 'Half-elf');
  assert.deepEqual(P.RACES.halfelf.pieces, ['head-half-elf', 'ears-half', 'nose-fine']);
  assert.equal(P.RACES.halforc.name, 'Half-orc');
  assert.deepEqual(P.RACES.halforc.pieces, ['head-half-orc', 'ears-half', 'nose-broad']);
  assert.deepEqual(P.pieces(P.commoner('halfelf')).slice(0, 4), ['body', 'head-half-elf', 'ears-half', 'nose-fine']);
  assert.deepEqual(P.pieces(P.commoner('halforc')).slice(0, 4), ['body', 'head-half-orc', 'ears-half', 'nose-broad']);
});

test('line 35: a class hat goes when the class changes, a hat you chose stays', () => {
  const p = P.commoner('human'); P.outfit(p, 'wizard'); assert.equal(p.wear.hat, 'pointed');
  P.outfit(p, 'fighter'); assert.equal(p.wear.hat, '');
  const q = P.commoner('human'); P.outfit(q, 'wizard'); q.wear.hat = 'straw'; P.outfit(q, 'fighter'); assert.equal(q.wear.hat, 'straw');
  const r = P.commoner('human'); r.wear.hat = 'cap'; P.outfit(r, 'fighter'); assert.equal(r.wear.hat, 'cap');
});

test('line 48: anybody moves height half as far as the other sliders', () => {
  const p = P.anybody(() => .99);
  assert.equal(p.race, 'dragonborn');
  near(p.body.height, 1.42 + .49 * .5 * (1.55 - .7) * .5);
  near(p.body.belly, .1 + .49 * .5 * 1);
  near(p.body.legs, 1.2 + .49 * .5 * (1.5 - .7));
});

test('line 65: a finished person is her own file plus what she holds', () => {
  const gear = {...P.commoner('human').gear, weapon: 'club', weapons: ['club'], shield: true};
  assert.deepEqual(P.pieces({own: 'tulip', gear}), ['../tulip.bare', 'weapon-club', 'shield']);
  assert.deepEqual(P.pieces({own: 'tulip', gear: P.commoner('human').gear}), ['../tulip']);
});

test('line 69: only a hooded dragonborn loses the frill', () => {
  const d = P.commoner('dragonborn'); assert.ok(P.pieces(d).includes('ears-frill'));
  d.wear.hat = 'hood'; assert.ok(!P.pieces(d).includes('ears-frill')); assert.ok(P.pieces(d).includes('head-dragonborn'));
  const e = P.commoner('elf'); e.wear.hat = 'hood';
  const n = P.pieces(e); assert.ok(n.includes('ears-elf') && n.includes('nose-fine') && n.includes('head-elf'));
  const h = P.commoner('human'); h.wear.hat = 'fur'; assert.ok(P.pieces(h).includes('nose-fine'));
});

test('line 70: only a long class outfit turns a skirt into trousers', () => {
  const f = P.commoner('human'); P.outfit(f, 'fighter'); f.wear.bottom = 'skirt';
  let n = P.pieces(f); assert.ok(n.includes('bottom-skirt')); assert.ok(!n.includes('hem-fighter')); assert.ok(!n.some(x => x.startsWith('top-') || x.startsWith('belt-')));
  const w = P.commoner('human'); P.outfit(w, 'wizard'); w.wear.bottom = 'gown';
  n = P.pieces(w); assert.ok(n.includes('bottom-trousers') && !n.includes('bottom-gown') && n.includes('hem-wizard'));
  w.wear.bottom = 'breeches'; assert.ok(P.pieces(w).includes('bottom-breeches')); assert.ok(P.pieces(w).includes('hem-wizard'));
});

test('lines 72 and 80: gear is read when present and is empty when missing', () => {
  const g = {weapon: 'club', weapons: ['club'], shield: true, armour: 'leather', potions: 0};
  const p = P.commoner('human'); p.gear = g;
  const n = P.pieces(p); assert.ok(n.includes('weapon-club') && n.includes('armour-leather') && n.includes('shield'));
  const s = P.stats(p); assert.equal(s.weapon, 'club');
  delete p.gear; const m = P.pieces(p); assert.ok(!m.some(x => /^(weapon|armour)-/.test(x)) && !m.includes('shield'));
  const t = P.stats(p); assert.equal(t.weapon, 'fists'); assert.equal(t.hp, 8); assert.equal(t.ac, 10);
  const q = P.commoner('dwarf'); delete q.gear; assert.equal(P.stats(q).hp, 8 + 1);
});

const scores = {str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, hp: 5, ac: 15, sides: 3, bonus: 2, hit: 4};
const girl = (gear, tall) => P.special({file: 'tulip', stats: scores, recipe: {name: 'Tulip', ...(tall ? {tall} : {})}}, gear);

test('line 77: her height is .95 of a metre, taller by her own factor', () => {
  near(girl(undefined).body.height, .95); near(girl(undefined, 1.2).body.height, 1.14);
});

test('line 79: a shield adds two to her armour class, never takes it away', () => {
  const shield = {...P.commoner('human').gear, shield: true};
  assert.equal(P.stats(girl(shield)).ac, 17);
  assert.equal(P.stats(girl(undefined)).ac, 15);
  assert.equal(P.stats(girl(undefined)).weapon, 'tulip');
});

test('line 82: the colour curve switches at exactly .04045', () => {
  const lo = P.dye([0, 0, 4.045]); lo.forEach(v => near(v, .04045 / 12.92, 1e-12));
  near(P.dye([0, 0, 4])[0], .04 / 12.92, 1e-12);
  near(P.dye([0, 0, 50])[0], ((.5 + .055) / 1.055) ** 2.4, 1e-12);
});

const BODY = {height: 1.1, build: 1.2, belly: .5, shoulders: 1.2, hips: 1.1, legs: 1.3, arms: 1.2, head: .9, ears: 1.3, nose: 1.4};
const JOINTS = [0, 0.571033, -0.00686, 0, 0.614015, -0.00693, 0, 0.831791, 0.008596, 0, 1.048421, -0.014614, 0, 1.164473, -0.014614, 0, 0.728634, -0.106749, 0.329223, 0.702845, -0.13088, -0.115536, 0.791674, -0.007187, -0.270272, 0.636939, 0.054708, -0.342482, 0.667886, 0.157865, 0.115536, 0.791674, -0.007187, 0.256518, 0.626623, 0.054708, 0.141325, 0.695394, 0.137234, -0.097082, 0.571033, -0.005731, -0.097082, 0.313999, -0.005731, -0.097082, 0.068141, -0.005731, 0.097082, 0.571033, -0.005731, 0.097082, 0.313999, -0.005731, 0.097082, 0.068141, -0.005731];
const POINTS = [0.028682, 0.605418, 0.008913, 0.029232, 0.648401, 0.009467, 0.020631, 0.862738, 0.018912, 0.020631, 1.079369, -0.004298, 0.020631, 1.19542, -0.004298, 0.0307, 0.76302, -0.093244, 0.364434, 0.73723, -0.117655, -0.087968, 0.832538, 0.005719, -0.243782, 0.67687, 0.068149, -0.317495, 0.705366, 0.170358, 0.141936, 0.831787, 0.006025, 0.282985, 0.666585, 0.068093, 0.166312, 0.732875, 0.149727, -0.069574, 0.615734, 0.008023, -0.071866, 0.358701, 0.006877, -0.069826, 0.109026, 0.007897, 0.124591, 0.615734, 0.008023, 0.122299, 0.358701, 0.006877, 0.124339, 0.109026, 0.007897];

test('lines 3, 87, 89, 92, 96, 100: a fully changed body lands every joint and point where it should', () => {
  const s = P.shape(BODY, REST);
  nearAll(s.joint.flat(), JOINTS);
  nearAll(REST.flatMap((j, i) => s.point([j[0] + .02, j[1] + .03, j[2] + .01], i)), POINTS);
  nearAll(s.point([.1, .5, .05], 13, 14, .3), [0.129219, 0.738663, 0.068026]);
  nearAll(s.point([.1, .5, .05], 7, 8, .5), [0.11718, 0.682714, 0.064029]);
  near(s.size, 1.146192); near(s.stride, 1.490049);
});
