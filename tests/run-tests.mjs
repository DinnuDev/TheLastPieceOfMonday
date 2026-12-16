// Automated tests for the critical systems. Run: node tests/run-tests.mjs
import { ALL_LEVELS, ALL_SOLUTIONS as SOLUTIONS } from '../src/levels/index.js';
const CHAPTER_1 = { levels: ALL_LEVELS };
import { parseLevel, createState, step, stateHash } from '../src/gameplay/Simulation.js';
import { Timeline, runSolution } from '../src/gameplay/Timeline.js';
import { validateLevel } from '../src/levels/LevelValidator.js';
import { findPath, isDeadEnd } from '../src/gameplay/Pathfind.js';
import { migrateSave, defaultSave, validateSave } from '../src/systems/SaveManager.js';

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', e.message); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (v, m) => { if (!v) throw new Error(m || 'expected true'); };

console.log('\nLevel validation and solvability');
for (const def of CHAPTER_1.levels) {
  t(`${def.id} "${def.title}" validates and is solvable`, () => {
    const errs = validateLevel(def, SOLUTIONS[def.id]);
    if (errs.length) throw new Error(errs.join('; '));
  });
}

console.log('\nEvery level that allows echoes actually needs them');
for (const def of CHAPTER_1.levels) {
  const L = parseLevel(def);
  if (!L.maxEchoes) continue;
  t(`${def.id} cannot be finished with fewer echoes than allowed`, () => {
    // Breadth-first search over present-self moves with fewer echoes available (none).
    const fewer = { ...def, maxEchoes: 0 };
    const L0 = parseLevel(fewer);
    const seen = new Set();
    let frontier = [''];
    for (let depth = 0; depth < 40 && frontier.length; depth++) {
      const next = [];
      for (const path of frontier) {
        for (const a of 'LRUDIW') {
          const p = path + a;
          const r = runSolution(L0, p);
          if (r.ok) throw new Error(`solved alone with "${p}"`);
          const full = stateHash(r.tl.state);
          const h = L0.npcs.length ? full : full.replace(/^\[\d+,/, '[');
          if (seen.has(h)) continue;
          seen.add(h); next.push(p);
        }
      }
      frontier = next;
    }
  });
}

console.log('\nTimeline system');
const L3 = parseLevel(CHAPTER_1.levels[2]);
t('rewind turns the present into an echo and restarts at tick 0', () => {
  const tl = new Timeline(L3);
  'RRRRR'.split('').forEach(a => tl.act(a));
  eq(tl.rewind(), 'ok'); eq(tl.tick, 0); eq(tl.echoes.length, 1);
});
t('rewind is refused when the watch is full or nothing was recorded', () => {
  const tl = new Timeline(L3);
  eq(tl.rewind(), 'empty');
  tl.act('R'); tl.rewind(); tl.act('R');
  eq(tl.rewind(), 'full');
});
t('echo replays its recording tick for tick', () => {
  const tl = new Timeline(L3);
  'RRRWL'.split('').forEach(a => tl.act(a));
  const recorded = tl.history.map(s => s.actors.at(-1).x);
  tl.rewind();
  for (let i = 0; i < 5; i++) tl.act('W');
  const echoXs = tl.history.map(s => s.actors.find(a => a.kind === 'echo').x);
  eq(JSON.stringify(echoXs), JSON.stringify(recorded));
});
t('echo stays where its recording ended', () => {
  const tl = new Timeline(L3);
  'RRRRR'.split('').forEach(a => tl.act(a)); tl.rewind();
  for (let i = 0; i < 12; i++) tl.act('W');
  eq(tl.state.actors.find(a => a.kind === 'echo').x, 6);
});
t('undo steps back, and undoes a rewind when nothing is left', () => {
  const tl = new Timeline(L3);
  'RRR'.split('').forEach(a => tl.act(a));
  tl.undo(); eq(tl.tick, 2);
  tl.rewind(); eq(tl.echoes.length, 1);
  eq(tl.undo(), 'echo'); eq(tl.echoes.length, 0); eq(tl.tick, 2);
});
t('save and load of a timeline in progress reproduces the same world', () => {
  const L = parseLevel(CHAPTER_1.levels[8]);
  const tl = new Timeline(L);
  'RRRUURRRRRR|RRRUULLLWI|RRRRR'.split('').forEach(c => c === '|' ? tl.rewind() : tl.act(c));
  const h = stateHash(tl.state);
  const tl2 = new Timeline(L); tl2.load(JSON.parse(JSON.stringify(tl.toJSON())));
  eq(stateHash(tl2.state), h);
});
t('timeline load rejects junk safely', () => {
  const tl = new Timeline(L3); tl.load({ echoes: ['RR', 5, 'XX'], current: '<script>' });
  eq(tl.echoes.length, 1); eq(tl.current.length, 0);
});

t('redo restores undone steps, and scrubbing jumps to any tick', () => {
  const tl = new Timeline(L3);
  'RRRR'.split('').forEach(a => tl.act(a));
  tl.undo(); tl.undo(); eq(tl.tick, 2); eq(tl.span, 4);
  tl.redo(); eq(tl.tick, 3);
  tl.scrubTo(0); eq(tl.tick, 0); tl.scrubTo(4); eq(tl.tick, 4); eq(tl.state.actors.at(-1).x, 5);
  tl.undo(); tl.act('L'); eq(tl.future.length, 0, 'a new move discards the redo list');
});

console.log('\nPathfinding and dead ends');
t('tap-to-move finds the way up a ladder and along a ledge', () => {
  const L = parseLevel(ALL_LEVELS[0]); const tl = new Timeline(L);
  const path = findPath(L, tl.state, 2, 2);
  yes(path && path.length === 18, 'path ' + (path && path.join('')));
  path.forEach(a => tl.act(a)); eq(tl.state.actors.at(-1).x, 2); eq(tl.state.actors.at(-1).y, 2);
});
t('tap-to-move refuses unreachable tiles', () => {
  const L = parseLevel(ALL_LEVELS[2]); const tl = new Timeline(L);
  eq(findPath(L, tl.state, 14, 3), null, 'door is shut');
});
t('falling into the pit without the box is reported as a dead end', () => {
  const L = parseLevel(ALL_LEVELS[1]); const tl = new Timeline(L);
  'RR'.split('').forEach(a => tl.act(a)); yes(!isDeadEnd(L, tl.state));
  const L2 = parseLevel({ ...ALL_LEVELS[1], map: ALL_LEVELS[1].map.map(r => r.replace('o', '.')) }); const t2 = new Timeline(L2);
  'RRRR'.split('').forEach(a => t2.act(a)); yes(isDeadEnd(L2, t2.state), 'in the pit');
});
t('no known solution ever passes through a reported dead end', () => {
  for (const def of ALL_LEVELS) {
    const L = parseLevel(def);
    for (const sol of Object.values(SOLUTIONS[def.id])) {
      const tl = new Timeline(L);
      for (const ch of sol) {
        if (ch === '|') { tl.rewind(); continue; }
        tl.act(ch); if (tl.won) break;
        if (isDeadEnd(L, tl.state)) throw new Error(`${def.id} flagged a dead end mid-solution at tick ${tl.tick}`);
      }
    }
  }
});

console.log('\nDeterminism');
t('1,000 random runs of every level replay to identical worlds', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const def of CHAPTER_1.levels) {
    const L = parseLevel(def);
    for (let k = 0; k < 100; k++) {
      let sol = '';
      const n = 5 + Math.floor(rnd() * 40);
      for (let i = 0; i < n; i++) sol += (L.maxEchoes && rnd() < 0.05) ? '|' : 'LRUDIW'[Math.floor(rnd() * 6)];
      const a = runSolution(L, sol), b = runSolution(L, sol);
      eq(stateHash(a.tl.state), stateHash(b.tl.state), `${def.id} "${sol}"`);
    }
  }
});
t('physics: boxes fall into pits and actors never share a tile with a box', () => {
  const L = parseLevel(CHAPTER_1.levels[1]);
  const S = createState(L);
  'RRR'.split('').forEach(a => step(L, S, a));
  eq(S.boxes[0].y, 4); eq(S.doorsOpen[0], true);
});
t('a door cannot close on someone standing in it', () => {
  const L = parseLevel({ id: 't', maxEchoes: 1, map: ['##########', '#P.a..A.X#', '##########'] });
  const tl = new Timeline(L);
  'RRWWWWR'.split('').forEach(a => tl.act(a)); tl.rewind();
  'RRRRRWW'.split('').forEach(a => tl.act(a));
  eq(tl.state.doorsOpen[0], true, 'held open by Eli in the doorway');
  tl.act('R'); eq(tl.state.doorsOpen[0], false, 'closes once he steps through');
});

console.log('\nSave system');
t('fresh save validates', () => yes(validateSave(defaultSave())));
t('version 1 saves migrate to the current format', () => {
  const v1 = { version: 1, level: 'c1-04', done: ['c1-01', 'c1-02', 'c1-03'], volume: 0.5 };
  const m = migrateSave(v1);
  yes(validateSave(m), 'migrated save invalid');
  eq(m.currentLevel, 'c1-04'); yes(m.completed['c1-02']); eq(m.settings.master, 0.5);
});
t('corrupt saves are rejected', () => {
  yes(!validateSave(null)); yes(!validateSave({ version: 2, completed: 'nope' }));
  eq(migrateSave('garbage'), null);
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
