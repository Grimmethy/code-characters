// What a new character can buy, and what it does. Prices and numbers: SRD 5.1 (CC-BY-4.0). Nothing here draws or asks the page anything.
/** Money is counted in copper: 10 to a silver, 100 to a gold. A fighter's starting gold is 5d4 x 10; this is the average roll. */
export const BUDGET = 12500;
const coin = {gp: 100, sp: 10, cp: 1}, price = s => { const [n, c] = s.split(' '); return +n * coin[c]; };
const say = s => s.split('-').join(' ').replace(/^./, c => c.toUpperCase());
const NAMES = {'light-crossbow': 'Light crossbow', 'hand-crossbow': 'Hand crossbow', 'heavy-crossbow': 'Heavy crossbow'};
/** kind, price, dice, sides, words: two (both hands), vers N (sides with both hands), fin(esse), light, heavy, load(ing), shot KIND FEET (it flies that far) */
const list = (kind, rows) => rows.map(([id, cost, dice, ...more]) => {
  const [n, sides] = dice.split('d').map(Number), w = Object.fromEntries(more.map(m => { const [k, ...v] = m.split(' '); return [k, v.length ? v : true]; }));
  return [id, {kind, name: NAMES[id] || say(id), cost: price(cost), dice: n, sides: sides || 0, two: !!w.two, versatile: w.vers ? +w.vers[0] : 0, finesse: !!w.fin, light: !!w.light, heavy: !!w.heavy, loading: !!w.load, shot: w.shot ? w.shot[0] : '', far: w.shot ? +w.shot[1] : 0}];
});
export const WEAPONS = Object.fromEntries([
  ...list('Simple', [['club', '1 sp', '1d4', 'light'], ['dagger', '2 gp', '1d4', 'fin', 'light'], ['greatclub', '2 sp', '1d8', 'two'], ['handaxe', '5 gp', '1d6', 'light'], ['javelin', '5 sp', '1d6'], ['light-hammer', '2 gp', '1d4', 'light'], ['mace', '5 gp', '1d6'], ['quarterstaff', '2 sp', '1d6', 'vers 8'], ['sickle', '1 gp', '1d4', 'light'], ['spear', '1 gp', '1d6', 'vers 8']]),
  ...list('Martial', [['battleaxe', '10 gp', '1d8', 'vers 10'], ['flail', '10 gp', '1d8'], ['glaive', '20 gp', '1d10', 'two', 'heavy'], ['greataxe', '30 gp', '1d12', 'two', 'heavy'], ['greatsword', '50 gp', '2d6', 'two', 'heavy'], ['halberd', '20 gp', '1d10', 'two', 'heavy'], ['lance', '10 gp', '1d12', 'two'], ['longsword', '15 gp', '1d8', 'vers 10'], ['maul', '10 gp', '2d6', 'two', 'heavy'], ['morningstar', '15 gp', '1d8'], ['pike', '5 gp', '1d10', 'two', 'heavy'], ['rapier', '25 gp', '1d8', 'fin'], ['scimitar', '25 gp', '1d6', 'fin', 'light'], ['shortsword', '10 gp', '1d6', 'fin', 'light'], ['trident', '5 gp', '1d6', 'vers 8'], ['war-pick', '5 gp', '1d8'], ['warhammer', '15 gp', '1d8', 'vers 10'], ['whip', '2 gp', '1d4', 'fin']]),
  ...list('Ranged', [['shortbow', '25 gp', '1d6', 'two', 'shot arrow 80'], ['longbow', '50 gp', '1d8', 'two', 'heavy', 'shot arrow 150'], ['light-crossbow', '25 gp', '1d8', 'two', 'load', 'shot bolt 80'], ['heavy-crossbow', '50 gp', '1d10', 'two', 'heavy', 'load', 'shot bolt 100'], ['hand-crossbow', '75 gp', '1d6', 'light', 'load', 'shot bolt 30'], ['dart', '5 cp', '1d4', 'fin', 'shot dart 20'], ['sling', '1 sp', '1d4', 'shot stone 30'], ['blowgun', '10 gp', '1', 'load', 'shot dart 25'], ['net', '1 gp', '0', 'shot net 15']]),
]);
/** base armour class, most dexterity that still helps, strength you need to wear it without slowing down */
const suit = (name, cost, ac, dex = 9, str = 0) => ({name, cost: price(cost), ac, dex, str});
export const ARMOUR = {padded: suit('Padded', '5 gp', 11), leather: suit('Leather', '10 gp', 11), 'studded-leather': suit('Studded leather', '45 gp', 12), hide: suit('Hide', '10 gp', 12, 2), 'chain-shirt': suit('Chain shirt', '50 gp', 13, 2), 'scale-mail': suit('Scale mail', '50 gp', 14, 2), breastplate: suit('Breastplate', '400 gp', 14, 2), 'half-plate': suit('Half plate', '750 gp', 15, 2), 'ring-mail': suit('Ring mail', '30 gp', 14, 0), 'chain-mail': suit('Chain mail', '75 gp', 16, 0, 13), splint: suit('Splint', '200 gp', 17, 0, 15), plate: suit('Plate', '1500 gp', 18, 0, 15)};
export const SHIELD = 1000, POTION = 5000;
/** `weapons` is everything you carry, `weapon` the one in your hand; '' is bare fists. A shield waits on your back while both hands are full. */
export const none = () => ({weapon: '', weapons: [], shield: false, armour: '', potions: 0});
export const spent = g => g.weapons.reduce((n, w) => n + WEAPONS[w].cost, 0) + (g.shield ? SHIELD : 0) + (ARMOUR[g.armour]?.cost || 0) + g.potions * POTION;
export const left = g => BUDGET - spent(g);
export const shielded = g => g.shield && !WEAPONS[g.weapon]?.two;
export const twoHands = g => { const w = WEAPONS[g.weapon]; return !!w && (w.two || (w.versatile > 0 && !g.shield)); };
/** Buy something. A weapon joins the ones you have and goes into your hand; new armour replaces the old, which goes back for its full price. Returns the new gear, or null when the money does not stretch to it. */
export function buy(g, what, value) {
  const n = what === 'weapon' ? {...g, weapon: value, weapons: g.weapons.includes(value) ? g.weapons : [...g.weapons, value]} : {...g, [what]: value}; return left(n) < 0 ? null : n;
}
/** Hand a weapon back for what it cost. */
export function giveBack(g, id) { const weapons = g.weapons.filter(w => w !== id); return {...g, weapons, weapon: g.weapon === id ? weapons.at(-1) || '' : g.weapon}; }
/** Take one of your weapons in hand. Bare fists always work. */
export const hold = (g, id) => id === '' || g.weapons.includes(id) ? {...g, weapon: id} : g;
/** What comes after the one in your hand: your weapons in the order you bought them, then your fists. */
export const after = g => { const all = [...g.weapons, '']; return all[(all.indexOf(g.weapon) + 1) % all.length]; };
/** Saved gear is only believed when the money covers it. */
export function honest(g) {
  const n = none(); if (!g || typeof g !== 'object') return n; n.weapons = [...new Set(Array.isArray(g.weapons) ? g.weapons : [g.weapon])].filter(w => typeof w === 'string' && Object.hasOwn(WEAPONS, w)); if (n.weapons.includes(g.weapon)) n.weapon = g.weapon; if (Object.hasOwn(ARMOUR, g.armour)) n.armour = g.armour; n.shield = g.shield === true;
  if (Number.isInteger(g.potions) && g.potions > 0) n.potions = Math.min(g.potions, BUDGET / POTION | 0); return left(n) < 0 ? none() : n;
}
export const money = c => [[100, 'gp'], [10, 'sp'], [1, 'cp']].map(([v, n], i, a) => [Math.floor(i ? c % a[i - 1][0] / v : c / v), n]).filter(([n]) => n).map(p => p.join(' ')).join(' ') || '0 gp';
const mod = v => Math.floor((v - 10) / 2), HEAVY = 1.25;
/** Ability scores and gear to what a fight needs. Bare fists do 1. */
export function armed(s, g) {
  const w = WEAPONS[g.weapon], a = ARMOUR[g.armour], both = twoHands(g), by = !w ? mod(s.str) : w.shot && !w.finesse ? mod(s.dex) : w.finesse ? Math.max(mod(s.str), mod(s.dex)) : mod(s.str);
  return {...s, ac: (a ? a.ac + Math.min(a.dex, mod(s.dex)) : 10 + mod(s.dex)) + (shielded(g) ? 2 : 0), weapon: w ? w.name.toLowerCase() : 'fists', dice: w ? w.dice : 1, sides: w ? both && w.versatile || w.sides || 1 : 1, bonus: w?.shot === 'net' ? 0 : by, hit: 2 + by, metal: false, ...(w?.shot ? {shot: w.shot, far: w.far * .3048} : {}),
    effort: w ? w.loading ? 1.9 : w.heavy ? HEAVY : w.light ? .8 : 1 : .8, quick: w ? w.heavy ? .82 : w.light ? 1.12 : 1 : 1.12, pace: a && s.str < a.str ? .67 : 1};
}
export const about = w => [w.shot === 'net' ? 'holds a goblin still' : w.sides ? `${w.dice}d${w.sides}` : '1 damage', w.versatile && `1d${w.versatile} without a shield`, w.two && 'both hands', w.finesse && 'strength or dexterity', w.heavy && 'slow, heavy', w.light && 'quick', w.loading && 'tiring to load', w.shot && `${w.far} feet`].filter(Boolean).join(', ');
