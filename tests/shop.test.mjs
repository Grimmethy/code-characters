import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WEAPONS, ARMOUR, BUDGET, none, buy, left, spent, honest, armed, twoHands, money} from '../viewer/shop.mjs';
import {commoner, stats, sound, pieces, become} from '../viewer/people.mjs';
import {attack} from '../viewer/rules.mjs';
const plain = {str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, hp: 8}, with_ = g => ({...none(), ...g});
test('all 37 weapons of the open rules, and every one can be bought with the starting gold', () => {
  assert.equal(Object.keys(WEAPONS).length, 37); for (const id in WEAPONS) assert.ok(buy(none(), 'weapon', id), id);
  assert.deepEqual([WEAPONS.greatsword.dice, WEAPONS.greatsword.sides, WEAPONS.greatsword.cost], [2, 6, 5000]); assert.equal(WEAPONS.dart.cost, 5); assert.equal(WEAPONS.longbow.far, 150);
});
test('every weapon and every suit in reach has a model', () => {
  const py = readFileSync(new URL('../code_characters/weapons.py', import.meta.url), 'utf8'), names = k => new Set([...py.match(new RegExp(`^${k} = \\{([\\s\\S]*?)\\}$`, 'm'))[1].matchAll(/"([a-z-]+)":/g)].map(m => m[1]));
  assert.deepEqual([...names('WEAPONS')].sort(), Object.keys(WEAPONS).sort()); assert.deepEqual([...names('ARMOUR')].sort(), Object.keys(ARMOUR).filter(a => ARMOUR[a].cost <= BUDGET).sort());
});
test('money: what you give back is worth what you paid, and you never go below nothing', () => {
  let g = buy(none(), 'weapon', 'longsword'); assert.equal(left(g), 11000); g = buy(g, 'weapon', 'club'); assert.equal(left(g), 12490); assert.equal(money(left(g)), '124 gp 9 sp');
  assert.equal(buy(none(), 'armour', 'plate'), null); g = buy(buy(none(), 'potions', 2), 'weapon', 'longbow'); assert.equal(g, null); assert.equal(left(buy(none(), 'weapon', '')), BUDGET); assert.equal(money(0), '0 gp'); assert.equal(money(5), '5 cp');
});
test('hands: a two-handed weapon puts the shield back, and a shield needs a free hand', () => {
  const g = buy(buy(none(), 'shield', true), 'weapon', 'maul'); assert.equal(g.shield, false); assert.equal(buy(g, 'shield', true), null);
  assert.equal(twoHands(with_({weapon: 'longsword'})), true); assert.equal(twoHands(with_({weapon: 'longsword', shield: true})), false); assert.equal(twoHands(with_({weapon: 'mace'})), false);
  assert.equal(armed(plain, with_({weapon: 'longsword'})).sides, 10); assert.equal(armed(plain, with_({weapon: 'longsword', shield: true})).sides, 8);
});
test('armour class, and the ability that counts', () => {
  const quick = {...plain, dex: 18, str: 8}; assert.equal(armed(plain, none()).ac, 10); assert.equal(armed(quick, none()).ac, 14); assert.equal(armed(quick, with_({armour: 'leather'})).ac, 15); assert.equal(armed(quick, with_({armour: 'scale-mail', shield: true})).ac, 18); assert.equal(armed(quick, with_({armour: 'chain-mail'})).ac, 16);
  assert.equal(armed(quick, with_({weapon: 'rapier'})).hit, 6); assert.equal(armed(quick, with_({weapon: 'mace'})).hit, 1); assert.equal(armed(quick, with_({weapon: 'shortbow'})).hit, 6); assert.equal(armed(quick, with_({armour: 'chain-mail'})).pace, .67); assert.equal(armed({...plain, str: 13}, with_({armour: 'chain-mail'})).pace, 1);
});
test('damage: a greatsword rolls two dice, four on a critical hit', () => {
  const by = armed(plain, with_({weapon: 'greatsword'})), roll = d20 => { let first = true, n = 0; const f = s => { if (first) { first = false; return d20; } n++; assert.equal(s, 6); return 3; }; return [f, () => n]; };
  for (const [d, dice] of [[15, 2], [20, 4]]) { const [f, n] = roll(d), r = attack(by, {ac: 10}, {}, f); assert.equal(n(), dice); assert.equal(r.damage, 3 * dice); }
});
test('gear is saved with the person, and nonsense or free gold is not believed', () => {
  const p = commoner('elf'); p.gear = with_({weapon: 'rapier', shield: true, armour: 'leather', potions: 1}); assert.deepEqual(sound(JSON.parse(JSON.stringify(p))).gear, p.gear); assert.deepEqual(become(p, 'dwarf').gear, p.gear);
  assert.ok(['weapon-rapier', 'shield', 'armour-leather'].every(n => pieces(p).includes(n))); assert.equal(stats(p).ac, 14);
  const old = commoner('human'); delete old.gear; assert.deepEqual(sound(old).gear, none());
  for (const g of [{armour: 'plate'}, {potions: 3, weapon: 'longbow'}, {weapon: 'constructor'}, {weapon: 7}, 'x', null]) assert.deepEqual(honest(g), none(), JSON.stringify(g)); assert.ok(spent(honest({potions: 99})) <= BUDGET); assert.equal(honest({weapon: 'maul', shield: true}).shield, false);
});
