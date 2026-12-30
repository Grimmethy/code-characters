// Characters live in one browser at one address. This takes them along to another address of the same game, inside the link itself.
import {saved, keep} from './people.mjs';
const MARK = '#people=';
export const pack = store => { const list = saved(store).people.filter(Boolean); return list.length ? MARK + encodeURIComponent(JSON.stringify(list)) : ''; };
/** Puts the ones in the link into empty places. Nobody is replaced, and the same link twice changes nothing. Returns how many came, or null when the link has none. */
export function unpack(hash, store) {
  if (!hash.startsWith(MARK)) return null; let list; try { list = JSON.parse(decodeURIComponent(hash.slice(MARK.length))); } catch { return 0; } if (!Array.isArray(list)) return 0;
  const all = saved(store), bare = p => JSON.stringify({...p, picture: undefined}), guests = saved({getItem: () => JSON.stringify({people: list})}).people.filter(Boolean); let came = 0;
  for (const p of guests) { if (all.people.some(q => q && bare(q) === bare(p))) continue; const i = all.people.indexOf(null); if (i < 0) break; all.people[i] = p; came++; }
  if (came) keep(store, all); return came;
}
