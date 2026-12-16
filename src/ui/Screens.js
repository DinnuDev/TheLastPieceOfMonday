// DOM screens: HUD, chapter map, settings, controls, level-complete card, confirm dialog, toasts.
import { CHAPTERS, PLAN, chapterOf } from '../levels/index.js';
import { FRAGMENTS } from '../narrative/story.js';
import { DEFAULT_SETTINGS } from '../systems/SaveManager.js';
import { puzzlePath } from '../engine/Art.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ACTION_LABELS = {
  L: 'Walk left', R: 'Walk right', U: 'Climb up', D: 'Climb down', W: 'Wait one tick', I: 'Use (lever)',
  rewind: 'Rewind (wind the watch)', undo: 'Undo (step back)', redo: 'Redo (step forward)', play: 'Play / pause time', restart: 'Restart level', hint: 'Hint', overview: 'Overview / close camera', pause: 'Pause / back',
};
const TOUCH = { L: '◀', R: '▶', U: '▲', D: '▼', W: 'Wait', I: 'Use', rewind: 'Rewind', undo: 'Undo or timeline ◀◀', redo: 'Timeline ▶▶', play: 'Timeline ▶', restart: 'Pause menu', hint: '? button', overview: 'Eye button or pinch', pause: 'II button' };
const PAD = { L: 'D-pad / stick', R: 'D-pad / stick', U: 'D-pad / stick', D: 'D-pad / stick', W: 'X', I: 'A', rewind: 'Y or RB', undo: 'B', redo: 'RT', play: 'LT', restart: '—', hint: 'Back', overview: 'LB', pause: 'Start' };

export function keyName(code) {
  return ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace', Period: '.' }[code])
    || code.replace(/^Key/, '').replace(/^Digit/, '');
}

export class Screens {
  constructor(game) {
    this.game = game;
    this.selectedChapter = 1;
  }

