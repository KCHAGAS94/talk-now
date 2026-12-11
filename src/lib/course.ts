/**
 * Duolingo-style course path: MAX_LEVEL levels × N days, done strictly in order
 * (Level 1 Day 1 … Day N, then Level 2 Day 1 … and so on).
 *
 * Course days are the phrase categories named "Dia <n>". Phrases in any other
 * category are the user's own and live outside the path ("Minhas frases").
 */
import { MAX_LEVEL, type Phrase } from './types';

export type Stage = { level: number; day: number };

const DAY_RE = /^dia\s+(\d+)$/i;

export function dayNumber(category: string): number | null {
  const m = DAY_RE.exec(category.trim());
  return m ? Number(m[1]) : null;
}

export function dayCategory(day: number): string {
  return `Dia ${day}`;
}

export const stageKey = (s: Stage) => `${s.level}-${s.day}`;

export type CourseProgress = {
  /** Course day numbers in order (normally 1..30). */
  days: number[];
  /** Phrases of each course day, in order. */
  phrasesByDay: Map<number, Phrase[]>;
  /** Phrases outside the course. */
  ownPhrases: Phrase[];
  /** Every stage in the order it must be done. */
  stages: Stage[];
  /** The next lesson to do, or null when the whole course is finished. */
  current: Stage | null;
  isDone: (s: Stage) => boolean;
  isUnlocked: (s: Stage) => boolean;
  doneCount: number;
  /** Days with at least one finished lesson: their phrases are open for free practice. */
  practicedDays: number[];
  /** Highest level that has at least one finished lesson (0 if none). */
  levelReached: number;
};

/** `allUnlocked` (admin test mode) opens every stage without marking any as done. */
export function computeProgress(phrases: Phrase[], completed: Stage[], allUnlocked = false): CourseProgress {
  const phrasesByDay = new Map<number, Phrase[]>();
  const ownPhrases: Phrase[] = [];
  for (const p of phrases) {
    const d = dayNumber(p.category);
    if (d === null) ownPhrases.push(p);
    else phrasesByDay.set(d, [...(phrasesByDay.get(d) ?? []), p]);
  }
  const days = [...phrasesByDay.keys()].sort((a, b) => a - b);

  const stages: Stage[] = [];
  for (let level = 1; level <= MAX_LEVEL; level++) for (const day of days) stages.push({ level, day });

  const done = new Set(completed.map(stageKey));
  const isDone = (s: Stage) => done.has(stageKey(s));
  const current = stages.find((s) => !isDone(s)) ?? null;
  const isUnlocked = (s: Stage) => allUnlocked || isDone(s) || (current !== null && stageKey(current) === stageKey(s));

  const practicedDays = days.filter((d) => completed.some((c) => c.day === d));
  const levelReached = completed.reduce((m, c) => Math.max(m, c.level), 0);

  return {
    days,
    phrasesByDay,
    ownPhrases,
    stages,
    current,
    isDone,
    isUnlocked,
    doneCount: stages.filter(isDone).length,
    practicedDays,
    levelReached,
  };
}

/** Phrases available outside lessons (free practice, loop): finished days plus the user's own phrases. */
export function practicePhrases(progress: CourseProgress, includeCurrentDay = false): Phrase[] {
  const days = new Set(progress.practicedDays);
  if (includeCurrentDay && progress.current) days.add(progress.current.day);
  const fromCourse = progress.days.filter((d) => days.has(d)).flatMap((d) => progress.phrasesByDay.get(d) ?? []);
  return [...fromCourse, ...progress.ownPhrases];
}

/** XP for finishing a lesson: only the first time; redoing a day is review, worth no XP. */
export function lessonXp(firstTime: boolean, mistakes: number): number {
  if (!firstTime) return 0;
  return mistakes === 0 ? 15 : 10;
}
