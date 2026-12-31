import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WEAPONS, ARMOUR, BUDGET, none, buy, giveBack, hold, after, shielded, left, spent, honest, armed, twoHands, money, about} from '../viewer/shop.mjs';
import {commoner, stats, sound, pieces, become, outfit, STYLES} from '../viewer/people.mjs';
import {attack} from '../viewer/rules.mjs';
const plain = {str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, hp: 8}, with_ = g => ({...none(), ...(g.weapon ? {weapons: [g.weapon]} : {}), ...g});
test('all 37 weapons of the open rules, and every one can be bought with the starting gold', () => {
  assert.equal(Object.keys(WEAPONS).length, 37); for (const id in WEAPONS) assert.ok(buy(none(), 'weapon', id), id);
  assert.deepEqual([WEAPONS.greatsword.dice, WEAPONS.greatsword.sides, WEAPONS.greatsword.cost], [2, 6, 5000]); assert.equal(WEAPONS.dart.cost, 5); assert.equal(WEAPONS.longbow.far, 150);
});
test('every weapon and every suit in reach has a model', () => {
  const py = readFileSync(new URL('../code_characters/weapons.py', import.meta.url), 'utf8'), names = k => new Set([...py.match(new RegExp(`^${k} = \\{([\\s\\S]*?)\\}$`, 'm'))[1].matchAll(/"([a-z-]+)":/g)].map(m => m[1]));
  assert.deepEqual([...names('WEAPONS')].sort(), Object.keys(WEAPONS).sort()); assert.deepEqual([...names('ARMOUR')].sort(), Object.keys(ARMOUR).filter(a => ARMOUR[a].cost <= BUDGET).sort());
});
test('money: what you give back is worth what you paid, and you never go below nothing', () => {
  let g = buy(none(), 'weapon', 'longsword'); assert.equal(left(g), 11000); g = giveBack(buy(g, 'weapon', 'club'), 'longsword'); assert.equal(g.weapon, 'club'); assert.equal(left(g), 12490); assert.equal(money(left(g)), '124 gp 9 sp');
  assert.equal(buy(none(), 'armour', 'plate'), null); g = buy(buy(none(), 'potions', 2), 'weapon', 'longbow'); assert.equal(g, null); assert.equal(left(giveBack(buy(none(), 'weapon', 'net'), 'net')), BUDGET); assert.equal(money(0), '0 gp'); assert.equal(money(5), '5 cp');
});
test('hands: a shield waits while both hands are full and comes back afterwards', () => {
  const g = buy(buy(buy(none(), 'shield', true), 'weapon', 'mace'), 'weapon', 'maul'); assert.equal(g.shield, true); assert.equal(shielded(g), false); assert.equal(armed(plain, g).ac, 10); assert.equal(armed(plain, hold(g, 'mace')).ac, 12); assert.equal(armed(plain, hold(g, '')).ac, 12);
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
  for (const g of [{armour: 'plate'}, {potions: 3, weapon: 'longbow'}, {weapon: 'constructor'}, {weapon: 7}, 'x', null]) assert.deepEqual(honest(g), none(), JSON.stringify(g)); assert.ok(spent(honest({potions: 99})) <= BUDGET); assert.deepEqual(honest({weapon: 'maul', shield: true}).weapons, ['maul']);
});
test('several weapons: the next one, fists last, and somebody with only a net can still punch', () => {
  let g = buy(buy(none(), 'weapon', 'net'), 'weapon', 'club'); assert.deepEqual([g.weapon, g.weapons], ['club', ['net', 'club']]); assert.equal(after(g), ''); assert.equal(after(hold(g, '')), 'net'); assert.equal(after(hold(g, 'net')), 'club');
  assert.equal(hold(g, 'pike'), g); assert.equal(left(buy(g, 'weapon', 'net')), left(g)); assert.equal(after(giveBack(g, 'club')), ''); assert.equal(after(none()), '');
  const fists = armed(plain, hold(buy(none(), 'weapon', 'net'), '')); assert.equal(fists.shot, undefined); const r = attack(fists, {ac: 30}, {}, () => 2); assert.equal(r.damage, 1); assert.equal(armed({...plain, str: 14}, none()).bonus + 1, 3);
});
test('a character saved before there were several weapons keeps the one they had', () => { assert.deepEqual(honest({weapon: 'net', shield: false, armour: '', potions: 1}), {...none(), weapon: 'net', weapons: ['net'], potions: 1}); });
test('gear you cannot have: twice the same, unknown, or more than the money', () => { assert.deepEqual(honest({weapon: 'club', weapons: ['club', 'club', 'toString', 5]}).weapons, ['club']); assert.deepEqual(honest({weapons: ['longbow', 'greatsword', 'hand-crossbow']}), none()); assert.equal(honest({weapon: 'pike', weapons: ['club']}).weapon, ''); });
test('class outfits: twelve, only looks, for every race', () => {
  assert.equal(Object.keys(STYLES).length, 12); const bare = commoner('dwarf'); bare.gear = with_({weapon: 'greataxe', armour: 'hide'});
  for (const id in STYLES) for (const race of ['human', 'dragonborn', 'gnome']) {
    const p = commoner(race), was = stats(p); outfit(p, id); assert.deepEqual(stats(p), was); const n = pieces(p); assert.ok(n.includes('style-' + id) && n.includes('hem-' + id)); assert.ok(!n.some(x => /^(top|belt)-/.test(x)), id); if (STYLES[id].hat) assert.ok(n.includes('hat-' + STYLES[id].hat));
    assert.deepEqual(sound(JSON.parse(JSON.stringify(p))).wear, p.wear); p.wear.bottom = 'skirt'; assert.equal(pieces(p).includes('hem-' + id), STYLES[id].long); assert.equal(pieces(p).includes('bottom-skirt'), !STYLES[id].long);
    outfit(p, ''); assert.equal(p.wear.hat, ''); assert.ok(pieces(p).includes('top-shirt'));
  }
  const p = commoner('elf'); outfit(p, 'wizard'); p.wear.hat = 'straw'; outfit(p, 'monk'); assert.equal(p.wear.hat, 'headband'); p.wear.hat = 'cap'; outfit(p, ''); assert.equal(p.wear.hat, 'cap'); assert.equal(become(p, 'human').wear.style, '');
});
test('say: hyphenated weapon IDs become title-case display names via the fallback formatter', () => {
  assert.equal(WEAPONS['light-hammer'].name, 'Light hammer');
  assert.equal(WEAPONS['war-pick'].name, 'War pick');
  assert.equal(WEAPONS.greatclub.name, 'Greatclub');
  assert.equal(WEAPONS.javelin.name, 'Javelin');
});
test('NAMES map: crossbows carry their explicit display names, not the say() fallback', () => {
  assert.equal(WEAPONS['light-crossbow'].name, 'Light crossbow');
  assert.equal(WEAPONS['hand-crossbow'].name, 'Hand crossbow');
  assert.equal(WEAPONS['heavy-crossbow'].name, 'Heavy crossbow');
  assert.notEqual(WEAPONS['light-crossbow'].name, 'Light+crossbow');
});
test('honest: the potions guard rejects non-integer, zero, and negative counts', () => {
  assert.equal(honest({potions: -3}).potions, 0);
  assert.equal(honest({potions: 0}).potions, 0);
  assert.equal(honest({potions: 1.5}).potions, 0);
  assert.equal(honest({potions: 'two'}).potions, 0);
  assert.equal(honest({potions: 2}).potions, 2);
});
test('about: a net weapon reads "holds a goblin still", not its damage dice', () => {
  const desc = about(WEAPONS.net);
  assert.ok(desc.includes('holds a goblin still'), `expected net description to include "holds a goblin still", got: ${desc}`);
  assert.ok(!desc.includes('1d0'), `net should not show "1d0" damage, got: ${desc}`);
});
