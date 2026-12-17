// All sound is synthesised with the Web Audio API: no external files, works offline.
// Audio starts only after the player's first click or key press (browser autoplay rules).

const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);

// Chapter 1 theme: a music-box waltz in D major that never quite resolves.
const THEME_C1 = {
  bpm: 84,
  melody: [74, 0, 78, 81, 0, 78, 76, 0, 74, 73, 0, 71, 74, 0, 0, 0, 76, 0, 78, 79, 0, 81, 78, 0, 76, 74, 0, 73, 71, 0, 0, 0,
    74, 0, 78, 81, 0, 83, 81, 0, 78, 76, 0, 78, 79, 0, 0, 0, 81, 0, 79, 78, 0, 76, 74, 0, 73, 71, 0, 69, 71, 0, 0, 0],
  bass: [50, 50, 47, 47, 43, 43, 45, 45, 50, 50, 47, 47, 43, 45, 50, 45],
};
const THEME_MENU = {
  bpm: 66,
  melody: [69, 0, 74, 0, 76, 0, 78, 0, 76, 0, 74, 0, 71, 0, 0, 0, 69, 0, 71, 0, 74, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0],
  bass: [50, 50, 43, 43, 47, 47, 45, 45],
};

export class AudioManager {
  constructor() { this.ctx = null; this.vol = { master: .8, music: .6, sfx: .8 }; this.track = null; this.timer = null; this.enabled = true; }

  /**
   * Silence everything while the game can't be seen (tab hidden, window minimised, phone locked)
   * and bring it back when it can. Suspending the audio clock also holds the music where it was.
   */
  setAway(away) {
    this.away = away;
    if (!this.ctx) return;
    if (away) { if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    else if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.away) this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain(); this.sfxBus = this.ctx.createGain();
      // a soft room reverb made from a short feedback delay
      const d = this.ctx.createDelay(1); d.delayTime.value = .23;
      const fb = this.ctx.createGain(); fb.gain.value = .32;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      this.musicBus.connect(this.master); this.sfxBus.connect(this.master);
      this.musicBus.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.master);
      this.applyVolumes();
      if (this.pending) { const p = this.pending; this.pending = null; this.playMusic(p); }
    } catch { this.enabled = false; }
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, .05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * .5, t, .05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, .05);
  }

  playMusic(name) {
    if (!this.ctx) { this.pending = name; return; }
    if (this.track === name) return;
    this.stopMusic();
    this.track = name;
    const song = name === 'menu' ? THEME_MENU : THEME_C1;
    const step = 60 / song.bpm / 2;
    let i = 0, next = this.ctx.currentTime + .1;
    const schedule = () => {
      if (!this.ctx || this.track !== name) return;
      while (next < this.ctx.currentTime + .6) {
        const m = song.melody[i % song.melody.length];
        if (m) this._musicBox(NOTE(m), next, step * 3);
        if (i % 4 === 0) { const b = song.bass[(i / 4) % song.bass.length]; this._pad(NOTE(b), next, step * 4.2); }
        next += step; i++;
      }
      this.timer = setTimeout(schedule, 200);
    };
    schedule();
  }
  stopMusic() { clearTimeout(this.timer); this.track = null; }
  duck(on) { if (this.ctx) this.musicBus.gain.setTargetAtTime(this.vol.music * (on ? .18 : .5), this.ctx.currentTime, .2); }

  _musicBox(f, t, len) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01;
    const g2 = c.createGain(); g2.gain.value = .12;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.musicBus);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .005); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.start(t); o2.start(t); o.stop(t + len + .05); o2.stop(t + len + .05);
  }
  _pad(f, t, len) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 600;
    o.connect(lp); lp.connect(g); g.connect(this.musicBus);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .3); g.gain.linearRampToValueAtTime(0, t + len);
    o.start(t); o.stop(t + len + .1);
  }

  _tone(f, dur, type = 'sine', vol = .3, slide = 0, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + .05);
  }
  _noise(dur, freq, vol = .25, q = 1, delay = 0, sweep = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t);
  }

  sfx(name, arg) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'step': this._noise(.05, 1400 + Math.random() * 300, .12, 2); break;
      case 'bump': this._tone(110, .08, 'triangle', .2); break;
      case 'push': this._noise(.18, 260, .35, 1.5); this._tone(80, .15, 'sine', .2); break;
      case 'climb': this._noise(.06, 900, .1, 3); break;
      case 'land': this._noise(.1, 300, .25, 1); break;
      case 'plate-down': this._tone(520, .06, 'square', .06); this._tone(260, .12, 'sine', .2); break;
      case 'plate-up': this._tone(300, .08, 'sine', .12); break;
      case 'door-open': this._noise(.45, 700, .18, 4, 0, .4); this._tone(180, .3, 'triangle', .08, 1.4); break;
      case 'door-close': this._noise(.25, 500, .2, 3, 0, .6); this._tone(90, .2, 'sine', .25); break;
      case 'lever': this._noise(.04, 2000, .25, 4); this._tone(200, .1, 'square', .08, .6, .02); break;
      case 'rewind': this._noise(.9, 400, .2, 6, 0, 8); [1568, 1318, 1175, 988, 880, 784].forEach((f, i) => this._tone(f, .3, 'sine', .1, 1, i * .1)); break;
      case 'echo': [784, 988, 1175].forEach((f, i) => this._tone(f, .7, 'sine', .14, 1, i * .07)); break;
      case 'undo': this._tone(660, .08, 'sine', .12, .7); break;
      case 'refuse': this._tone(196, .14, 'triangle', .2); this._tone(185, .14, 'triangle', .2, 1, .1); break;
      case 'fragment': [1175, 1480, 1760, 2349].forEach((f, i) => this._tone(f, .9, 'sine', .12, 1, i * .09)); break;
      case 'win': [74, 78, 81, 86].forEach((n, i) => this._tone(NOTE(n), 1.2, 'sine', .18, 1, i * .12)); break;
      case 'ui': this._tone(880, .05, 'sine', .1); break;
      case 'memory': [587, 740, 880, 1175, 1480].forEach((f, i) => this._tone(f, 1.4, 'sine', .12, 1.003, i * .07)); this._noise(1.2, 3000, .05, 2, 0, .3); break;
      case 'ghost-on': this._tone(1320, .4, 'sine', .05, .7); break;
      case 'ghost-off': this._tone(440, .5, 'triangle', .06, .5); break;
      case 'blip': if (arg) this._tone(arg * (0.95 + Math.random() * .1), .04, 'triangle', .05); break;
      case 'achievement': [988, 1319, 1568].forEach((f, i) => this._tone(f, .5, 'sine', .14, 1, i * .1)); break;
    }
  }
}
