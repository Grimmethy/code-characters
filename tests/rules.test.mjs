import test from 'node:test'; import assert from 'node:assert/strict'; import * as R from '../viewer/rules.mjs';
const dice = (...l) => () => l.shift(), me = {hit: 4, bonus: 2, sides: 6}, goblin = {ac: 15}, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
test('reaching the armour class is a clean hit, one below is glancing and still costs 1', () => {
  assert.deepEqual(R.attack(me, goblin, {}, dice(11, 3)), {d20: [11], best: 11, total: 15, crit: false, clean: true, damage: 5});
  const r = R.attack(me, goblin, {}, dice(10)); assert.deepEqual([r.clean, r.damage], [false, 1]); assert.match(R.words(r, me, goblin), /10 \+ 4 = 14 .* glancing, 1 damage/); });
test('advantage takes the higher of two dice', () => {
  const r = R.attack(me, goblin, {advantage: true}, dice(3, 16, 1)); assert.deepEqual([r.best, r.clean, r.damage], [16, true, 3]);
  assert.equal(R.attack(me, goblin, {advantage: true}, dice(16, 3, 1)).best, 16); assert.match(R.words(r, me, goblin, 'Wide open'), /^Wide open: 3 and 16, so 16/); });
test('True Strike rolls one die and uses the casting modifier for hitting and for damage', () => {
  const s = {str: 14, int: 13, wis: 16, cha: 8, hit: 4, bonus: 2, sides: 6}, t = R.struck(s); assert.deepEqual([t.hit, t.bonus, s.hit, s.bonus], [5, 3, 4, 2]);
  const r = R.attack(t, goblin, {}, dice(10, 4)); assert.deepEqual([r.d20, r.total, r.clean, r.damage], [[10], 15, true, 7]); assert.match(R.words(r, t, goblin, 'True Strike'), /^True Strike: 10 \+ 5 = 15/);
  assert.equal(R.casting({...s, casts: 'int'}), 1); assert.equal(R.struck({int: 8, wis: 8, cha: 8}).bonus, -1); });
test('20 is always clean with double dice, 1 never is', () => {
  const r = R.attack(me, {ac: 99}, {}, dice(20, 6, 5)); assert.deepEqual([r.crit, r.clean, r.damage], [true, true, 13]);
  assert.equal(R.attack({...me, hit: 30}, goblin, {}, dice(1)).clean, false); });
test('advantage really lands clean more often', () => {
  let a = 0, b = 0; for (let i = 0; i < 20000; i++) { a += R.attack(me, goblin).clean; b += R.attack(me, goblin, {advantage: true}).clean; }
  assert.ok(Math.abs(a / 20000 - .5) < .02 && Math.abs(b / 20000 - .75) < .02, `${a} ${b}`); });
test('every touch costs at least 1, however weak', () => { for (const d of [1, 2, 19]) assert.equal(R.attack({hit: 4, bonus: -3, sides: 4}, goblin, {force: .3}, dice(d, 1)).damage, 1); });
test('force multiplies a clean hit only', () => { assert.equal(R.attack(me, goblin, {force: 2}, dice(12, 4)).damage, 12); assert.equal(R.attack(me, goblin, {force: 2}, dice(2)).damage, 1); });
test('holding back, timing and running in add force; backing off takes it away', () => {
  assert.equal(R.power(.1), 0); assert.equal(R.power(5), 1); near(R.sweet(R.HIT), 1); assert.equal(R.sweet(R.WIND), 0); assert.equal(R.sweet(R.OVER), 0); near(R.sweet(.36), .5);
  near(R.force(0, 1, 0), 1); near(R.force(1, 1, 0), 1.5); near(R.force(0, 0, 0), .6); near(R.speed(1.5), 1.5); near(R.speed(9), 1.5); near(R.speed(-9), .5); });
test('a guard works on its own side, and only when facing the blow', () => {
  assert.ok(R.guarded('L', 'R', 0) && R.guarded('R', 'L', 1) && R.guarded('H', 'H', -1));
  for (const [g, f, t] of [['R', 'R', 0], ['L', 'L', 0], ['H', 'R', 0], ['L', 'H', 0], ['L', 'R', 2], ['L', 'R', -2], [undefined, 'R', 0]]) assert.ok(!R.guarded(g, f, t), `${g} ${f} ${t}`);
});
test('the weapon touches what it passes through, and nothing else', () => {
  const g = {x: 1, z: 0, tall: .8}; assert.ok(R.touches([.3, .5, 0], [.8, .5, 0], g)); assert.ok(!R.touches([.1, .5, 0], [.6, .5, 0], g));       // out of reach
  assert.ok(R.touches([1, .5, -.6], [1, .5, .6], g)); assert.ok(!R.touches([1, 1.5, -.6], [1, 1.5, .6], g)); assert.ok(!R.touches([.3, .5, .8], [1, .5, .8], g)); });   // over the head, past the side
