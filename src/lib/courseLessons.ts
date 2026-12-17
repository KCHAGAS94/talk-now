// Lessons of the "Curso" tab (separate from the day-by-day path on the Vocabulário tab).

import { getMeta, setMeta } from './db';

/**
 * One item of a lesson: what is shown big (a letter, a number), its English word when it
 * isn't the same thing, and how it sounds (American English, written the Brazilian way).
 * `say` is what the English voice reads when the item is tapped.
 */
export type LessonItem = { label: string; english?: string; phonetic: string; say: string };

export type LessonSection = { title?: string; items: LessonItem[] };

export type CourseLesson = {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  intro: string;
  /** grid = big tiles (letters); list = rows "label · English · phonetic" (numbers). */
  layout: 'grid' | 'list';
  sections: LessonSection[];
  playAllLabel: string;
};

const letter = (l: string, phonetic: string): LessonItem => ({ label: l, phonetic, say: l });
const num = (n: number, english: string, phonetic: string): LessonItem => ({ label: String(n), english, phonetic, say: english });

const ALPHABET: LessonItem[] = [
  letter('A', 'éi'),
  letter('B', 'bí'),
  letter('C', 'sí'),
  letter('D', 'dí'),
  letter('E', 'í'),
  letter('F', 'éf'),
  letter('G', 'djí'),
  letter('H', 'éitch'),
  letter('I', 'ái'),
  letter('J', 'djéi'),
  letter('K', 'kéi'),
  letter('L', 'él'),
  letter('M', 'ém'),
  letter('N', 'én'),
  letter('O', 'ôu'),
  letter('P', 'pí'),
  letter('Q', 'kiú'),
  letter('R', 'ár'),
  letter('S', 'és'),
  letter('T', 'tí'),
  letter('U', 'iú'),
  letter('V', 'ví'),
  letter('W', 'dâ-bou-iú'),
  letter('X', 'éks'),
  letter('Y', 'uái'),
  letter('Z', 'zí'),
];

// "r" between vowels (twenty, thirty…) sounds like the "r" of "caro", as Americans say it.
const NUMBERS: LessonSection[] = [
  {
    title: '1 a 10',
    items: [
      num(1, 'One', 'uân'),
      num(2, 'Two', 'tchú'),
      num(3, 'Three', 'thrí'),
      num(4, 'Four', 'fór'),
      num(5, 'Five', 'fáiv'),
      num(6, 'Six', 'síks'),
      num(7, 'Seven', 'sé-vên'),
      num(8, 'Eight', 'éit'),
      num(9, 'Nine', 'náin'),
      num(10, 'Ten', 'tén'),
    ],
  },
  {
    title: '11 a 20',
    items: [
      num(11, 'Eleven', 'i-lé-vên'),
      num(12, 'Twelve', 'tuélv'),
      num(13, 'Thirteen', 'thâr-tín'),
      num(14, 'Fourteen', 'fór-tín'),
      num(15, 'Fifteen', 'fíf-tín'),
      num(16, 'Sixteen', 'siks-tín'),
      num(17, 'Seventeen', 'sé-vên-tín'),
      num(18, 'Eighteen', 'ei-tín'),
      num(19, 'Nineteen', 'náin-tín'),
      num(20, 'Twenty', 'tuén-ti'),
    ],
  },
  {
    title: 'Dezenas: 10 a 100',
    items: [
      num(10, 'Ten', 'tén'),
      num(20, 'Twenty', 'tuén-ti'),
      num(30, 'Thirty', 'thâr-ri'),
      num(40, 'Forty', 'fór-ri'),
      num(50, 'Fifty', 'fíf-ti'),
      num(60, 'Sixty', 'síks-ti'),
      num(70, 'Seventy', 'sé-vên-ti'),
      num(80, 'Eighty', 'éi-ri'),
      num(90, 'Ninety', 'náin-ri'),
      num(100, 'One hundred', 'uân rân-drêd'),
    ],
  },
  {
    title: 'Centenas: 100 a 1000',
    items: [
      num(100, 'One hundred', 'uân rân-drêd'),
      num(200, 'Two hundred', 'tchú rân-drêd'),
      num(300, 'Three hundred', 'thrí rân-drêd'),
      num(400, 'Four hundred', 'fór rân-drêd'),
      num(500, 'Five hundred', 'fáiv rân-drêd'),
      num(600, 'Six hundred', 'síks rân-drêd'),
      num(700, 'Seven hundred', 'sé-vên rân-drêd'),
      num(800, 'Eight hundred', 'éit rân-drêd'),
      num(900, 'Nine hundred', 'náin rân-drêd'),
      num(1000, 'One thousand', 'uân tháu-zând'),
    ],
  },
];

export const COURSE_LESSONS: CourseLesson[] = [
  {
    id: 'alfabeto',
    number: 1,
    title: 'Alfabeto',
    subtitle: 'As 26 letras e como se fala o nome de cada uma',
    intro: 'Toque numa letra para ouvir. Embaixo de cada uma está como se fala o nome dela em inglês, escrito do jeito brasileiro.',
    layout: 'grid',
    sections: [{ items: ALPHABET }],
    playAllLabel: 'Ouvir o alfabeto inteiro',
  },
  {
    id: 'numeros',
    number: 2,
    title: 'Números',
    subtitle: 'De 1 a 20, as dezenas e as centenas até 1000',
    intro:
      'Toque num número para ouvir. Ao lado está o nome em inglês e como se fala, escrito do jeito brasileiro. ' +
      'Repare: "teen" (13 a 19) é forte e longo (tín); "ty" (20, 30…) é curto (ti / ri).',
    layout: 'list',
    sections: NUMBERS,
    playAllLabel: 'Ouvir todos os números',
  },
];

export const findCourseLesson = (id: string | undefined) => COURSE_LESSONS.find((l) => l.id === id);

// ---------- notes (one per lesson, separate from the day notes) ----------

const noteKey = (id: string) => `courseNote:${id}`;

export async function getCourseNote(id: string): Promise<string> {
  return (await getMeta(noteKey(id))) ?? '';
}

export async function saveCourseNote(id: string, text: string): Promise<void> {
  await setMeta(noteKey(id), text.trim() ? text : '');
}

/** Lessons that have a note, in course order. */
export async function getAllCourseNotes(): Promise<{ lesson: CourseLesson; text: string }[]> {
  const out: { lesson: CourseLesson; text: string }[] = [];
  for (const lesson of COURSE_LESSONS) {
    const text = await getCourseNote(lesson.id);
    if (text.trim()) out.push({ lesson, text });
  }
  return out;
}
