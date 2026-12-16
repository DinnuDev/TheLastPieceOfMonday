// Helpers that read the simulation without changing it: tap-to-move pathfinding, dead-end detection,
// and a look-ahead of how doors and echoes will behave if Eli just waits.
import { step, stateHash, T_WALL, T_LADDER } from './Simulation.js';

const clone = S => JSON.parse(JSON.stringify(S));

/**
 * Shortest list of moves (L R U D) that brings Eli to tile (tx, ty), simulating echoes and townspeople
 * as time passes. Returns null if it cannot be reached within the search budget.
 */
export function findPath(L, S, tx, ty, maxDepth = 48, budget = 6000) {
  const start = clone(S);
  const p0 = start.actors.at(-1);
  if (p0.x === tx && p0.y === ty) return [];
  const seen = new Set([key(start)]);
  let frontier = [{ S: start, path: '' }], n = 0;
  for (let d = 0; d < maxDepth && frontier.length; d++) {
    const next = [];
    for (const node of frontier) {
      for (const a of 'LRUD') {
        if (++n > budget) return null;
        const s2 = clone(node.S); s2.events = [];
        step(L, s2, a);
        const p = s2.actors.at(-1);
        // never route through a move that does nothing
        const pp = node.S.actors.at(-1);
        if (p.x === pp.x && p.y === pp.y && s2.boxes.every((b, i) => b.x === node.S.boxes[i].x && b.y === node.S.boxes[i].y)) continue;
        if (p.x === tx && p.y === ty) return (node.path + a).split('');
        if (s2.won) continue; // do not walk out of the room by accident on the way somewhere else
        const k = key(s2);
        if (seen.has(k)) continue;
        seen.add(k); next.push({ S: s2, path: node.path + a });
      }
    }
    frontier = next;
  }
  return null;
}
// Ignore the tick so paths through a quiet room are found quickly; keep everything that moves.
const key = S => stateHash(S).replace(/^\[\d+,/, '[');

/**
 * True when Eli cannot possibly reach the exit from where he stands, even if every door were open,
 * every ghost floor were both walkable and solid, and every box helped. Only certain dead ends are reported.
 */
export function isDeadEnd(L, S) {
  const p = S.actors.at(-1);
  const W = L.w, H = L.h;
  const wall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || L.tiles[y * W + x] === T_WALL;
  const ladder = (x, y) => !wall(x, y) && L.tiles[y * W + x] === T_LADDER;
  const helper = (x, y) => L.doors.some(d => d.x === x && d.y === y) || L.ghosts.some(g => g.x === x && g.y === y) || S.boxes.some(b => b.x === x && b.y === y);
  // a movable box could end up under any tile, so with boxes around every tile might be walkable
  const anyBox = S.boxes.length > 0;
  const support = (x, y) => anyBox || wall(x, y + 1) || ladder(x, y) || ladder(x, y + 1) || helper(x, y + 1);
  const seen = new Set(), q = [[p.x, p.y]];
  seen.add(p.x + ',' + p.y);
  while (q.length) {
    const [x, y] = q.shift();
    if (x === L.exit.x && y === L.exit.y) return false;
    const nb = [];
    if (support(x, y)) { nb.push([x - 1, y], [x + 1, y]); if (helper(x, y + 1)) nb.push([x, y + 1]); }
    else nb.push([x, y + 1]);
    if (ladder(x, y)) nb.push([x, y - 1], [x, y + 1]);
    if (ladder(x, y + 1)) nb.push([x, y + 1]);
    // anything a box or ghost tile could lift Eli onto
    if (helper(x - 1, y) || helper(x + 1, y)) nb.push([x, y - 1]);
    for (const [nx, ny] of nb) {
      if (wall(nx, ny) && !helper(nx, ny)) continue;
      const k = nx + ',' + ny;
      if (!seen.has(k)) { seen.add(k); q.push([nx, ny]); }
    }
  }
  return true;
}

/** Simulate N ticks of Eli waiting: per tick, which doors are open and where echoes are. */
export function lookAhead(L, S, ticks) {
  const s = clone(S); const out = [];
  for (let i = 0; i < ticks; i++) {
    s.events = []; step(L, s, 'W');
    out.push({ doors: s.doorsOpen.slice(), actors: s.actors.map(a => ({ kind: a.kind, n: a.n, x: a.x, y: a.y })) });
    if (s.won) break;
  }
  return out;
}
