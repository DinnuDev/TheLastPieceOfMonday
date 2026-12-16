// All chapters in play order, plus helpers to find a level's chapter.
import { CHAPTER_1, SOLUTIONS, CHAPTER_PLAN } from './chapter1.js';
import { CHAPTER_2, SOLUTIONS_2 } from './chapter2.js';

export const CHAPTERS = [CHAPTER_1, CHAPTER_2];
export const ALL_LEVELS = CHAPTERS.flatMap(c => c.levels.map(l => ({ ...l, chapter: c.number })));
export const ALL_SOLUTIONS = { ...SOLUTIONS, ...SOLUTIONS_2 };
export const PLAN = CHAPTER_PLAN.filter(c => !CHAPTERS.some(b => b.number === c.number));
export const chapterOf = id => CHAPTERS.find(c => c.levels.some(l => l.id === id));

/** Par: ticks in the final timeline of the shortest known solution, plus two. */
export function parOf(id) {
  const s = ALL_SOLUTIONS[id]; if (!s) return null;
  return s.min.split('|').at(-1).length + 2; // a little slack over the shortest known run
}
/** First timeline of the known solution, for the "Show me" hint. */
export function demoOf(id) {
  const s = ALL_SOLUTIONS[id]; if (!s) return null;
  return s.min.split('|');
}
