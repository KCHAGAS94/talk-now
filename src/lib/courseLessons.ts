// Lessons of the "Curso" tab (separate from the day-by-day path on the Vocabulário tab).

/** One letter: how it is written and how its name sounds (American English, written the Brazilian way). */
export type Letter = { letter: string; phonetic: string };

export type CourseLesson = {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  letters: Letter[];
};

const ALPHABET: Letter[] = [
  { letter: 'A', phonetic: 'éi' },
  { letter: 'B', phonetic: 'bí' },
  { letter: 'C', phonetic: 'sí' },
  { letter: 'D', phonetic: 'dí' },
  { letter: 'E', phonetic: 'í' },
  { letter: 'F', phonetic: 'éf' },
  { letter: 'G', phonetic: 'djí' },
  { letter: 'H', phonetic: 'éitch' },
  { letter: 'I', phonetic: 'ái' },
  { letter: 'J', phonetic: 'djéi' },
  { letter: 'K', phonetic: 'kéi' },
  { letter: 'L', phonetic: 'él' },
  { letter: 'M', phonetic: 'ém' },
  { letter: 'N', phonetic: 'én' },
  { letter: 'O', phonetic: 'ôu' },
  { letter: 'P', phonetic: 'pí' },
  { letter: 'Q', phonetic: 'kiú' },
  { letter: 'R', phonetic: 'ár' },
  { letter: 'S', phonetic: 'és' },
  { letter: 'T', phonetic: 'tí' },
  { letter: 'U', phonetic: 'iú' },
  { letter: 'V', phonetic: 'ví' },
  { letter: 'W', phonetic: 'dâ-bou-iú' },
  { letter: 'X', phonetic: 'éks' },
  { letter: 'Y', phonetic: 'uái' },
  { letter: 'Z', phonetic: 'zí' },
];

export const COURSE_LESSONS: CourseLesson[] = [
  {
    id: 'alfabeto',
    number: 1,
    title: 'Alfabeto',
    subtitle: 'As 26 letras e como se fala o nome de cada uma',
    letters: ALPHABET,
  },
];

export const findCourseLesson = (id: string | undefined) => COURSE_LESSONS.find((l) => l.id === id);