  show(id) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
    const el = id && $(id);
    if (el) { const f = el.querySelector('.btn.primary:not([disabled]), button:not([disabled])'); setTimeout(() => f && f.focus({ preventScroll: true }), 30); }
  }
  hideAll() { for (const s of document.querySelectorAll('.screen')) s.hidden = true; }

  // ---------- HUD ----------
  hud(def, index, tl) {
    const ch = chapterOf(def.id);
    $('hud-chapter').textContent = `Chapter ${ch.number} · ${ch.levels.findIndex(l => l.id === def.id) + 1} of ${ch.levels.length}`;
    $('hud-title').textContent = def.title;
    $('hud-obj').textContent = def.objective;
    this.hudTick(tl);
  }
  hudTick(tl) {
    $('hud-tick').querySelector('span').textContent = tl.tick;
    const el = $('hud-echoes');
    if (!tl.maxEchoes) { el.innerHTML = '<span class="pip none">No echoes</span>'; el.hidden = false; return; }
    let h = '';
    for (let i = 0; i < tl.maxEchoes; i++) h += `<span class="pip ${i < tl.echoes.length ? 'on' : ''}">${i < tl.echoes.length ? i + 1 : ''}</span>`;
    el.innerHTML = h;
    el.setAttribute('aria-label', `Echoes ${tl.echoes.length} of ${tl.maxEchoes}`);
  }

  toast(html) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    const box = $('toasts'); box.appendChild(t); while (box.children.length > 3) box.firstElementChild.remove(); setTimeout(() => t.remove(), 3500);
  }
  status(text) { $('sr-status').textContent = text; }

  hint(text, n) {
    const s = $('hint-slip');
    s.innerHTML = `<b>Hint ${n}.</b> ${esc(text)} <span class="muted">(tap to close)</span>`;
    s.hidden = false;
  }

  // ---------- Chapter map ----------
  renderMap() {
    const save = this.game.save.data;
    const done = Object.keys(save.completed).length;
    const total = CHAPTERS.reduce((n, c) => n + c.levels.length, 0);
    $('map-progress').textContent = `${done} of ${total} rooms · ${save.fragments.length} of ${Object.keys(FRAGMENTS).length} memories found · Chapters ${CHAPTERS.length + 1}–10 in production`;
    const tabs = [...CHAPTERS.map(c => ({ number: c.number, title: c.title, open: true })), ...PLAN.map(c => ({ ...c, open: false }))];
    $('chapter-strip').innerHTML = tabs.map(c => `<button class="ch-tab ${c.open ? '' : 'locked'}" role="tab" aria-selected="${c.number === this.selectedChapter}" data-ch="${c.number}"><b>Chapter ${c.number}${c.open ? '' : ' · being written'}</b><span>${esc(c.title)}</span></button>`).join('');
    $('chapter-strip').querySelectorAll('.ch-tab').forEach(b => b.onclick = () => { this.game.audio.sfx('ui'); this.selectedChapter = +b.dataset.ch; this.renderMap(); });
    const body = $('chapter-body');
    const CH = CHAPTERS.find(c => c.number === this.selectedChapter);
    if (!CH) {
      const c = PLAN.find(x => x.number === this.selectedChapter);
      body.innerHTML = `<div class="locked-chapter"><h2>${esc(c.title)}</h2><p class="muted">This chapter is planned at ${c.levels} rooms and is still being written. Its outline is in the design document.</p></div>`;
      return;
    }
    const portrait = document.body.classList.contains('portrait');
    // Path points (percent of the map box): a lane winding from the Avery house to the station.
    const P = portrait
      ? [[30, 6], [70, 13], [32, 22], [68, 31], [30, 40], [70, 49], [32, 59], [68, 68], [30, 78], [66, 90]]
      : [[6, 70], [16, 34], [27, 68], [37, 30], [47, 66], [57, 28], [67, 64], [77, 30], [86, 66], [95, 32]];
    const unlocked = id => this.game.isUnlocked(id);
    const nodes = CH.levels.map((l, i) => {
      const st = save.completed[l.id] ? 'done' : unlocked(l.id) ? 'current' : 'locked';
      const frag = FRAGMENTS[l.id] ? (save.fragments.includes(l.id) ? 'found' : 'missing') : '';
      const [x, y] = P[i];
      const below = portrait ? 4.5 : (y > 50 ? 9 : -18);
      const nst = save.completed[l.id]?.stars || 0;
      return `<button class="node ${st}" style="left:${x}%;top:${y}%" data-level="${l.id}" ${st === 'locked' ? 'aria-disabled="true"' : ''} aria-label="Room ${i + 1}: ${esc(l.title)}${st === 'done' ? ', finished' : st === 'locked' ? ', locked' : ''}${frag === 'found' ? ', memory found' : frag === 'missing' ? ', a memory is hidden here' : ''}${nst ? `, ${nst} of 3 stars` : ''}">${i + 1}${nst ? `<span class="nstars" aria-hidden="true">${'★'.repeat(nst)}${'☆'.repeat(3 - nst)}</span>` : ''}${frag ? `<svg class="frag" viewBox="-12 -12 24 24" aria-hidden="true"><path d="${pieceD()}" fill="${frag === 'found' ? '#f6d98a' : 'none'}" stroke="#a7782f" stroke-width="2" ${frag === 'missing' ? 'stroke-dasharray="3 2"' : ''}/></svg>` : ''}</button>
        <span class="node-label" style="left:${portrait ? x + (x < 50 ? 22 : -22) : x}%;top:${portrait ? y - 2 : y + below}%">${esc(l.title)}</span>`;
    }).join('');
    const pathD = P.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    body.innerHTML = `<div class="chapter-info"><p><strong>${esc(CH.location)}.</strong> <span class="muted">Replay any room you have finished. Hollow puzzle pieces mark memories still to find.</span></p></div>
      <div class="map-wrap"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${pathD}" fill="none" stroke="#2a2119" stroke-width="0.6" stroke-dasharray="1.6 1.4" vector-effect="non-scaling-stroke" style="stroke-width:3px"/></svg>${nodes}</div>`;
    body.querySelectorAll('.node').forEach(b => b.onclick = () => {
      if (b.getAttribute('aria-disabled') === 'true') { this.game.audio.sfx('refuse'); this.toast('Finish the room before this one first.'); return; }
      this.game.audio.sfx('ui'); this.game.startLevel(b.dataset.level);
    });
  }

  // ---------- Settings ----------
  renderSettings() {
    const s = this.game.save.data.settings, f = $('settings-form');
    for (const el of f.elements) {
      if (!el.name) continue;
      const v = s[el.name];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.name === 'reducedMotion') el.value = v === null ? '' : String(v);
      else el.value = v;
    }
    f.oninput = f.onchange = e => {
      const el = e.target; if (!el.name) return;
      let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      if (el.name === 'reducedMotion') v = el.value === '' ? null : el.value === 'true';
      s[el.name] = v;
      this.game.applySettings();
      this.game.save.save();
    };
    const km = $('keymap');
    km.innerHTML = Object.keys(ACTION_LABELS).map(a => `<div class="keyrow"><span>${ACTION_LABELS[a]}</span><span class="muted">${(s.keys[a] || []).map(c => `<kbd>${esc(keyName(c))}</kbd>`).join(' ')}</span><button type="button" class="btn small" data-key="${a}">Change</button></div>`).join('');
    km.querySelectorAll('[data-key]').forEach(b => b.onclick = () => {
      b.textContent = 'Press a key…';
      this.game.input.captureNext(code => {
        if (code === 'Escape') { this.renderSettings(); return; }
        // Remove the key from any other action, then make it this action's main key.
        for (const k of Object.keys(s.keys)) s.keys[k] = s.keys[k].filter(c => c !== code);
        s.keys[b.dataset.key] = [code, ...(s.keys[b.dataset.key] || []).filter(c => c !== code)].slice(0, 2);
        this.game.applySettings(); this.game.save.save(); this.renderSettings();
      });
    });
    $('keys-reset').onclick = () => { s.keys = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.keys)); this.game.applySettings(); this.game.save.save(); this.renderSettings(); };
    $('save-mode').textContent = {
      indexeddb: 'Progress is saved automatically in this browser (IndexedDB).',
      localstorage: 'Progress is saved automatically in this browser (local storage).',
      memory: 'This browser is not letting the game store data, so progress lasts only until you close the page.',
    }[this.game.save.mode];
    $('reset-progress').onclick = () => this.confirm('Erase all progress?', 'Finished rooms, memories and achievements will be forgotten. Settings are kept.', () => { this.game.save.reset(); this.game.toMenu(); });
  }

  renderControls() {
    const s = this.game.save.data.settings;
    $('controls-body').innerHTML = Object.keys(ACTION_LABELS).map(a => `<tr><td>${ACTION_LABELS[a]}</td><td>${(s.keys[a] || []).map(c => `<kbd>${esc(keyName(c))}</kbd>`).join(' ')}</td><td>${TOUCH[a]}</td><td>${PAD[a]}</td></tr>`).join('');
  }

  confirm(title, text, yes) {
    const back = this.current;
    $('confirm-title').textContent = title; $('confirm-text').textContent = text;
    const prevVisible = [...document.querySelectorAll('.screen')].find(s => !s.hidden);
    $('confirm').hidden = false; $('confirm-no').focus();
    const close = () => { $('confirm').hidden = true; prevVisible && prevVisible.querySelector('button')?.focus(); };
    $('confirm-yes').onclick = () => { close(); yes(); };
    $('confirm-no').onclick = close;
  }

  // ---------- Level complete ----------
  done(def, index, result, newFragment, isLast) {
    const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
    const labels = ['Solved', result.par ? `${result.ticks} / ${result.par} ticks` : 'Quick', 'No hints'];
    $('done-stars').innerHTML = (result.stars || [true, false, false]).map((on, i) => `<div class="st ${on ? 'on' : ''}">${STAR}<span>${labels[i]}</span></div>`).join('');
    $('done-stars').setAttribute('aria-label', `${(result.stars || []).filter(Boolean).length} of 3 stars`);
    const ch = chapterOf(def.id);
    $('done-kicker').textContent = `Chapter ${ch.number} · Room ${ch.levels.findIndex(l => l.id === def.id) + 1} of ${ch.levels.length}`;
    $('done-title').textContent = def.title;
    $('done-stats').innerHTML = [
      ['Ticks', result.ticks], ['Echoes used', `${result.echoes}/${def.maxEchoes}`],
      ['Memory', FRAGMENTS[def.id] ? (result.fragment ? 'Found' : 'Hidden') : '—'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    const fr = FRAGMENTS[def.id];
    $('done-fragment').innerHTML = (newFragment && fr) ? `<div class="memory"><h3>${esc(fr.title)}</h3><p>${esc(fr.text)}</p></div>` : (fr && !result.fragment ? '<p class="muted">A memory is still hidden in this room.</p>' : '');
    $('d-next').textContent = isLast ? (CHAPTERS.some(c => c.number === ch.number + 1) ? `Chapter ${ch.number + 1}` : 'End of chapter') : 'Next room';
    this.show('done');
  }
}

function pieceD() {
  // A small jigsaw-piece outline for map markers (same shape as the in-game fragment).
  const s = 7;
  return `M${-s} ${-s} L${-s * .25} ${-s} A${s * .3} ${s * .3} 0 0 1 ${s * .35} ${-s} L${s} ${-s} L${s} ${-s * .3} A${s * .3} ${s * .3} 0 0 1 ${s} ${s * .3} L${s} ${s} L${-s} ${s} L${-s} ${s * .3} A${s * .3} ${s * .3} 0 0 0 ${-s} ${-s * .3} Z`;
}
export { esc, puzzlePath };
