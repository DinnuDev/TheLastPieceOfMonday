// Timeline recording, rewinding and echo playback.
// The present timeline is a list of actions. Rewinding turns it into an echo and restarts the
// morning; every echo then replays its list tick-for-tick beside the new present self.
import { createState, step, snapshot } from './Simulation.js';

export class Timeline {
  constructor(layout) {
    this.L = layout;
    this.echoes = [];   // array of action strings, oldest first
    this.current = [];  // actions of the present timeline
    this.reset();
  }
  get maxEchoes() { return this.L.maxEchoes; }
  get tick() { return this.state.tick; }
  get won() { return this.state.won; }

  reset() {
    this.state = createState(this.L, this.echoes.map(e => e.join ? e.join('') : e));
    this.history = [snapshot(this.state)];
  }

  /** Perform one present-self action. Returns the tick's events. */
  act(a) {
    if (this.state.won) return [];
    step(this.L, this.state, a);
    this.current.push(a);
    this.history.push(snapshot(this.state));
    return this.state.events;
  }

  /** Undo the last action; with nothing to undo, undo the last rewind instead. */
  undo() {
    if (this.current.length) { this.current.pop(); this.replay(); return 'step'; }
    if (this.echoes.length) { this.current = this.echoes.pop().split(''); this.replay(); return 'echo'; }
    return null;
  }

  canRewind() { return this.current.length > 0 && this.echoes.length < this.maxEchoes; }

  /** Send the present back to 7:42. Returns 'ok', 'empty' or 'full'. */
  rewind() {
    if (!this.current.length) return 'empty';
    if (this.echoes.length >= this.maxEchoes) return 'full';
    this.echoes.push(this.current.join(''));
    this.current = [];
    this.reset();
    return 'ok';
  }

  /** Forget every echo and start the level clean. */
  restart() { this.echoes = []; this.current = []; this.reset(); }

  replay() {
    const acts = this.current;
    this.current = [];
    this.reset();
    for (const a of acts) { step(this.L, this.state, a); this.current.push(a); this.history.push(snapshot(this.state)); }
    this.state.events = [];
  }

  /** Serializable form, so a level in progress can be resumed after closing the game. */
  toJSON() { return { echoes: this.echoes.slice(), current: this.current.join('') }; }
  load(data) {
    if (!data) return;
    const ok = s => typeof s === 'string' && /^[LRUDIW]*$/.test(s);
    this.echoes = (data.echoes || []).filter(ok).slice(0, this.maxEchoes);
    this.current = ok(data.current) ? data.current.split('') : [];
    this.replay();
    if (this.state.won) this.restart();
  }
}

/** Run a full solution such as "RRRR|RRRRRRR" ('|' = rewind). Used by tests and the validator. */
export function runSolution(layout, solution) {
  const tl = new Timeline(layout);
  for (const ch of solution) {
    if (ch === '|') { const r = tl.rewind(); if (r !== 'ok') return { ok: false, reason: `rewind ${r}`, tl }; }
    else tl.act(ch);
    if (tl.won) break;
  }
  return { ok: tl.won, tl, ticks: tl.tick, echoes: tl.echoes.length, fragment: tl.state.fragmentTaken };
}