test('a swing that ends on the target still touches it', () => {
  assert.ok(R.touches([-2, .5, 0], [1, .5, 0], {x: 1, z: 0, tall: .8}));   // only the last step reaches the target
});
test('True Strike works at exactly its cost, not only above it', () => {
  assert.deepEqual(R.channel(R.MANA.strike, true), [0, true]);
});
test('sweet timing returns zero outside the active window', () => {
  assert.equal(R.sweet(0), 0); assert.equal(R.sweet(-.1), 0);
  assert.equal(R.sweet(R.WIND), 0); assert.equal(R.sweet(R.OVER), 0);
  assert.equal(R.sweet(1), 0); assert.equal(R.sweet(2), 0);
});
test('sweet timing rises then falls between the three markers', () => {
  near(R.sweet(.26), 0); near(R.sweet(.66), 0);
  near(R.sweet(.46), 1);
  assert.ok(R.sweet(.36) > R.sweet(.30));
  assert.ok(R.sweet(.50) > R.sweet(.56));
});
test('power clamps to zero for quick swings and to one for maximum hold', () => {
  assert.equal(R.power(0), 0); assert.equal(R.power(.2), 0);
  assert.equal(R.power(1), 1); assert.equal(R.power(2), 1);
  assert.ok(R.power(.5) > 0 && R.power(.5) < 1);
});
test('speed scales linearly then clamps', () => {
  near(R.speed(0), 1);
  near(R.speed(-1.5), .5); near(R.speed(-3), .5);
  near(R.speed(1.5), 1.5); near(R.speed(3), 1.5);
});
test('touches rejects a target that is too short', () => {
  assert.ok(!R.touches([0, .5, 0], [2, .5, 0], {x: 1, z: 0, tall: .1}));
});
test('touches accepts a target that is very wide', () => {
  assert.ok(R.touches([0, .5, 0], [2, .5, 0], {x: 1, z: 0, tall: 2}));
});
test('attack with natural 1 and advantage still fumbles', () => {
  assert.equal(R.attack(me, goblin, {advantage: true}, dice(1, 5)).clean, false);
});
test('attack force rounds before clamping the minimum', () => {
  assert.equal(R.attack({hit: 0, bonus: 1, sides: 4}, goblin, {force: .4}, dice(15, 2)).damage, 1);
  assert.equal(R.attack({hit: 0, bonus: 1, sides: 4}, goblin, {force: .6}, dice(15, 2)).damage, 2);
});
test('the modifier signs itself: plus from ten up, a real minus below, offset from ten', () => {
  assert.equal(R.mod(10), '+0'); assert.equal(R.mod(16), '+3'); assert.equal(R.mod(20), '+5');
  assert.equal(R.mod(8), '\u22121'); assert.equal(R.mod(9), '\u22121');
});
test('there is a word for every outcome', () => { for (const k of ['clean', 'metal', 'crit', 'glancing', 'blocked', 'ouch', 'parry', 'kick', 'miss']) assert.match(R.shout(k), /!$/); });
test('the last way the mouse went is the side; small or downward movements change nothing', () => {
  assert.equal(R.stored('H', 30, 5), 'R'); assert.equal(R.stored('H', -30, 5), 'L'); assert.equal(R.stored('L', 5, -30), 'H'); assert.equal(R.stored('L', 5, 30), 'L'); assert.equal(R.stored('L', 6, 0), 'L'); });
test('the perceptive see an attack coming from further away', () => { near(R.sight(10), 1.4); near(R.sight(16), 2.6); near(R.sight(8), 1); near(R.sight(1), .8); });
test('breath comes back only after a rest, slower behind a guard, and never past full', () => {
  assert.deepEqual(R.breathe(50, .5, .1), [50, .4]); near(R.breathe(50, 0, 1)[0], 76); near(R.breathe(50, 0, 1, true)[0], 63); assert.equal(R.breathe(95, 0, 1)[0], R.FULL); });
test('only a guard that has just gone up throws the attacker open', () => { assert.equal(R.parried(.05), false); assert.equal(R.parried(.2), true); assert.equal(R.parried(.5), false); });
test('True Strike costs a little mana a swing, and nothing when it is off or you have too little', () => {
  assert.deepEqual(R.channel(100, false), [100, false]); assert.deepEqual(R.channel(100, true), [100 - R.MANA.strike, true]); assert.deepEqual(R.channel(R.MANA.strike - 1, true), [R.MANA.strike - 1, false]);
});
