// Static checks for level data. Solvability is proven separately by replaying known solutions.
import { parseLevel, CHANNELS } from '../gameplay/Simulation.js';
import { runSolution } from '../gameplay/Timeline.js';

export function validateLevel(def, solution) {
  const errors = [];
  let L;
  try { L = parseLevel(def); } catch (e) { return [e.message]; }
  const need = (cond, msg) => { if (!cond) errors.push(`${def.id}: ${msg}`); };
  need(def.id && def.title, 'missing id or title');
  need(def.objective, 'missing objective');
  need(L.start, 'no start (P)');
  need(L.exit, 'no exit (X)');
  need(Array.isArray(def.hints) && def.hints.length >= 2, 'needs two hints');
  need(Number.isInteger(L.maxEchoes) && L.maxEchoes >= 0 && L.maxEchoes <= 4, 'maxEchoes must be 0-4');
  for (let x = 0; x < L.w; x++) need(L.tiles[x] === 1 && L.tiles[(L.h - 1) * L.w + x] === 1, `border open at column ${x}`);
  for (let y = 0; y < L.h; y++) need(L.tiles[y * L.w] === 1 && L.tiles[y * L.w + L.w - 1] === 1, `border open at row ${y}`);
  need(L.npcStarts.length === L.npcs.length, `has ${L.npcStarts.length} N tiles but ${L.npcs.length} npc definitions`);
  for (const n of L.npcs) need(/^[LRUDIW]*$/.test(n.actions || ''), `npc ${n.name} has invalid actions`);
  for (const c of CHANNELS) {
    const doors = L.doors.filter(d => d.ch === c).length;
    const inputs = L.plates.filter(p => p.ch === c).length + L.levers.filter(l => l.ch === c).length;
    need(!(doors && !inputs), `door on channel ${c} has no plate or lever`);
    need(!(inputs && !doors), `plate/lever on channel ${c} controls nothing`);
  }
  if (solution) {
    for (const [kind, sol] of Object.entries(solution)) {
      const r = runSolution(L, sol);
      need(r.ok, `${kind} solution does not finish (${r.reason || 'did not reach exit'})`);
      if (kind === 'full') need(r.fragment, 'full solution does not collect the fragment');
    }
  }
  return errors;
}
