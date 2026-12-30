import test from 'node:test'; import assert from 'node:assert/strict'; import {attack, shout, words} from '../viewer/rules.mjs';
const dice = (...l) => () => l.shift(), me = {hit: 4, bonus: 2, sides: 6}, goblin = {ac: 15};
test('a roll that reaches the armour class hits, one below misses', () => {
  assert.deepEqual(attack(me, goblin, false, dice(11, 3)), {d20: [11], best: 11, total: 15, crit: false, hit: true, damage: 5});
  assert.equal(attack(me, goblin, false, dice(10)).hit, false); });
test('advantage takes the higher of two dice', () => {
  const r = attack(me, goblin, true, dice(3, 16, 1)); assert.deepEqual([r.best, r.hit, r.damage], [16, true, 3]);
  assert.equal(attack(me, goblin, true, dice(16, 3, 1)).best, 16); assert.match(words(r, me, goblin), /True Strike: 3 and 16, so 16/); });
test('20 always hits with double dice, 1 always misses', () => {
  const r = attack(me, {ac: 99}, false, dice(20, 6, 5)); assert.deepEqual([r.crit, r.hit, r.damage], [true, true, 13]);
  assert.equal(attack({...me, hit: 30}, goblin, false, dice(1)).hit, false); });
test('advantage really hits more often', () => {
  let a = 0, b = 0; for (let i = 0; i < 20000; i++) { a += attack(me, goblin).hit; b += attack(me, goblin, true).hit; }
  assert.ok(Math.abs(a / 20000 - .5) < .02 && Math.abs(b / 20000 - .75) < .02, `${a} ${b}`); });
test('damage never heals', () => assert.equal(attack({hit: 4, bonus: -2, sides: 4}, goblin, false, dice(19, 1)).damage, 0));
test('the word fits the blow', () => { assert.match(shout({hit: false}, {}), /Whiff|Swish|Whoosh/); assert.match(shout({hit: true}, {metal: true}), /Clang|Bong|Clonk/); });
