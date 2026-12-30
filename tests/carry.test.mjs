import test from 'node:test';
import assert from 'node:assert/strict';
import {pack, unpack} from '../viewer/carry.mjs';
import {commoner, saved, keep} from '../viewer/people.mjs';
const shelf = (...people) => { const m = new Map(), s = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)}; if (people.length) keep(s, {people, last: 0}); return s; };
const who = (race, name) => ({...commoner(race), name}), names = s => saved(s).people.map(p => p?.name ?? '-').join(' ');
test('characters arrive whole and nobody is replaced', () => {
  const from = shelf(who('elf', 'Añe #1 & co'), null, who('gnome', 'Bo')), to = shelf(null, who('dwarf', 'Kim')), link = pack(from);
  assert.equal(unpack(link, to), 2); assert.equal(names(to), 'Añe #1 & co Kim Bo - - - - - - -'); assert.deepEqual(saved(to).people[0], saved(from).people[0]);
  assert.equal(unpack(link, to), 0); assert.equal(names(to), 'Añe #1 & co Kim Bo - - - - - - -');
});
test('no room, nothing to take, and broken links are harmless', () => {
  const full = shelf(...Array.from({length: 10}, (_, i) => who('human', 'N' + i))), before = names(full); assert.equal(unpack(pack(shelf(who('elf', 'X'))), full), 0); assert.equal(names(full), before);
  assert.equal(pack(shelf()), ''); assert.equal(unpack('', full), null); assert.equal(unpack('#people=%7Bnope', full), 0); assert.equal(unpack('#people=[{"race":"dragon"},7,null]', shelf()), 0);
});
