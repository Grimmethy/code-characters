// The character menu: ten places, and the workshop where a commoner is made. The game hands in what it can do; everything is kept in this browser.
import {PLACES, RACES, STYLES, outfit, BODY, stats, DYES, COLOUR, choices, commoner, become, anybody, special, saved, keep, css} from './people.mjs';
import {WEAPONS, ARMOUR, SHIELD, POTION, buy, giveBack, hold, left, money, about, twoHands} from './shop.mjs';
const make = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
const NAMES = {hair: 'Hair', beard: 'Beard', horns: 'Horns', top: 'Top', bottom: 'Bottoms', shoes: 'Shoes', belt: 'Belt', hat: 'Hat', style: 'Class style'}, HORNS = {swept: 'Swept back', curled: 'Curled', short: 'Short'};
export function menu(root, game) {
  let all = saved(localStorage), at = -1, person = null, tab = 'Race', slot = 'style', colour = 'skin', words = {}, due = 0, sure = false, stall = 'Simple', fresh = true, mine = [], own = null;                     // mine: finished characters that belong to you alone; own: the one picked
  fetch(new URL('models/people/index.json', import.meta.url), {cache: 'no-cache'}).then(r => r.json()).then(d => { for (const s in d.slots) words[s] = Object.fromEntries(d.slots[s]); }).catch(() => {});
  const word = (s, v) => !v ? (s === 'shoes' ? 'Barefoot' : 'None') : s === 'horns' ? HORNS[v] : words[s]?.[v] || v;
  const button = (text, go, set = {}) => make('button', {type: 'button', textContent: text, onclick: go, ...set});
  const change = () => { cancelAnimationFrame(due); due = requestAnimationFrame(() => game.show(person)); };                       // sliders move faster than a body can be made
  const slider = ([name, low, high], value, set, step = (high - low) / 200) => { const i = make('input', {type: 'range', min: low, max: high, step, value, oninput: () => set(+i.value)}); i.setAttribute('aria-label', name); return make('label', {className: 'slide'}, make('span', {textContent: name}), i); };
  const chips = (list, now, pick, text) => make('div', {className: 'chips'}, ...list.map(v => { const b = button(text(v), () => pick(v)); b.setAttribute('aria-pressed', v === now); return b; }));
  const store = () => { try { keep(localStorage, all); return true; } catch { game.say('This browser would not save. Free some space or leave private mode.'); return false; } };
  function places() {
    person = null; sure = false; if (at < 0) at = all.last; const who = own ? null : all.people[at]; game.show(own ? hers(own) : who || null);
    root.replaceChildren(make('h1', {textContent: 'Your characters'}), make('div', {className: 'places'}, ...all.people.map((p, i) => {
      const b = button('', () => { at = i; own = null; sure = false; p ? places() : begin(); }, {className: 'place'}); b.setAttribute('aria-pressed', i === at && !!p && !own); b.setAttribute('aria-label', p ? `${p.name}, ${RACES[p.race].name}` : `Place ${i + 1}: empty`);
      if (p?.picture) b.append(make('img', {src: p.picture, alt: ''})); else b.append(make('i', {textContent: p ? '' : '+'})); b.append(make('b', {textContent: p ? p.name : 'Empty'}), make('small', {textContent: p ? RACES[p.race].name : ' '})); return b; }), ...mine.map(c => {
      const b = button('', () => { own = c; sure = false; places(); }, {className: 'place mine'}), face = kept(c); b.setAttribute('aria-pressed', c === own); b.setAttribute('aria-label', `${c.recipe.name}, yours alone`);
      b.append(face ? make('img', {src: face, alt: ''}) : make('i', {textContent: '★'}), make('b', {textContent: c.recipe.name}), make('small', {textContent: 'Yours'})); return b; })),
      own ? make('div', {className: 'foot'}, button('Enter the arena', () => enter(hers(own)), {className: 'go'}), button('Shop', () => { person = hers(own); fresh = false; tab = 'Shop'; workshop(); change(); })) :
      who ? make('div', {className: 'foot'}, button('Enter the arena', () => enter(who), {className: 'go'}), button('Shop', () => begin(who, 'Shop')), button('Change', () => begin(who)), button(sure ? `Delete ${who.name} for good?` : 'Delete', () => { if (!sure) { sure = true; const f = root.querySelector('.bin'); f.textContent = `Delete ${who.name} for good?`; f.classList.add('sure'); return; } all.people[at] = null; if (all.last === at) all.last = -1; at = -1; store(); places(); }, {className: 'bin'}))
        : make('p', {textContent: 'Pick an empty place to make somebody.'}));
  }
  const pocket = c => 'code-characters.own.' + (c.file || c.own), hers = c => { let g = null; try { g = JSON.parse(localStorage.getItem(pocket(c))); } catch { /* nothing kept */ } return special(c, g); }, purse = p => { try { localStorage.setItem(pocket(p), JSON.stringify(p.gear)); } catch { /* it lasts until you leave */ } };
  function begin(p, page = 'Race') { person = p ? structuredClone(p) : commoner('human'); fresh = !p; tab = page; workshop(); change(); }
  const again = () => { workshop(); change(); };
  const parts = {
    Race: () => [chips(Object.keys(RACES), person.race, r => { person = become(person, r); again(); }, r => RACES[r].name), make('p', {textContent: `A commoner in plain clothes. The shop comes before the arena. ${Object.entries(RACES[person.race].up).map(([k, v]) => `${k.toUpperCase()} +${v}`).join(', ')}.`})],
    Body: () => [...Object.entries(BODY).filter(([k]) => k !== 'nose' || person.race !== 'dragonborn').map(([k, s]) => slider(s, person.body[k], v => { person.body[k] = v; change(); })), button('Back to usual', () => { person.body = {...RACES[person.race].body}; again(); }, {className: 'plain'})],
    Looks: () => Object.entries(choices(person.race)).filter(([s]) => ['hair', 'beard', 'horns'].includes(s)).flatMap(([s, list]) => [make('h2', {textContent: person.race === 'dragonborn' && s === 'hair' ? 'Crest' : NAMES[s]}), chips(list, person.wear[s], v => { person.wear[s] = v; again(); }, v => word(s, v))]),
    Clothes: () => { const can = choices(person.race), slots = ['style', 'top', 'bottom', 'shoes', 'belt', 'hat'], under = person.wear.style && ['top', 'belt'].includes(slot); return [chips(slots, slot, s => { slot = s; workshop(); }, s => NAMES[s]), make('h2', {textContent: NAMES[slot]}), chips(can[slot], person.wear[slot], v => { if (slot === 'style') outfit(person, v); else person.wear[slot] = v; again(); }, v => word(slot, v)), ...(slot === 'style' ? [make('p', {textContent: 'Only for looks. Whatever you wear, you can use everything and do everything.'})] : under ? [make('p', {textContent: `Hidden under the ${person.wear.style}'s outfit.`})] : []), ...(person.wear[slot] ? colours(slot) : [])]; },
    Colours: () => [chips(Object.keys(DYES), colour, c => { colour = c; workshop(); }, c => DYES[c]), ...colours(colour)],
    Shop: () => {
      const g = person.gear, take = (what, v, on) => { const n = on && what === 'weapon' ? giveBack(person.gear, v) : buy(person.gear, what, v); if (n) { person.gear = n; if (person.own) purse(person); again(); } }, rows = [];
      const row = (name, words, cost, on, what, v, off) => { const n = on ? null : buy(g, what, v), b = button(on ? 'Give back' : n ? 'Buy' : 'Too dear', () => take(what, on ? off : v, on)); b.disabled = !on && !n; b.setAttribute('aria-label', `${b.textContent}: ${name}`); rows.push(make('div', {className: 'ware' + (on ? ' mine' : '')}, make('div', {}, make('b', {textContent: name}), make('small', {textContent: words})), make('span', {textContent: money(cost)}), b)); };
      if (stall === 'Armour') { row('Shield', 'armour class +2 while a hand is free', SHIELD, g.shield, 'shield', true, false); for (const [id, a] of Object.entries(ARMOUR)) row(a.name, `armour class ${a.ac}${a.dex ? a.dex < 9 ? ` + dexterity, up to ${a.dex}` : ' + dexterity' : ''}${a.str ? `, slow below strength ${a.str}` : ''}`, a.cost, g.armour === id, 'armour', id, ''); }
      else if (stall === 'Potions') for (let i = 1; i <= 2; i++) row(i > 1 ? 'A second potion of healing' : 'Potion of healing', 'gives back 2d4 + 2 hit points', POTION, g.potions >= i, 'potions', i, i - 1);
      else for (const [id, w] of Object.entries(WEAPONS)) if (w.kind === stall) row(w.name, about(w), w.cost, g.weapons.includes(id), 'weapon', id, id);
      const s = stats(person); return [make('p', {className: 'purse'}, make('b', {textContent: money(left(g))}), ` left. ${s.weapon[0].toUpperCase() + s.weapon.slice(1)}${twoHands(g) ? ' in both hands' : ''}, armour class ${s.ac}, ${s.hp} hit points.`), ...(g.weapons.length ? [make('h2', {textContent: 'In your hand (you can switch in the arena)'}), chips([...g.weapons, ''], g.weapon, v => { person.gear = hold(person.gear, v); if (person.own) purse(person); again(); }, v => v ? WEAPONS[v].name : person.own ? 'Tulip' : 'Fists')] : []), chips(['Simple', 'Martial', 'Ranged', 'Armour', 'Potions'], stall, v => { stall = v; root.querySelector('.page').scrollTop = 0; workshop(); }, v => v), ...rows];
    },
  };
  function colours(c) {
    const look = make('div', {className: 'swatch'}), now = () => { const [h, s, l] = person.colours[c]; look.style.background = css([h, s, l]); list.style.setProperty('--h', h); list.style.setProperty('--s', s + '%'); list.style.setProperty('--l', l + '%'); };
    const list = make('div', {className: 'dye'}, look, ...COLOUR.map((s, i) => slider(s, person.colours[c][i], v => { person.colours[c][i] = v; now(); game.dye(person); }, 1))); now(); return [list];
  }
  function workshop() {
    const kept = root.querySelector('.page')?.scrollTop || 0, was = root.dataset.tab; root.dataset.tab = tab;
    const name = make('input', {type: 'text', maxLength: 24, placeholder: 'Name', value: person.name, oninput: () => { person.name = name.value; }}); name.setAttribute('aria-label', 'Name');
    const page = make('div', {className: 'page'}, ...parts[tab]());
    root.replaceChildren(make('div', {className: 'head'}, button('‹ Back', places, {className: 'plain'}), ...person.own ? [make('b', {textContent: `${person.name}'s shop`})] : [name, button('Surprise me', () => { const n = person.name; const g = person.gear; person = anybody(); person.name = n; person.gear = g; again(); })]), make('div', {className: 'tabs'}, ...(person.own ? [] : Object.keys(parts)).map(t => { const b = button(t, () => { tab = t; workshop(); }); b.setAttribute('aria-pressed', t === tab); return b; })), page,
      make('div', {className: 'foot'}, fresh && tab !== 'Shop' ? button('Next: the shop', () => { tab = 'Shop'; workshop(); }, {className: 'go'}) : button('Enter the arena', () => enter(person), {className: 'go'})));
    if (was === tab) page.scrollTop = kept;
  }
  const kept = c => { try { return localStorage.getItem('code-characters.face.' + c.file) || ''; } catch { return ''; } };
  async function enter(p) {
    if (p.own) { cancelAnimationFrame(due); if (!await game.show(p)) return; purse(p); try { localStorage.setItem('code-characters.face.' + p.own, game.picture()); } catch { /* no room: she keeps her star */ } person = null; root.hidden = true; game.enter(p); return; }
    p.name = p.name.trim() || `${RACES[p.race].name} ${at + 1}`; cancelAnimationFrame(due); if (!await game.show(p)) return;
    p.picture = game.picture(); all = saved(localStorage); all.people[at] = structuredClone(p); all.last = at; store(); person = null; root.hidden = true; game.enter(p);
  }
  /** Remember what you had in your hand. */
  const held = (id, p) => { if (p?.own) return purse(p); all = saved(localStorage); const q = all.people[all.last]; if (q) { q.gear = hold(q.gear, id); store(); } };
  return {held, mine(list) { mine = list; }, open() { all = saved(localStorage); at = -1; root.hidden = false; places(); }, places: PLACES};
}
