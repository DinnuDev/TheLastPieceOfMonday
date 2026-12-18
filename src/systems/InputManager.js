// One input layer for keyboard, touch/mouse buttons and gamepads.
// Everything becomes a named action: L R U D W I rewind undo restart hint pause confirm back.
const REPEATABLE = new Set(['L', 'R', 'U', 'D', 'W', 'undo', 'redo']);
const FIRST_DELAY = 220, REPEAT = 120;

export class InputManager {
  constructor(handler) {
    this.handler = handler;
    this.keys = {};
    this.held = new Map(); // action -> { next }
    this.capture = null;   // when remapping a key
    this.gpPrev = {};
    this._down = e => this._key(e, true);
    this._up = e => this._key(e, false);
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    window.addEventListener('blur', () => this.held.clear());
  }
  setBindings(keys) { this.keys = keys; }

  actionForCode(code) {
    for (const [act, codes] of Object.entries(this.keys)) if (codes.includes(code)) return act;
    return null;
  }

  _key(e, down) {
    if (this.capture && down) { e.preventDefault(); const cb = this.capture; this.capture = null; cb(e.code); return; }
    const t = e.target;
    const typing = t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');
    if (typing) return;
    const act = this.actionForCode(e.code);
    if (!act) return;
    // Let buttons and links handle Enter/Space themselves when focused in menus.
    const onControl = t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'INPUT');
    if (onControl && (e.code === 'Enter' || e.code === 'Space') && !this.handler.gameplayFocus?.()) return;
    e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.press(act, 'key');
    } else this.release(act);
  }

  press(act, src) {
    this.handler(act, src);
    if (REPEATABLE.has(act)) this.held.set(act, { next: performance.now() + FIRST_DELAY });
  }
  release(act) { this.held.delete(act); }

  /** Wire on-screen buttons: any element with data-act. */
  bindButtons(root) {
    root.querySelectorAll('[data-act]').forEach(b => {
      const act = b.dataset.act;
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture?.(e.pointerId); } catch {} b.classList.add('pressed'); this.press(act, 'touch'); if (navigator.vibrate && this.haptics) try { navigator.vibrate(8); } catch {} });
      const end = () => { b.classList.remove('pressed'); this.release(act); };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end);
      b.addEventListener('click', e => { if (e.detail === 0) this.handler(act, 'key'); }); // keyboard activation
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }

  /** Called every frame: key repeat and gamepad polling. */
  update(now) {
    for (const [act, h] of this.held) {
      if (now >= h.next) { h.next = now + REPEAT; this.handler(act, 'repeat'); }
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const st = {
        L: p.buttons[14]?.pressed || ax < -.5, R: p.buttons[15]?.pressed || ax > .5,
        U: p.buttons[12]?.pressed || ay < -.5, D: p.buttons[13]?.pressed || ay > .5,
        I: p.buttons[0]?.pressed, undo: p.buttons[1]?.pressed, W: p.buttons[2]?.pressed,
        rewind: p.buttons[3]?.pressed || p.buttons[5]?.pressed, pause: p.buttons[9]?.pressed, hint: p.buttons[8]?.pressed, overview: p.buttons[4]?.pressed, play: p.buttons[6]?.pressed, redo: p.buttons[7]?.pressed,
      };
      for (const [act, on] of Object.entries(st)) {
        const was = this.gpPrev[act];
        if (on && !was) this.press(act, 'pad');
        if (!on && was) this.release(act);
        this.gpPrev[act] = on;
      }
      break;
    }
  }

  captureNext(cb) { this.capture = cb; }
}
