// Deterministic, turn-based side-view simulation.
// Pure module: no DOM, no randomness, no time. The same inputs always give the same world,
// which is what lets previous selves (echoes) replay their recordings exactly.

export const T_EMPTY = 0, T_WALL = 1, T_LADDER = 2;
// Chapter 2: '~' ghost tiles are solid only once Eli remembers (takes a memory orb); '=' tiles are solid only until he does.
export const G_REMEMBERED = '~', G_FORGOTTEN = '=';
export const ACTIONS = ['L', 'R', 'U', 'D', 'I', 'W'];
export const CHANNELS = ['a', 'b', 'c'];

const PLATE = { a: 'a', b: 'b', c: 'c' };
const DOOR = { A: 'a', B: 'b', C: 'c' };
const INV_DOOR = { D: 'a', E: 'b', F: 'c' };
const LEVER = { 1: 'a', 2: 'b', 3: 'c' };

/** Turn a level definition (map rows + metadata) into an immutable layout. */
export function parseLevel(def) {
  const rows = def.map;
  const h = rows.length, w = rows[0].length;
  const L = {
    id: def.id, w, h, tiles: new Uint8Array(w * h),
    plates: [], doors: [], levers: [], boxes: [], npcStarts: [], ghosts: [], orbs: [],
    start: null, exit: null, fragment: null,
    maxEchoes: def.maxEchoes ?? 0, npcs: def.npcs ?? [],
  };
  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) throw new Error(`${def.id}: row ${y} has length ${rows[y].length}, expected ${w}`);
    for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      const i = y * w + x;
      if (c === '#') L.tiles[i] = T_WALL;
      else if (c === 'H') L.tiles[i] = T_LADDER;
      else if (c === 'P') L.start = { x, y };
      else if (c === 'X') L.exit = { x, y };
      else if (c === 'o') L.boxes.push({ x, y });
      else if (c === '*') L.fragment = { x, y };
      else if (c === 'N') L.npcStarts.push({ x, y });
      else if (c === '~' || c === '=') L.ghosts.push({ x, y, kind: c });
      else if (c === 'm') L.orbs.push({ x, y });
      else if (PLATE[c]) L.plates.push({ x, y, ch: PLATE[c] });
      else if (DOOR[c]) L.doors.push({ x, y, ch: DOOR[c], inv: false });
      else if (INV_DOOR[c]) L.doors.push({ x, y, ch: INV_DOOR[c], inv: true });
      else if (LEVER[c]) L.levers.push({ x, y, ch: LEVER[c] });
      else if (c !== '.') throw new Error(`${def.id}: unknown map character '${c}' at ${x},${y}`);
    }
  }
  return L;
}

/** Fresh world at tick 0 with the given echo recordings (oldest first). */
export function createState(L, echoRecordings = []) {
  const actors = [];
  L.npcs.forEach((n, i) => {
    const s = L.npcStarts[i];
    actors.push({ kind: 'npc', name: n.name, x: s.x, y: s.y, face: n.face ?? -1, actions: n.actions, alive: true, moved: false });
  });
  echoRecordings.forEach((rec, i) => {
    actors.push({ kind: 'echo', n: i + 1, x: L.start.x, y: L.start.y, face: 1, actions: rec, alive: true, moved: false });
  });
  actors.push({ kind: 'player', x: L.start.x, y: L.start.y, face: 1, actions: null, alive: true, moved: false });
  const S = {
    tick: 0, actors,
    boxes: L.boxes.map(b => ({ x: b.x, y: b.y })),
    levers: L.levers.map(() => false),
    doorsOpen: L.doors.map(() => false),
    platesDown: L.plates.map(() => false),
    power: { a: false, b: false, c: false },
    fragmentTaken: false, won: false, events: [],
    memory: false,
    gsolid: L.ghosts.map(g => g.kind === '='),
  };
  settle(L, S);
  updatePower(L, S, true);
  return S;
}

