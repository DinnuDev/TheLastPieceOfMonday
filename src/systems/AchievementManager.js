// Achievements: checked against save data after notable events.
export const ACHIEVEMENTS = [
  { id: 'first-echo', title: 'Footprints That Keep Walking', desc: 'Create your first echo.' },
  { id: 'two-echoes', title: 'A Well-Organised Crowd', desc: 'Have two echoes in the same morning.' },
  { id: 'first-fragment', title: 'Something Left Behind', desc: 'Find a memory fragment.' },
  { id: 'all-fragments-c1', title: 'Pieces of Monday', desc: 'Find every memory fragment in Chapter 1.' },
  { id: 'pruett', title: 'Late Tomorrow', desc: 'Get through Mrs. Pruett\'s side gate.' },
  { id: 'chapter-1', title: 'The Morning That Wouldn\'t End', desc: 'Finish Chapter 1.' },
  { id: 'first-memory', title: 'It Comes Back to Me', desc: 'Take your first memory orb.' },
  { id: 'all-fragments-c2', title: 'Forgotten Hours', desc: 'Find every memory fragment in Chapter 2.' },
  { id: 'felix', title: 'Page Twenty', desc: 'Get Felix safely across the landing.' },
  { id: 'chapter-2', title: 'The House of Forgotten Hours', desc: 'Finish Chapter 2.' },
  { id: 'no-undo', title: 'Measure Twice', desc: 'Finish a level that needs echoes without using undo.' },
  { id: 'hundred-rewinds', title: 'Groundhog Who?', desc: 'Wind the watch 100 times.' },
];

export class AchievementManager {
  constructor(save, onUnlock) { this.save = save; this.onUnlock = onUnlock; }
  has(id) { return this.save.data.achievements.includes(id); }
  unlock(id) {
    if (this.has(id)) return;
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (!a) return;
    this.save.data.achievements.push(id);
    this.save.save();
    this.onUnlock?.(a);
  }
}
