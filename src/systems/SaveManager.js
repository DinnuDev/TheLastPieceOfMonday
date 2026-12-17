// Persistent save: IndexedDB first, localStorage as a fallback, memory as a last resort.
// Saves are versioned, validated on load, migrated forward, and backed up before overwrite.
export const SAVE_VERSION = 2;
const DB = 'last-piece-of-monday', STORE = 'saves', KEY = 'slot1', LS_KEY = 'tlpom.save', LS_BACKUP = 'tlpom.save.backup';

export const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.6, sfx: 0.8,
  textSize: 'm', reducedMotion: null, highContrast: false,
  quality: 'auto', graphicsRev: 2, echoPaths: true, touchControls: 'auto', textSpeed: 'normal', camera: 1,
  keys: {
    L: ['ArrowLeft', 'KeyA'], R: ['ArrowRight', 'KeyD'], U: ['ArrowUp', 'KeyW'], D: ['ArrowDown', 'KeyS'],
    W: ['Space', 'Period'], I: ['KeyE', 'Enter'], rewind: ['KeyR'], undo: ['KeyZ', 'Backspace'],
    restart: ['KeyT'], hint: ['KeyH'], pause: ['Escape', 'KeyP'], overview: ['KeyO', 'KeyV'], redo: ['KeyY'], play: ['KeyF'],
  },
};

export function defaultSave() {
  return {
    version: SAVE_VERSION,
    created: Date.now(), updated: Date.now(),
    currentLevel: 'c1-01',
    completed: {},          // levelId -> { ticks, echoes, fragment, best }
    fragments: [],          // levelIds whose memory fragment was found
    seen: [],               // story scenes already shown
    achievements: [],
    storyFlags: {},
    inProgress: null,       // { level, echoes, current } so a half-solved room survives closing the tab
    stats: { rewinds: 0, steps: 0, undos: 0, playMs: 0 },
    settings: structuredCloneSafe(DEFAULT_SETTINGS),
  };
}

function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }

export function validateSave(s) {
  if (!s || typeof s !== 'object') return false;
  if (s.version !== SAVE_VERSION) return false;
  if (typeof s.currentLevel !== 'string') return false;
  if (!s.completed || typeof s.completed !== 'object' || Array.isArray(s.completed)) return false;
  if (!Array.isArray(s.fragments) || !Array.isArray(s.seen) || !Array.isArray(s.achievements)) return false;
  if (!s.settings || typeof s.settings !== 'object') return false;
  return true;
}

/** Bring any older save up to the current version. Returns null if it cannot be understood. */
export function migrateSave(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let s = raw;
  if (s.version === 1) {
    // v1 (prototype): { level, done: [ids], volume }
    const d = defaultSave();
    d.currentLevel = typeof s.level === 'string' ? s.level : d.currentLevel;
    for (const id of Array.isArray(s.done) ? s.done : []) if (typeof id === 'string') d.completed[id] = { ticks: 0, echoes: 0, fragment: false };
    if (typeof s.volume === 'number') d.settings.master = Math.max(0, Math.min(1, s.volume));
    s = d;
  }
  if (s.version !== SAVE_VERSION) return null;
  // Fill in anything added since, without discarding the player's data.
  const d = defaultSave();
  const merged = { ...d, ...s, stats: { ...d.stats, ...(s.stats || {}) }, settings: { ...d.settings, ...(s.settings || {}) } };
  merged.settings.keys = { ...d.settings.keys, ...((s.settings && s.settings.keys) || {}) };
  // 0.6 added Auto and Ultra graphics: an old default of High becomes Auto, so computers get Ultra.
  if ((s.settings?.graphicsRev || 0) < 2) { if (merged.settings.quality === 'high') merged.settings.quality = 'auto'; merged.settings.graphicsRev = 2; }
  return validateSave(merged) ? merged : null;
}

export class SaveManager {
  constructor() { this.mode = 'memory'; this.data = defaultSave(); this.notice = null; this._timer = null; }

  async init() {
    let raw = null;
    try { this.db = await openDB(); this.mode = 'indexeddb'; raw = await idbGet(this.db, KEY); }
    catch { this.db = null; }
    if (!this.db) {
      try { localStorage.setItem('tlpom.probe', '1'); localStorage.removeItem('tlpom.probe'); this.mode = 'localstorage'; raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); }
      catch { this.mode = 'memory'; }
    }
    if (raw) {
      const m = migrateSave(raw);
      if (m) this.data = m;
      else {
        this.notice = 'Your save could not be read, so a fresh one was started. The old data was kept as a backup.';
        try { localStorage.setItem(LS_BACKUP, JSON.stringify(raw)); } catch {}
      }
    }
    return this.data;
  }

  get hasProgress() { return Object.keys(this.data.completed).length > 0 || !!this.data.inProgress; }

  /** Debounced write so rapid moves do not hammer storage. */
  save(immediate = false) {
    this.data.updated = Date.now();
    clearTimeout(this._timer);
    if (immediate) return this._write();
    this._timer = setTimeout(() => this._write(), 400);
  }

  async _write() {
    const copy = JSON.parse(JSON.stringify(this.data));
    try {
      if (this.mode === 'indexeddb') await idbPut(this.db, KEY, copy);
      else if (this.mode === 'localstorage') localStorage.setItem(LS_KEY, JSON.stringify(copy));
    } catch {
      // Storage full or revoked: fall back rather than lose the session.
      try { localStorage.setItem(LS_KEY, JSON.stringify(copy)); this.mode = 'localstorage'; } catch { this.mode = 'memory'; }
    }
  }

  reset() { const settings = this.data.settings; this.data = defaultSave(); this.data.settings = settings; this.save(true); }
}

function openDB() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}
function idbGet(db, key) {
  return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
function idbPut(db, key, val) {
  return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
