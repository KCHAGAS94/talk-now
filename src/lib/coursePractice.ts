// Exercises for the "Curso" lessons, built from the lesson's own items, so every lesson
// (and any new one) gets a "Praticar" round and a "Desafio" with no extra data.

import type { CourseLesson, LessonItem } from './courseLessons';
import { normalizeSpeech } from './speechMatch';

export type PracticeMode = 'practice' | 'challenge';

export type Question =
  /** Hear the word, pick it among 4. */
  | { id: string; kind: 'listen'; item: LessonItem; options: LessonItem[] }
  /** See the meaning (color, Portuguese, digit, phonetic), pick the English among 4. */
  | { id: string; kind: 'meaning'; item: LessonItem; options: LessonItem[] }
  /** See the meaning, say it in English (speech recognition). */
  | { id: string; kind: 'speak'; item: LessonItem }
  /** Hear the word, type it. */
  | { id: string; kind: 'write'; item: LessonItem }
  /** Join 4 English words with their meanings. */
  | { id: string; kind: 'match'; items: LessonItem[] }
  /** Tap 4 items in their natural order (A→Z, Monday→Sunday). `items` is the right order. */
  | { id: string; kind: 'order'; items: LessonItem[] };

export type QuestionKind = Question['kind'];

/** A question asked again at the end of "Praticar" because it was answered wrong. */
export type RoundQuestion = Question & { retry?: boolean };

export const CHALLENGE_LIVES = 3;
const PRACTICE_KINDS: QuestionKind[] = ['listen', 'meaning', 'match', 'speak', 'write', 'listen', 'order', 'meaning', 'speak', 'write'];
const CHALLENGE_KINDS: QuestionKind[] = ['listen', 'meaning', 'speak', 'write', 'match', 'listen', 'meaning', 'speak', 'write', 'order'];

/** Letters are shown and answered as the letter itself; everything else by its English word. */
export const isLetterLesson = (lesson: CourseLesson) => lesson.layout === 'grid';
export const answerText = (item: LessonItem) => item.english ?? item.label;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type PoolItem = { item: LessonItem; section: number };

/** Every item once (numbers like 10 and 100 appear in two sections). */
function itemPool(lesson: CourseLesson): PoolItem[] {
  const seen = new Set<string>();
  const out: PoolItem[] = [];
  lesson.sections.forEach((s, section) =>
    s.items.forEach((item) => {
      const k = answerText(item);
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ item, section });
    }),
  );
  return out;
}

/** The answer plus 3 others, preferably from the same section (harder to rule out). */
function optionsFor(target: PoolItem, pool: PoolItem[]): LessonItem[] {
  const others = pool.filter((p) => answerText(p.item) !== answerText(target.item));
  const same = shuffle(others.filter((p) => p.section === target.section));
  const rest = shuffle(others.filter((p) => p.section !== target.section));
  return shuffle([target.item, ...[...same, ...rest].slice(0, 3).map((p) => p.item)]);
}

/** 4 items for "Ligue os pares", with different meanings. */
function matchItems(pool: PoolItem[]): LessonItem[] {
  return shuffle(pool)
    .slice(0, 4)
    .map((p) => p.item);
}

/** 4 consecutive items of an ordered section ("Wed, Thu, Fri, Sat"), or null if the lesson has none. */
function orderItems(lesson: CourseLesson): LessonItem[] | null {
  const sections = lesson.sections.filter((s) => s.ordered && s.items.length >= 4);
  if (!sections.length) return null;
  const s = sections[Math.floor(Math.random() * sections.length)];
  const start = Math.floor(Math.random() * (s.items.length - 3));
  return s.items.slice(start, start + 4);
}

let nextId = 0;
const qid = () => `q${++nextId}`;

/** A practice round (fixed mix of kinds) or a challenge (shuffled mix), 10 questions. */
export function buildRound(lesson: CourseLesson, mode: PracticeMode): Question[] {
  const pool = itemPool(lesson);
  const kinds = mode === 'practice' ? PRACTICE_KINDS : shuffle(CHALLENGE_KINDS);
  // Single-item questions walk through the shuffled items, so each one shows up before any repeats.
  let queue: PoolItem[] = [];
  const nextItem = () => {
    if (!queue.length) queue = shuffle(pool);
    return queue.pop()!;
  };

  return kinds.map((kind): Question => {
    if (kind === 'order') {
      const items = orderItems(lesson);
      if (items) return { id: qid(), kind, items };
      return { id: qid(), kind: 'match', items: matchItems(pool) };
    }
    if (kind === 'match') return { id: qid(), kind, items: matchItems(pool) };
    const p = nextItem();
    if (kind === 'listen' || kind === 'meaning') return { id: qid(), kind, item: p.item, options: optionsFor(p, pool) };
    return { id: qid(), kind, item: p.item };
  });
}

/** Same question again at the end of the round (a wrong answer in "Praticar"), with new options. */
export function retryOf(q: Question): RoundQuestion {
  if (q.kind === 'listen' || q.kind === 'meaning') return { ...q, id: qid(), options: shuffle(q.options), retry: true };
  return { ...q, id: qid(), retry: true };
}

// ---------- checking typed and spoken answers ----------

// What the recognizer may write when someone says a letter's name ("bee", "see", "why").
const LETTER_SOUNDS: Record<string, string[]> = {
  a: ['hey', 'eh', 'ay'],
  b: ['be', 'bee'],
  c: ['see', 'sea', 'si'],
  d: ['dee'],
  e: ['ee'],
  f: ['ef', 'eff'],
  g: ['gee', 'jee', 'ji'],
  h: ['age', 'each'],
  i: ['eye', 'aye', 'hi'],
  j: ['jay', 'jey'],
  k: ['kay', 'okay', 'cay'],
  l: ['el', 'elle', 'ell'],
  m: ['em', 'am'],
  n: ['en', 'and', 'in'],
  o: ['oh', 'owe'],
  p: ['pee', 'pea'],
  q: ['queue', 'cue', 'kew'],
  r: ['are', 'our', 'ar'],
  s: ['es', 'ess', 'yes'],
  t: ['tea', 'tee'],
  u: ['you', 'yu'],
  v: ['vee', 'we'],
  w: ['double you', 'double u'],
  x: ['ex', 'eggs'],
  y: ['why', 'wye'],
  z: ['zee', 'zed'],
};

const has = (text: string, words: string) => ` ${text} `.includes(` ${words} `);
// Words written together or apart count the same ("goodbye" = "good bye").
const squash = (text: string) => text.replace(/ /g, '');

/** Whether what the recognizer heard is the item ("100" and "one hundred" both count). */
export function spokenMatches(item: LessonItem, heard: string, letter: boolean): boolean {
  const h = normalizeSpeech(heard);
  if (!h) return false;
  if (letter) {
    const l = item.label.toLowerCase();
    return h === l || has(h, l) || (LETTER_SOUNDS[l] ?? []).some((s) => h === s || has(h, s));
  }
  const expected = [item.english ?? '', /\d/.test(item.label) ? item.label : ''].map(normalizeSpeech).filter(Boolean);
  return expected.some((e) => h === e || has(h, e) || squash(h).includes(squash(e)));
}

/** Typed answer: case, punctuation and hyphens don't matter; numbers must be written out ("seven", not "7"). */
export function typedMatches(item: LessonItem, typed: string, letter: boolean): boolean {
  const t = typed.trim();
  if (!t) return false;
  if (letter) return t.toLowerCase() === item.label.toLowerCase();
  if (/\d/.test(t)) return false;
  return squash(normalizeSpeech(t)) === squash(normalizeSpeech(answerText(item)));
}