export function player(S) { return S.actors[S.actors.length - 1]; }

const tileAt = (L, x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h) ? T_WALL : L.tiles[y * L.w + x];

function doorIndexAt(L, x, y) {
  for (let i = 0; i < L.doors.length; i++) if (L.doors[i].x === x && L.doors[i].y === y) return i;
  return -1;
}
function ghostIndexAt(L, x, y) {
  for (let i = 0; i < L.ghosts.length; i++) if (L.ghosts[i].x === x && L.ghosts[i].y === y) return i;
  return -1;
}
export function solidAt(L, S, x, y) {
  if (tileAt(L, x, y) === T_WALL) return true;
  const g = L.ghosts.length ? ghostIndexAt(L, x, y) : -1;
  if (g >= 0) return S.gsolid[g];
  const d = doorIndexAt(L, x, y);
  return d >= 0 && !S.doorsOpen[d];
}
const boxAt = (S, x, y) => S.boxes.find(b => b.x === x && b.y === y);
const actorAt = (S, x, y) => S.actors.some(a => a.alive && a.x === x && a.y === y);

function supported(L, S, e, isBox) {
  const by = e.y + 1;
  if (solidAt(L, S, e.x, by)) return true;
  if (S.boxes.some(b => b !== e && b.x === e.x && b.y === by)) return true;
  if (isBox) return actorAt(S, e.x, by);
  return tileAt(L, e.x, e.y) === T_LADDER || tileAt(L, e.x, by) === T_LADDER;
}

function settle(L, S) {
  for (let guard = 0; guard < L.h * 4; guard++) {
    let changed = false;
    const order = S.boxes.slice().sort((p, q) => q.y - p.y);
    for (const b of order) {
      if (!supported(L, S, b, true)) { b.y++; changed = true; b.fell = true; }
    }
    for (const a of S.actors) {
      if (a.alive && !supported(L, S, a, false)) { a.y++; changed = true; a.fell = true; }
    }
    if (!changed) return;
  }
}

function doAction(L, S, a, act) {
  a.moved = false;
  if (act === 'L' || act === 'R') {
    const dx = act === 'L' ? -1 : 1;
    a.face = dx;
    const nx = a.x + dx;
    if (solidAt(L, S, nx, a.y)) { S.events.push({ t: 'bump', who: a.kind }); return; }
    const box = boxAt(S, nx, a.y);
    if (box) {
      const bx = nx + dx;
      if (solidAt(L, S, bx, a.y) || boxAt(S, bx, a.y) || actorAt(S, bx, a.y)) { S.events.push({ t: 'bump', who: a.kind }); return; }
      box.x = bx;
      S.events.push({ t: 'push', who: a.kind });
    }
    a.x = nx; a.moved = true;
  } else if (act === 'U') {
    if (tileAt(L, a.x, a.y) === T_LADDER && !solidAt(L, S, a.x, a.y - 1) && !boxAt(S, a.x, a.y - 1)) { a.y--; a.moved = true; a.climb = true; }
  } else if (act === 'D') {
    if ((tileAt(L, a.x, a.y + 1) === T_LADDER || tileAt(L, a.x, a.y) === T_LADDER) && !solidAt(L, S, a.x, a.y + 1) && !boxAt(S, a.x, a.y + 1)) { a.y++; a.moved = true; a.climb = true; }
  } else if (act === 'I') {
    const li = L.levers.findIndex(l => l.x === a.x && l.y === a.y);
    if (li >= 0) { S.levers[li] = !S.levers[li]; S.events.push({ t: 'lever', on: S.levers[li], who: a.kind }); }
  }
}

