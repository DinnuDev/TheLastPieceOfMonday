// The timeline bar: a strip of ticks that makes time visible and touchable.
// Lanes show when each door is open (solid = what happened, striped = what will happen if Eli waits),
// what each echo and townsperson does on each tick, and the present timeline (including redoable steps).
// Click or drag on it to jump to any tick of the present timeline.
import { lookAhead } from '../gameplay/Pathfind.js';
import { glyph } from './Coach.js';

const $ = id => document.getElementById(id);

export class TimelineBar {
  constructor(game) {
    this.game = game;
    this.el = $('tbar'); this.track = $('tb-track'); this.lanes = $('tb-lanes'); this.cursor = $('tb-cursor');
    this.label = $('tb-tick');
    $('tb-undo').onclick = () => game.onAction('undo', 'ui');
    $('tb-redo').onclick = () => game.onAction('redo', 'ui');
    $('tb-play').onclick = () => game.togglePlay();
    let drag = false;
    const scrub = e => {
      const r = this.lanes.getBoundingClientRect();
      const rot = document.body.classList.contains('rotated');
      const frac = rot ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
      game.scrubTo(Math.round(Math.max(0, Math.min(1, frac)) * this.n));
    };
    this.track.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drag = true; this.el.classList.add('scrubbing'); this.track.setPointerCapture(e.pointerId); scrub(e); });
    this.track.addEventListener('pointermove', e => { if (drag) scrub(e); });
    this.track.addEventListener('pointerup', () => { drag = false; this.el.classList.remove('scrubbing'); });
    this.track.addEventListener('pointercancel', () => { drag = false; this.el.classList.remove('scrubbing'); });
  }

  show(on) { this.el.hidden = !on; }

  render() {
    const g = this.game, tl = g.tl, L = g.L;
    if (!tl || this.el.hidden) return;
    this.el.classList.toggle('compact', this.el.clientWidth > 0 && this.el.clientWidth < 140);
    const echoLens = tl.echoes.map(e => e.length), npcLens = L.npcs.map(n => n.actions.length);
    const busyUntil = Math.max(0, ...echoLens, ...npcLens);
    this.n = Math.max(12, tl.span, busyUntil + 2, tl.tick + 4);
    const n = this.n, pct = t => (t / n * 100).toFixed(3) + '%';
    const ahead = lookAhead(L, tl.state, Math.max(0, n - tl.tick));
    let html = '';
    // doors: open segments, past (solid) and look-ahead if waiting (striped)
    L.doors.slice(0, 3).forEach((d, i) => {
      const open = t => t <= tl.tick ? tl.history[t].doorsOpen[i] : ahead[t - tl.tick - 1]?.doors[i];
      let segs = '', s = -1;
      for (let t = 0; t <= n; t++) {
        const o = t < n ? open(t) : false;
        if (o && s < 0) s = t;
        if (!o && s >= 0) {
          const pastEnd = Math.min(t, tl.tick + 1);
          if (pastEnd > s) segs += `<i class="seg door" style="left:${pct(s)};width:${pct(pastEnd - s)}"></i>`;
          if (t > Math.max(s, tl.tick + 1)) segs += `<i class="seg door future" style="left:${pct(Math.max(s, tl.tick + 1))};width:${pct(t - Math.max(s, tl.tick + 1))}"></i>`;
          s = -1;
        }
      }
      html += `<div class="lane" title="When the ${d.inv ? 'crossed-out ' : ''}door is open">${glyph(d.ch)}<div class="bar">${segs}</div></div>`;
    });
    // echoes and townspeople: one block per tick they act, dots for moves
    const actLane = (cls, label, acts, title) => {
      let b = `<i class="seg ${cls}" style="left:0;width:${pct(acts.length)}"></i>`;
      for (let t = 0; t < acts.length; t++) if (acts[t] !== 'W') b += `<i class="dot ${acts[t] === 'I' ? 'use' : ''}" style="left:${pct(t + .5)}"></i>`;
      return `<div class="lane" title="${title}"><span class="tag ${cls}">${label}</span><div class="bar">${b}</div></div>`;
    };
    tl.echoes.forEach((e, i) => { html += actLane('echo', i + 1, e, `Echo ${i + 1}: ${e.length} ticks recorded`); });
    L.npcs.forEach(p => { html += actLane('npc', '•', p.actions, `${p.name}'s schedule`); });
    // present: done, and redoable
    const fut = tl.future.slice().reverse();
    let pb = `<i class="seg now" style="left:0;width:${pct(tl.tick)}"></i>`;
    if (fut.length) pb += `<i class="seg redo" style="left:${pct(tl.tick)};width:${pct(fut.length)}"></i>`;
    html += `<div class="lane" title="You"><span class="tag you">You</span><div class="bar">${pb}</div></div>`;
    this.lanes.innerHTML = html;
    this.cursor.style.left = `calc(var(--tb-lane-pad) + (100% - var(--tb-lane-pad)) * ${tl.tick / n})`;
    this.label.textContent = tl.tick;
    $('tb-redo').disabled = !tl.future.length;
    $('tb-undo').disabled = !tl.current.length && !tl.echoes.length;
    $('tb-play').classList.toggle('on', !!g.playing);
    $('tb-play').setAttribute('aria-label', g.playing ? 'Pause' : 'Play: let time run');
  }
}