function updatePower(L, S, initial = false) {
  L.plates.forEach((p, i) => {
    const down = actorAt(S, p.x, p.y) || !!boxAt(S, p.x, p.y);
    if (!initial && down !== S.platesDown[i]) S.events.push({ t: down ? 'plate-down' : 'plate-up' });
    S.platesDown[i] = down;
  });
  for (const c of CHANNELS) {
    const plates = L.plates.map((p, i) => p.ch === c ? i : -1).filter(i => i >= 0);
    const platesOn = plates.length > 0 && plates.every(i => S.platesDown[i]);
    const leverOn = L.levers.some((l, i) => l.ch === c && S.levers[i]);
    S.power[c] = platesOn || leverOn;
  }
  L.ghosts.forEach((g, i) => {
    const want = g.kind === '~' ? S.memory : !S.memory;
    const occupied = actorAt(S, g.x, g.y) || !!boxAt(S, g.x, g.y);
    // A ghost tile cannot appear inside someone; it can always fade away.
    const solid = want && (S.gsolid[i] || !occupied);
    if (!initial && solid !== S.gsolid[i]) S.events.push({ t: solid ? 'ghost-on' : 'ghost-off' });
    S.gsolid[i] = solid;
  });
  L.doors.forEach((d, i) => {
    const want = d.inv ? !S.power[d.ch] : S.power[d.ch];
    // A door cannot close on someone (or something) standing in it.
    const open = want || actorAt(S, d.x, d.y) || !!boxAt(S, d.x, d.y);
    if (!initial && open !== S.doorsOpen[i]) S.events.push({ t: open ? 'door-open' : 'door-close' });
    S.doorsOpen[i] = open;
  });
}

/** Advance one tick. Every actor acts, then gravity, then circuits. */
export function step(L, S, playerAction) {
  if (S.won) return S;
  S.events = [];
  for (const a of S.actors) { a.fell = false; a.climb = false; }
  for (const b of S.boxes) b.fell = false;
  for (const a of S.actors) {
    if (!a.alive) continue;
    const act = a.kind === 'player' ? playerAction : (a.actions[S.tick] ?? 'W');
    doAction(L, S, a, act);
  }
  settle(L, S);
  const p = player(S);
  // Only the present Eli can take a memory; doing so changes ghost tiles at once.
  if (!S.memory && L.orbs.some(o => o.x === p.x && o.y === p.y)) { S.memory = true; S.events.push({ t: 'memory' }); }
  updatePower(L, S);
  if (L.ghosts.length) { settle(L, S); updatePower(L, S); }
  if (L.fragment && !S.fragmentTaken && p.x === L.fragment.x && p.y === L.fragment.y) {
    S.fragmentTaken = true; S.events.push({ t: 'fragment' });
  }
  if (p.x === L.exit.x && p.y === L.exit.y) { S.won = true; S.events.push({ t: 'win' }); }
  S.tick++;
  return S;
}

/** Compact snapshot used for render interpolation and the rewind animation. */
export function snapshot(S) {
  return {
    tick: S.tick,
    actors: S.actors.map(a => ({
      key: a.kind === 'echo' ? 'e' + a.n : a.kind === 'npc' ? 'n' + a.name : 'p',
      x: a.x, y: a.y, face: a.face, kind: a.kind, n: a.n, name: a.name, moved: a.moved, climb: a.climb, fell: a.fell,
      done: a.actions ? S.tick >= a.actions.length : false, len: a.actions ? a.actions.length : 0,
    })),
    boxes: S.boxes.map(b => ({ x: b.x, y: b.y })),
    levers: S.levers.slice(), doorsOpen: S.doorsOpen.slice(), platesDown: S.platesDown.slice(),
    fragmentTaken: S.fragmentTaken, memory: S.memory, gsolid: S.gsolid.slice(),
  };
}

/** Stable hash of the world, used by the determinism tests. */
export function stateHash(S) {
  return JSON.stringify([S.tick, S.actors.map(a => [a.x, a.y, a.face]), S.boxes.map(b => [b.x, b.y]), S.levers, S.doorsOpen, S.fragmentTaken, S.won, S.memory, S.gsolid]);
}
